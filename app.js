"use strict";

const config = window.SITE_CONFIG || {};
let songs = [];
// 表示モード: "all" | "group:あ行" など | "decades" | "artists"
let viewMode = "all";
const selected = new Set(); // songs 配列のインデックス。検索・絞り込み変更後も保持
let toastTimer = null;
// Spoon リクエスト BOT の API（config.js で設定。空ならリクエストボタン非表示）
const requestApiBase = (config.requestApiBase || "").replace(/\/$/, "");
// 新台入替（スプレッドシート「Muse用」タブのH列○ → songs.json の isNew）
const isNew = (song) => song.isNew === true;

const $ = (id) => document.getElementById(id);
const GROUPS = ["あ行", "か行", "さ行", "た行", "な行", "は行", "ま行", "や行", "ら行", "わ行"];

/* ---------- 設定・スプラッシュ ---------- */

// 外部リンクの公式アイコン（インラインSVG、currentColorで文字色に追従）
function linkIcon(link) {
  const key = `${link.label || ""} ${link.url || ""}`.toLowerCase();
  const svg = (inner) =>
    `<svg class="link-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${inner}</svg>`;
  if (key.includes("youtube")) {
    // 角丸長方形＋再生三角（三角はくり抜き）
    return svg(
      `<path fill="currentColor" fill-rule="evenodd" d="M5.2 5h13.6A4.2 4.2 0 0 1 23 9.2v5.6a4.2 4.2 0 0 1-4.2 4.2H5.2A4.2 4.2 0 0 1 1 14.8V9.2A4.2 4.2 0 0 1 5.2 5Zm4.8 4.3v5.4L15 12Z"/>`
    );
  }
  if (key.includes("spoon")) {
    // スプーンのシルエット
    return svg(
      `<g fill="currentColor" transform="rotate(32 12 12)"><ellipse cx="12" cy="6.6" rx="4.1" ry="5.6"/><rect x="10.7" y="10.8" width="2.6" height="10.4" rx="1.3"/></g>`
    );
  }
  if (key.includes("twitcasting") || key.includes("ツイキャス")) {
    // 放送・電波マーク（中心の点＋左右の弧）
    return svg(
      `<g fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M8.6 9.2a4 4 0 0 0 0 5.6"/><path d="M15.4 9.2a4 4 0 0 1 0 5.6"/><path d="M6 6.6a7.6 7.6 0 0 0 0 10.8"/><path d="M18 6.6a7.6 7.6 0 0 1 0 10.8"/></g><circle cx="12" cy="12" r="2.1" fill="currentColor"/>`
    );
  }
  if (/(^|\s)x(\s|$)|x\.com|twitter/.test(key)) {
    // X 公式ロゴ形状
    return svg(
      `<path fill="currentColor" d="M18.9 1.15h3.68l-8.04 9.19L24 22.85h-7.41l-5.8-7.58-6.64 7.58H.47l8.6-9.83L0 1.15h7.59l5.24 6.93Zm-1.29 19.5h2.04L6.49 3.24H4.3Z"/>`
    );
  }
  return "";
}

function applyConfig() {
  if (config.title) {
    document.title = config.title;
    $("splash-title").textContent = config.title;
  }
  $("site-title").textContent = config.name || config.title || "";
  const introText = config.intro || config.subtitle || "";
  $("site-intro").textContent = introText;
  $("site-intro").hidden = !introText;
  if (config.kicker) $("site-kicker").textContent = config.kicker;
  if (config.catchphrase) $("site-catch").textContent = config.catchphrase;
  if (Array.isArray(config.links)) {
    $("site-links").innerHTML = config.links
      .filter((l) => l && l.label && /^https:\/\//.test(l.url || ""))
      .map(
        (l) =>
          `<a class="link-chip" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer"><span>${linkIcon(l)}${escapeHtml(l.label)} ↗</span></a>`
      )
      .join("");
  }
  $("site-footer").textContent = config.footer || "GREEN SMOKE TERMINAL";
  if (config.icon) {
    $("site-icon").src = config.icon;
    $("splash-icon").src = config.icon;
  }
  if (config.background) {
    const layer = document.querySelector(".bg-layer");
    const splash = $("splash");
    const img = new Image();
    img.onload = () => {
      layer.style.backgroundImage =
        `linear-gradient(180deg, rgba(2,6,4,0.35), rgba(2,6,4,0.78)), url("${config.background}")`;
      splash.style.backgroundImage =
        `linear-gradient(180deg, rgba(2,6,4,0.45), rgba(2,6,4,0.82)), url("${config.background}")`;
    };
    img.src = config.background;
  }
  if (config.updatedAt) {
    $("site-updated").textContent = `${formatDate(config.updatedAt)}時点の曲リストです。`;
  }
}

function formatDate(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

function setupSplash() {
  const splash = $("splash");
  const ms = Number(config.splashMs ?? 2800);
  if (!ms) {
    splash.remove();
    return;
  }
  document.body.classList.add("splash-open");
  let done = false;
  const close = () => {
    if (done) return;
    done = true;
    splash.classList.add("hide");
    document.body.classList.remove("splash-open");
    setTimeout(() => splash.remove(), 450);
  };
  $("splash-skip").addEventListener("click", close);
  splash.addEventListener("click", (e) => {
    if (e.target === splash) close();
  });
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  setTimeout(close, reduced ? Math.min(ms, 600) : ms);
}

/* ---------- 文字処理 ---------- */

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function normalize(text) {
  // 検索用: 小文字化 + カタカナ→ひらがな（1文字→1文字なので位置がずれない）
  return String(text)
    .toLowerCase()
    .replace(/[\u30a1-\u30f6]/g, (c) =>
      String.fromCharCode(c.charCodeAt(0) - 0x60)
    );
}

function highlight(text, query) {
  const raw = String(text);
  if (!query) return escapeHtml(raw);
  const idx = normalize(raw).indexOf(query);
  if (idx < 0) return escapeHtml(raw);
  return (
    escapeHtml(raw.slice(0, idx)) +
    `<mark>${escapeHtml(raw.slice(idx, idx + query.length))}</mark>` +
    escapeHtml(raw.slice(idx + query.length))
  );
}

/* ---------- 公開日（将来 songs.json に releaseDate が入ったら有効） ---------- */

function parseRelease(song) {
  const raw = song.releaseDate;
  if (!raw) return null;
  const m = String(raw).match(/^(\d{4})(?:[-/](\d{1,2}))?(?:[-/](\d{1,2}))?/);
  if (!m) return null;
  return {
    year: Number(m[1]),
    month: m[2] ? Number(m[2]) : null,
    day: m[3] ? Number(m[3]) : null,
  };
}

function releaseLabel(song) {
  const r = parseRelease(song);
  if (!r) return "";
  let label = `${r.year}`;
  if (r.month) label += `/${String(r.month).padStart(2, "0")}`;
  if (r.day) label += `/${String(r.day).padStart(2, "0")}`;
  return label;
}

function matchesRelease(song, query) {
  // 公開年「2013」、公開日「0730」（7月30日）で検索できる
  const r = parseRelease(song);
  if (!r || !/^\d+$/.test(query)) return false;
  if (String(r.year).includes(query)) return true;
  if (r.month && r.day) {
    const mmdd =
      String(r.month).padStart(2, "0") + String(r.day).padStart(2, "0");
    if (mmdd.includes(query)) return true;
  }
  return false;
}

/* ---------- 曲行 ---------- */

function rightsMark(label, status) {
  // ○（ok）の場合だけ右下に小さく表記する。✕や−は表示しない
  return status === "ok" ? `<span class="rights-mark">${label} ○</span>` : "";
}


/* 統一アイコン（Lucide風の線画、currentColor） */
const ICON = {
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
  play: '<svg class="btn-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>',
  music: '<svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
};

function songRow(song, query = "", { showArtist = true, showNewBadge = true } = {}) {
  const isSelected = selected.has(song._id);
  const release = releaseLabel(song);
  return `<article class="song-row${isSelected ? " selected" : ""}" data-song-id="${song._id}"
      role="checkbox" aria-checked="${isSelected}" tabindex="0"
      aria-label="${escapeHtml(song.title)}${song.artist ? " / " + escapeHtml(song.artist) : ""}">
    <span class="check" aria-hidden="true">${isSelected ? ICON.check : ""}</span>
    <div class="song-main">
      <div class="song-title" title="${escapeHtml(song.title)}">${showNewBadge && isNew(song) ? `<span class="new-badge" title="新台入替">🔥</span>` : ""}${highlight(song.title, query)}</div>
      ${showArtist ? `<div class="song-artist" title="${escapeHtml(song.artist || "")}">${highlight(song.artist || "—", query)}</div>` : ""}
      ${release ? `<div class="song-release">${release}</div>` : ""}
    </div>
    <div class="song-side">
      ${song.youtubeUrl ? `<a class="song-link youtube" href="${escapeHtml(song.youtubeUrl)}" target="_blank" rel="noopener"><span>${ICON.play}YouTube</span></a>` : ""}
      ${song.niconicoUrl ? `<a class="song-link niconico" href="${escapeHtml(song.niconicoUrl)}" target="_blank" rel="noopener"><span>${ICON.play}ニコ動</span></a>` : ""}
      ${requestApiBase ? `<button type="button" class="request-btn" data-request-id="${song._id}"><span>${ICON.music}リクエスト</span></button>` : ""}
    </div>
    <span class="song-rights">${rightsMark("JASRAC", song.jasrac)}${rightsMark("NexTone", song.nextone)}</span>
  </article>`;
}


/* 長い曲名・アーティスト名は折り返さず、文字サイズを縮めて全文を表示する */
const FIT_MIN_FONT_PX = 8;
function fitSongText(root = document) {
  const els = [...root.querySelectorAll(".song-title, .song-artist")];
  if (!els.length) return;
  // まず全て元のサイズに戻してから実測する（読み取りと書き込みを分けてレイアウト再計算を抑える）
  for (const el of els) el.style.fontSize = "";
  const jobs = [];
  for (const el of els) {
    const available = el.clientWidth;
    const needed = el.scrollWidth;
    if (!available || needed <= available) continue;
    const base = parseFloat(getComputedStyle(el).fontSize);
    if (!base) continue;
    // 収まるサイズまで比例縮小。下限でも収まらない極端な長さだけ省略表示に任せる
    const size = Math.max(FIT_MIN_FONT_PX, Math.floor((base * available / needed) * 10) / 10);
    jobs.push([el, size]);
  }
  for (const [el, size] of jobs) el.style.fontSize = `${size}px`;
}

function sectionHtml(title, list, { query = "", sub = "", cls = "", small = false, rowOpts = {} } = {}) {
  return `<section class="list-section ${cls}">
    <h2 class="section-heading">
      <span class="section-title${small ? " small" : ""}">${title}</span>
      <span class="count-pill">${list.length}曲</span>
      <span class="section-line" aria-hidden="true"></span>
    </h2>
    ${sub ? `<p class="section-sub">${sub}</p>` : ""}
    <div class="song-frame">${list.map((s) => songRow(s, query, rowOpts)).join("")}</div>
  </section>`;
}

function noSignalHtml(message) {
  return `<p class="no-signal">NO SIGNAL</p><p>${escapeHtml(message)}</p>`;
}

/* ---------- 表示モードごとの描画 ---------- */

function renderAll() {
  let html = "";
  const newSongs = songs.filter(isNew);
  if (newSongs.length) {
    html += sectionHtml("🔥 新台入替 🔥", newSongs, {
      sub: "新しく覚えた曲。毎月更新",
      cls: "new-section",
      rowOpts: { showNewBadge: false },
    });
  }
  // 頭文字セクション（新着は重複表示しない）
  const byInitial = new Map();
  for (const song of songs) {
    if (newSongs.length && isNew(song)) continue;
    const key = song.initial || "他";
    if (!byInitial.has(key)) byInitial.set(key, []);
    byInitial.get(key).push(song);
  }
  for (const [initial, list] of byInitial) {
    html += sectionHtml(escapeHtml(initial), list);
  }
  return html;
}

function renderGroup(group) {
  const list = songs.filter((s) => s.group === group);
  if (!list.length) return null; // 空状態は呼び出し側で表示
  const byInitial = new Map();
  for (const song of list) {
    const key = song.initial || "他";
    if (!byInitial.has(key)) byInitial.set(key, []);
    byInitial.get(key).push(song);
  }
  return [...byInitial.entries()]
    .map(([initial, initialSongs]) => sectionHtml(escapeHtml(initial), initialSongs))
    .join("");
}

function renderDecades() {
  let html = `<section class="list-section">
    <h2 class="section-heading">
      <span class="section-title small">原曲の公開年</span>
      <span class="section-line" aria-hidden="true"></span>
    </h2>
    <p class="section-sub">年代・年ごと</p>
  </section>`;

  const dated = [];
  const undated = [];
  for (const song of songs) {
    const r = parseRelease(song);
    if (r) dated.push({ song, ...r });
    else undated.push(song);
  }

  // 年代（新しい順）→ 年（新しい順）の小見出し
  const byDecade = new Map();
  for (const item of dated) {
    const decade = Math.floor(item.year / 10) * 10;
    if (!byDecade.has(decade)) byDecade.set(decade, new Map());
    const byYear = byDecade.get(decade);
    if (!byYear.has(item.year)) byYear.set(item.year, []);
    byYear.get(item.year).push(item.song);
  }
  for (const decade of [...byDecade.keys()].sort((a, b) => b - a)) {
    const byYear = byDecade.get(decade);
    const decadeSongs = [...byYear.values()].flat();
    let inner = "";
    for (const year of [...byYear.keys()].sort((a, b) => b - a)) {
      inner += `<h3 class="year-heading">${year}</h3>
        <div class="song-frame">${byYear.get(year).map((s) => songRow(s)).join("")}</div>`;
    }
    html += `<section class="list-section">
      <h2 class="section-heading">
        <span class="section-title">${decade}年代</span>
        <span class="count-pill">${decadeSongs.length}曲</span>
        <span class="section-line" aria-hidden="true"></span>
      </h2>
      ${inner}
    </section>`;
  }

  if (undated.length) {
    html += sectionHtml("公開年はこれから", undated, { small: true });
  }
  return html;
}

function renderArtists() {
  const byArtist = new Map();
  for (const song of songs) {
    const key = song.artist || "—";
    if (!byArtist.has(key)) byArtist.set(key, []);
    byArtist.get(key).push(song);
  }
  const artists = [...byArtist.entries()].sort(
    (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "ja")
  );

  let html = `<section class="list-section">
    <h2 class="section-heading">
      <span class="section-title small">アーティスト</span>
      <span class="section-line" aria-hidden="true"></span>
    </h2>
    <p class="section-sub">${artists.length}組・曲数が多い順</p>
  </section>`;

  for (const [artist, artistSongs] of artists) {
    html += sectionHtml(escapeHtml(artist), artistSongs, {
      small: true,
      rowOpts: { showArtist: false },
    });
  }
  return html;
}

function searchSongs(query) {
  return songs.filter(
    (song) =>
      normalize(song.title).includes(query) ||
      normalize(song.artist).includes(query) ||
      matchesRelease(song, query)
  );
}

function render() {
  const rawQuery = $("search").value.trim();
  const query = normalize(rawQuery);
  $("search-clear").hidden = !$("search").value;

  const empty = $("empty");
  const count = $("count");
  let html = "";

  if (query) {
    // 検索は表示モードに関わらず全体から平らなリストで出す
    const list = searchSongs(query);
    count.hidden = false;
    count.innerHTML = `<strong>${list.length}</strong>曲 見つかりました`;
    if (list.length) {
      html = `<div class="song-frame">${list.map((s) => songRow(s, query)).join("")}</div>`;
      empty.hidden = true;
    } else {
      empty.innerHTML = noSignalHtml("見つかりませんでした。別の言葉で探してみてください。");
      empty.hidden = false;
    }
  } else {
    count.hidden = true;
    empty.hidden = true;
    if (viewMode === "all") {
      html = renderAll();
    } else if (viewMode === "decades") {
      html = renderDecades();
    } else if (viewMode === "artists") {
      html = renderArtists();
    } else if (viewMode.startsWith("group:")) {
      const group = viewMode.slice("group:".length);
      const groupHtml = renderGroup(group);
      if (groupHtml === null) {
        empty.innerHTML = noSignalHtml(`${group}の曲は、まだ入っていません。`);
        empty.hidden = false;
      } else {
        html = groupHtml;
      }
    }
  }

  $("song-list").innerHTML = html;
  fitSongText($("song-list"));
  syncSelectionBar();
}

/* ---------- フィルタタブ ---------- */

function buildFilters() {
  const tabs = [
    { mode: "all", label: `全て<span class="filter-count">${songs.length}</span>` },
    ...GROUPS.map((g) => ({ mode: `group:${g}`, label: escapeHtml(g) })),
    { mode: "decades", label: "年代別" },
    { mode: "artists", label: "アーティスト別" },
  ];
  const box = $("group-filters");
  box.innerHTML = tabs
    .map(
      (t) =>
        `<button type="button" class="filter-btn${t.mode === viewMode ? " active" : ""}" role="tab" aria-selected="${t.mode === viewMode}" data-mode="${escapeHtml(t.mode)}"><span class="tab-label">${t.label}</span></button>`
    )
    .join("");
  box.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-mode]");
    if (!btn) return;
    viewMode = btn.dataset.mode;
    box.querySelectorAll("[data-mode]").forEach((b) => {
      const on = b.dataset.mode === viewMode;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    });
    render();
  });
}

/* ---------- 選択・コピー ---------- */

function toggleSelect(id) {
  if (selected.has(id)) selected.delete(id);
  else selected.add(id);
  document.querySelectorAll(`[data-song-id="${id}"]`).forEach((card) => {
    const on = selected.has(id);
    card.classList.toggle("selected", on);
    card.setAttribute("aria-checked", String(on));
    card.querySelector(".check").innerHTML = on ? ICON.check : "";
  });
  syncSelectionBar();
}

function syncSelectionBar() {
  const bar = $("selection-bar");
  bar.hidden = selected.size === 0;
  $("selection-count").textContent = `${selected.size}曲を選択中`;
  document.body.classList.toggle("has-selection", selected.size > 0);
}

function selectionText() {
  return [...selected]
    .map((id) => songs[id])
    .filter(Boolean)
    .map((s) => (s.artist ? `${s.title} / ${s.artist}` : s.title))
    .join("\n");
}

async function copySelection() {
  const text = selectionText();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // clipboard API が使えない環境向けフォールバック
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  showToast(`${selected.size}曲をコピーしました`);
}

/* ---------- Spoon リクエスト送信 ---------- */

// 名前入力モーダル（ブラウザ標準promptの代わり。キャンセル時はnull）
let requestModalResolve = null;
function askRequestName(label, savedName) {
  const modal = $("request-modal");
  if (!modal || requestModalResolve) return Promise.resolve(null);
  $("request-desc").textContent = label;
  const input = $("request-name");
  input.value = savedName;
  modal.hidden = false;
  document.body.classList.add("modal-open");
  input.focus();
  input.select();
  return new Promise((resolve) => {
    requestModalResolve = resolve;
  });
}
function closeRequestModal(value) {
  if (!requestModalResolve) return;
  const resolve = requestModalResolve;
  requestModalResolve = null;
  $("request-modal").hidden = true;
  document.body.classList.remove("modal-open");
  resolve(value);
}
function setupRequestModal() {
  const modal = $("request-modal");
  if (!modal) return;
  $("request-form").addEventListener("submit", (e) => {
    e.preventDefault();
    closeRequestModal($("request-name").value);
  });
  $("request-cancel").addEventListener("click", () => closeRequestModal(null));
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeRequestModal(null);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && requestModalResolve) closeRequestModal(null);
  });
}

async function sendRequest(song, button) {
  return sendRequests(song ? [song] : [], button);
}

async function sendRequests(list, button) {
  if (!requestApiBase || !list.length) return;
  if (config.requestNotice) {
    showToast(config.requestNotice);
    return;
  }
  if (list.length > 10) {
    showToast("まとめてリクエストは10曲までです。");
    return;
  }
  const savedName = localStorage.getItem("spoonRequestName") || "";
  const label =
    list.length === 1
      ? `「${list[0].title}」をリクエストします。`
      : `${list.length}曲をまとめてリクエストします。`;
  const input = await askRequestName(label, savedName);
  if (input === null) return; // キャンセル
  const name = input.trim().slice(0, 30);
  localStorage.setItem("spoonRequestName", name);

  const originalText = button ? button.textContent : "";
  if (button) {
    button.disabled = true;
    button.textContent = "送信中…";
  }
  try {
    const body =
      list.length === 1
        ? { title: list[0].title, artist: list[0].artist || "", name }
        : {
            songs: list.map((s) => ({ title: s.title, artist: s.artist || "" })),
            name,
          };
    const res = await fetch(`${requestApiBase}/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    // 重複チェック: 全曲重複（409）・一部重複（200＋duplicates）とも曲名を出す
    const dupTitles = Array.isArray(data.duplicates)
      ? data.duplicates.map((s) => `「${s.title}」`).join("、")
      : "";
    let toastMessage =
      data.message ||
      (res.ok ? "リクエストを送りました！" : "送信に失敗しました。少し待って再度お試しください。");
    if (dupTitles && !toastMessage.includes(dupTitles)) {
      toastMessage += `（既にリクエスト済み: ${dupTitles}）`;
    }
    showToast(toastMessage, dupTitles ? 4500 : undefined);
  } catch {
    showToast("送信に失敗しました。通信環境を確認して再度お試しください。");
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = originalText;
    }
  }
}

function showToast(message, durationMs = 2200) {
  const toast = $("toast");
  toast.textContent = message;
  toast.hidden = false;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => (toast.hidden = true), 300);
  }, durationMs);
}

/* ---------- ランダム ---------- */

function pickRandom() {
  const query = normalize($("search").value.trim());
  let pool = songs;
  if (query) pool = searchSongs(query);
  else if (viewMode.startsWith("group:"))
    pool = songs.filter((s) => s.group === viewMode.slice("group:".length));
  const box = $("random-result");
  if (!pool.length) {
    box.hidden = true;
    return;
  }
  const song = pool[Math.floor(Math.random() * pool.length)];
  box.innerHTML =
    `<p class="label">🎲 ランダムピック（タップで選択できます）</p>` +
    `<div class="song-frame">${songRow(song)}</div>`;
  box.hidden = false;
  fitSongText(box);
  box.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

/* ---------- 初期化 ---------- */

function setupControls() {
  setupRequestModal();
  $("search").addEventListener("input", render);
  $("search-clear").addEventListener("click", () => {
    $("search").value = "";
    render();
    $("search").focus();
  });
  $("random-btn").addEventListener("click", pickRandom);

  // 曲タップで選択トグル（リストとランダム結果の両方）
  const onCardActivate = (e) => {
    if (e.target.closest("a.song-link")) return; // 外部リンクは選択トグルしない
    const requestBtn = e.target.closest("[data-request-id]");
    if (requestBtn) {
      e.stopPropagation();
      sendRequest(songs[Number(requestBtn.dataset.requestId)], requestBtn);
      return;
    }
    const card = e.target.closest("[data-song-id]");
    if (!card) return;
    toggleSelect(Number(card.dataset.songId));
  };
  $("song-list").addEventListener("click", onCardActivate);
  $("random-result").addEventListener("click", onCardActivate);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    if (e.target.closest?.("[data-request-id]")) return; // ボタン本来の動作に任せる
    const card = e.target.closest?.("[data-song-id]");
    if (!card) return;
    e.preventDefault();
    toggleSelect(Number(card.dataset.songId));
  });

  $("selection-clear").addEventListener("click", () => {
    selected.clear();
    render();
  });
  $("selection-copy").addEventListener("click", copySelection);
  $("selection-request").addEventListener("click", (e) => {
    const list = [...selected].map((id) => songs[id]).filter(Boolean);
    sendRequests(list, e.currentTarget);
  });

  let fitTimer;
  window.addEventListener("resize", () => {
    clearTimeout(fitTimer);
    fitTimer = setTimeout(() => fitSongText(), 120);
  });
  if (document.fonts?.ready) document.fonts.ready.then(() => fitSongText());

  const toTop = $("to-top");
  window.addEventListener(
    "scroll",
    () => {
      toTop.hidden = window.scrollY < 600;
    },
    { passive: true }
  );
  toTop.addEventListener("click", () =>
    window.scrollTo({ top: 0, behavior: "smooth" })
  );
}

async function init() {
  applyConfig();
  setupSplash();
  setupControls();
  try {
    const res = await fetch(`songs.json?v=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(res.status);
    songs = await res.json();
    songs.forEach((s, i) => (s._id = i));
    if (!config.updatedAt) {
      const modified = res.headers.get("Last-Modified");
      if (modified) {
        $("site-updated").textContent = `${formatDate(modified)}時点の曲リストです。`;
      }
    }
  } catch (err) {
    const empty = $("empty");
    empty.innerHTML = noSignalHtml("曲データの読み込みに失敗しました。");
    empty.hidden = false;
    return;
  }
  buildFilters();
  render();
}

init();
