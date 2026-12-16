// サイト設定 — ここを編集すると表示が変わります
window.SITE_CONFIG = {
  // サイトタイトル（ブラウザのタブ、スプラッシュ、ヘッダーに表示）
  title: "₃₈𝐌𝐈𝐘𝐀 歌える曲リスト",

  // ヘッダーの小見出し・名前表記・キャッチコピー
  kicker: "SONG LIST",
  name: "₃₈𝐌𝐈𝐘𝐀",
  catchphrase: "機材歌枠してるヤニカス緑ジャージ",

  // 外部リンク（ヘッダーのリンクチップ）
  links: [
    { label: "X", url: "https://x.com/miya_yani38?s=11&t=SUbjpuaPUvj_v6GKLRrkPQ" },
    { label: "spoon", url: "https://spoon.onelink.me/Uuzo/pulw0g9k" },
    { label: "YouTube", url: "https://youtube.com/@mi38ya?si=HV2HHMXl8usjUFCs" },
    { label: "ツイキャス", url: "https://twitcasting.tv/miya_yani38" },
  ],

  // ヘッダーの短い紹介文
  intro: "歌える曲の一覧です。気になる曲をタップして選ぶと、まとめてコピーできます。リクエストの参考にどうぞ！",
  // 旧設定との互換用（intro が空の場合に使われます）
  subtitle: "リクエスト受付中！歌える曲の一覧です",

  // アイコン画像（差し替える場合はこのファイルを置き換えるか、パスを変更）
  icon: "assets/icon.svg",

  // 背景画像（スプラッシュとページ背景に使用。差し替える場合はこのファイルを
  // 置き換えるか、パスを変更。空文字 "" にするとCSSグラデーションのみ）
  background: "assets/background.svg",

  // スプラッシュ画面の表示時間（ミリ秒）。0 にすると表示しません
  splashMs: 2800,

  // フッターのブランド表記（等幅・字間広めで表示）
  footer: "GREEN SMOKE TERMINAL",

  // 曲リストの時点（YYYY-MM-DD）。フッターに「◯年◯月◯日時点の曲リストです。」
  // と表示されます。空文字 "" の場合は songs.json の最終更新日時から自動表示を試みます
  updatedAt: "2026-12-16",

  // 新台入替（新しく覚えた曲）。曲名を並べると「全て」の冒頭に
  // オレンジ枠の「🔥 新台入替 🔥」セクションが出ます。空配列なら非表示。
  // 例: newSongs: ["曲名A", "曲名B"],
  newSongs: [],

  // Spoon リクエスト BOT の API ベースURL（Cloudflare Worker）。
  // 例: "https://spoon-song-request-bot.<subdomain>.workers.dev"
  // 空文字の間は「リクエスト」ボタンが表示されません。
  requestApiBase: "https://spoon-song-request-bot.miya-yani38.workers.dev",

  // リクエスト受付前の案内文。空文字にすると実際に送信します。
  // Spoonアプリの審査が通ったら空文字にしてください。
  requestNotice: "BOT審査中です。もう少しお待ちください",

  // 将来追加できる機能の余地（現在は未使用）。
  // スプレッドシートに列が増えたら、ここを true にして表示側を足す想定です。
  futureFeatures: {
    genre: false,        // ジャンル表示・絞り込み
    accompaniment: false, // ギター / ピアノ / 音源フラグ
    todaysSetlist: false, // 今日のセトリ
    ranking: false,       // ランキング
  },
};
