// サイト設定 — ここを編集すると表示が変わります
window.SITE_CONFIG = {
  // サイトタイトル（ブラウザのタブ、スプラッシュ、ヘッダーに表示）
  title: "みやくんの歌える曲リスト",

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

  // フッターの文言
  footer: "曲リストは随時更新中です",

  // 曲データの更新日（YYYY-MM-DD）。空文字 "" の場合は songs.json の
  // 最終更新日時から自動表示を試みます
  updatedAt: "2026-12-16",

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
