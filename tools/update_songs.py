#!/usr/bin/env python3
"""Googleスプレッドシート「みやくんの歌リス」から曲データを取得して songs.json を更新する。

使い方:
    python3 tools/update_songs.py

データ源（読み取りのみ。シートは編集しない）:
    「Muse用」タブ … 曲リスト本体。
        A=行（《あ行》） B=頭文字（［あ］） C=曲名 D=作者名 E=スケール
        F=JASRAC G=NEXTone H=新台入替（○の曲が新台入替）
        A/B が空欄の行は直前の行・頭文字を引き継ぐ。スケールは出力しない。
    「リリース日」タブ … B=曲名 C=アーティスト名 D=リリース日（例 1998/11/21）。
        年の見出し行や空行が混ざる。曲名＋アーティスト名で照合して
        releaseDate をマージする（アーティスト表記ゆれ対策として、曲名が
        両タブで一意な場合のみ曲名だけでも照合する）。
        照合できない曲は releaseDate なし。

前提: Muse環境で Google Sheets が接続済みであること
      (/opt/hatch/bin/hatch_gws_cli が使えること)。
"""
import json
import re
import subprocess
import sys
from collections import Counter
from datetime import date
from pathlib import Path

SPREADSHEET_ID = "1-fA2h26rcjasmJvzbVnH8jWsEh0Rq3QW2rGUhqvq2cg"
SONGS_RANGE = "Muse用!A1:H3000"
RELEASE_RANGE = "リリース日!A1:F3000"
CLI = "/opt/hatch/bin/hatch_gws_cli"
OUT = Path(__file__).resolve().parent.parent / "songs.json"


def clean(text):
    if text is None:
        return ""
    # 不可視の方向制御文字などを除去
    text = re.sub(r"[‪-‮⁦-⁩﻿]", "", str(text))
    return text.strip()


def normalize_mark(text):
    """JASRAC/NexTone/新台入替 の可否表記を ok / ng / unknown に正規化する。"""
    t = clean(text)
    if t in ("〇", "○", "◯", "◎", "可", "OK", "ok"):
        return "ok"
    if t in ("✕", "×", "✗", "✘", "不可", "NG", "ng"):
        return "ng"
    return "unknown"


def match_key(text):
    """照合用: 空白（全角含む）を除去して小文字化する。"""
    return re.sub(r"\s+", "", clean(text)).lower()


def fetch_rows(range_name):
    params = json.dumps(
        {"spreadsheetId": SPREADSHEET_ID, "range": range_name},
        ensure_ascii=False,
    )
    proc = subprocess.run(
        [CLI, "sheets", "spreadsheets", "values", "get", "--params", params],
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        print(
            f"スプレッドシートの取得に失敗しました ({range_name}):",
            proc.stderr,
            file=sys.stderr,
        )
        sys.exit(1)
    return json.loads(proc.stdout).get("values", [])


def parse_songs(rows):
    songs = []
    current_group = ""    # 《あ行》など
    current_initial = ""  # ［あ］など
    for row in rows[3:]:  # 1〜3行目はタイトル・空行・ヘッダー
        cells = [clean(c) for c in row] + [""] * 8
        group, initial, title, artist, _scale, jasrac, nextone, new_mark = cells[:8]
        if group:
            current_group = group.strip("《》")
        if initial:
            current_initial = initial.strip("［］[]")
        if not title:
            continue
        song = {
            "title": title,
            "artist": artist,
            "jasrac": normalize_mark(jasrac),
            "nextone": normalize_mark(nextone),
            "group": current_group,
            "initial": current_initial,
        }
        if normalize_mark(new_mark) == "ok":
            song["isNew"] = True
        songs.append(song)
    return songs


def parse_release_dates(rows):
    """(曲名キー, アーティストキー) -> "YYYY-MM-DD" と 曲名キー -> 日付集合 を返す。"""
    by_pair = {}
    by_title = {}
    for row in rows:
        cells = [clean(c) for c in row] + [""] * 4
        _a, title, artist, raw_date = cells[:4]
        # 「1998/11/21」「1999/3/5」「2013/」（年のみ）などに対応
        m = re.match(r"^(\d{4})(?:/+(\d{1,2}))?(?:/+(\d{1,2}))?/?$", raw_date)
        if not title or not m:
            continue  # 見出し行・空行・日付なし
        year, month, day = m.groups()
        release = year
        if month:
            release += f"-{int(month):02d}"
        if day:
            release += f"-{int(day):02d}"
        by_pair[(match_key(title), match_key(artist))] = release
        by_title.setdefault(match_key(title), set()).add(release)
    return by_pair, by_title


def merge_release_dates(songs, by_pair, by_title):
    title_counts = Counter(match_key(s["title"]) for s in songs)
    matched = 0
    for song in songs:
        key = (match_key(song["title"]), match_key(song["artist"]))
        release = by_pair.get(key)
        if release is None:
            # アーティスト表記ゆれ対策: 曲名が両タブで一意な場合のみ曲名で照合
            candidates = by_title.get(match_key(song["title"]), set())
            if len(candidates) == 1 and title_counts[match_key(song["title"])] == 1:
                release = next(iter(candidates))
        if release:
            song["releaseDate"] = release
            matched += 1
    return matched


def main():
    songs = parse_songs(fetch_rows(SONGS_RANGE))
    by_pair, by_title = parse_release_dates(fetch_rows(RELEASE_RANGE))
    matched = merge_release_dates(songs, by_pair, by_title)

    OUT.write_text(
        json.dumps(songs, ensure_ascii=False, indent=1), encoding="utf-8"
    )
    # config.js の更新日も今日の日付に合わせる
    config_path = OUT.parent / "config.js"
    if config_path.exists():
        config_text = config_path.read_text(encoding="utf-8")
        config_text = re.sub(
            r'updatedAt: "[^"]*"',
            f'updatedAt: "{date.today().isoformat()}"',
            config_text,
            count=1,
        )
        config_path.write_text(config_text, encoding="utf-8")

    new_songs = [s for s in songs if s.get("isNew")]
    print(f"{len(songs)} 曲を {OUT} に書き出しました。")
    print(f"新台入替: {len(new_songs)} 曲", [s["title"] for s in new_songs])
    print(f"リリース日が付いた曲: {matched} / {len(songs)} 曲")


if __name__ == "__main__":
    main()
