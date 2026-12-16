#!/usr/bin/env python3
"""Googleスプレッドシート「みやくんの歌リス」から曲データを取得して songs.json を更新する。

使い方:
    python3 tools/update_songs.py

データ源（読み取りのみ。シートは編集しない）:
    「Muse用」タブ … 曲リスト本体。
        A=行（《あ行》） B=頭文字（［あ］） C=曲名 D=作者名 E=スケール
        F=JASRAC G=NEXTone H=新台入替（○の曲が新台入替）
        A/B が空欄の行は直前の行・頭文字を引き継ぐ。スケールは出力しない。
    tools/enrich-progress.json … Web検索で確認して付与した
        releaseDate / youtubeUrl / niconicoUrl（曲名＋アーティスト名キー）。
        再生成しても付与済み情報が消えないようマージする。
        ※スプレッドシートの「リリース日」タブは使わない（ユーザー指示）。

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
ENRICH_PATH = Path(__file__).resolve().parent / "enrich-progress.json"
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


def load_enrich():
    """enrich-progress.json（曲名+アーティスト名キー）を読み込む。無ければ空。"""
    if not ENRICH_PATH.exists():
        return {}
    try:
        return json.loads(ENRICH_PATH.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError) as e:
        print(f"enrich-progress.json の読み込みに失敗しました: {e}", file=sys.stderr)
        return {}


def merge_enrich(songs, enrich):
    """検索で確認済みの releaseDate / youtubeUrl / niconicoUrl をマージする。"""
    counts = {"releaseDate": 0, "youtubeUrl": 0, "niconicoUrl": 0}
    for song in songs:
        entry = enrich.get(f"{song['title']}\t{song['artist']}") or {}
        for field in counts:
            value = entry.get(field)
            if value:
                song[field] = value
                counts[field] += 1
    return counts


def main():
    songs = parse_songs(fetch_rows(SONGS_RANGE))
    counts = merge_enrich(songs, load_enrich())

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
    print(
        "付与済み: リリース日 {releaseDate} / YouTube {youtubeUrl} / "
        "ニコニコ {niconicoUrl}（全 {total} 曲）".format(total=len(songs), **counts)
    )


if __name__ == "__main__":
    main()
