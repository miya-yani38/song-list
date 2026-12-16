#!/usr/bin/env python3
"""Googleスプレッドシート「みやくんの歌リス」から曲データを取得して songs.json を更新する。

使い方:
    python3 tools/update_songs.py

前提: Muse環境で Google Sheets が接続済みであること
      (/opt/hatch/bin/hatch_gws_cli が使えること)。
"""
import json
import re
import subprocess
from datetime import date
import sys
from pathlib import Path

SPREADSHEET_ID = "1-fA2h26rcjasmJvzbVnH8jWsEh0Rq3QW2rGUhqvq2cg"
RANGE = "曲リスト!A1:G3000"
CLI = "/opt/hatch/bin/hatch_gws_cli"
OUT = Path(__file__).resolve().parent.parent / "songs.json"


def clean(text):
    if text is None:
        return ""
    # 不可視の方向制御文字などを除去
    text = re.sub(r"[‪-‮⁦-⁩﻿]", "", str(text))
    return text.strip()


def normalize_mark(text):
    """JASRAC/NexTone の可否表記を ok / ng / unknown に正規化する。"""
    t = clean(text)
    if t in ("〇", "○", "◯", "◎", "可", "OK", "ok"):
        return "ok"
    if t in ("✕", "×", "✗", "✘", "不可", "NG", "ng"):
        return "ng"
    return "unknown"


def main():
    params = json.dumps(
        {"spreadsheetId": SPREADSHEET_ID, "range": RANGE}, ensure_ascii=False
    )
    proc = subprocess.run(
        [CLI, "sheets", "spreadsheets", "values", "get", "--params", params],
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        print("スプレッドシートの取得に失敗しました:", proc.stderr, file=sys.stderr)
        sys.exit(1)

    data = json.loads(proc.stdout)
    rows = data.get("values", [])

    songs = []
    current_group = ""   # 《あ行》など
    current_initial = ""  # ［あ］など
    for row in rows[3:]:  # 1〜3行目はタイトル・空行・ヘッダー
        cells = [clean(c) for c in row] + [""] * 7
        group, initial, title, artist, scale, jasrac, nextone = cells[:7]
        if group:
            current_group = group.strip("《》")
        if initial:
            current_initial = initial.strip("［］[]")
        if not title:
            continue
        songs.append(
            {
                "title": title,
                "artist": artist,
                "scale": scale,
                "jasrac": normalize_mark(jasrac),
                "nextone": normalize_mark(nextone),
                "group": current_group,
                "initial": current_initial,
            }
        )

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
    print(f"{len(songs)} 曲を {OUT} に書き出しました。")


if __name__ == "__main__":
    main()
