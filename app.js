"use strict";

const config = window.SITE_CONFIG || {};
let songs = [];
let activeGroup = "";    // 例: "あ行"。空文字は全て
let activeInitial = "";  // 例: "あ"。空文字は全て
let sortMode = "title"; // "artist" | "title"
const selected = new Set(); // songs 配列のインデックス。検索・絞り込み変更後も保持
let toastTimer = null;
// Spoon リクエスト BOT の API（config.js で設定。空ならリクエストボタン非表示）
const requestApiBase = (config.requestApiBase || "").replace(/\/$/, "");

const $ = (id) => document.getElementById(id);

/* ---------- 設定・スプラッシュ ---------- */

function applyConfig() {
  if (config.title) {
    document.title = config.title;
    $("site-title").textContent = config.name || config.title;
    $("splash-title").textContent = config.title;
  }
  $("site-intro").textContent = config.intro || config.subtitle || "";
  if (config.kicker) $("site-kicker").textContent = config.kicker;
  if (config.catchphrase) $("site-catch").textContent = config.catchphrase;
  if (Array.isArray(config.links)) {
    $("site-links").innerHTML = config.links
      .filter((l) => l && l.label && /^https:\/\//.test(l.url || ""))
      .map((l) => `<a class="link-chip" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(l.label)}</a>`)
      .join("");
  }
  $("site-footer").textContent = config.footer || "";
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
        `linear-gradient(180deg, rgba(0,0,0,0.25), rgba(0,0,0,0.72)), url("${config.background}")`;
      splash.style.backgroundImage =
        `linear-gradient(180deg, rgba(0,0,0,0.45), rgba(0,0,0,0.82)), url("${config.background}")`;
    };
    img.src = config.background;
  }
  if (config.updatedAt) {
    $("site-updated").textContent = `曲データ更新日: ${formatDate(config.updatedAt)}`;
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

/* ---------- 曲カード ---------- */

function badge(label, status) {
  const mark = status === "ok" ? "○" : status === "ng" ? "✕" : "−";
  return `<span class="badge ${status}">${label} ${mark}</span>`;
}

function songCard(song, query = "", { showArtist = true } = {}) {
  const isSelected = selected.has(song._id);
  return `<article class="song-card${isSelected ? " selected" : ""}" data-song-id="${song._id}"
      role="checkbox" aria-checked="${isSelected}" tabindex="0"
      aria-label="${escapeHtml(song.title)}${song.artist ? " / " + escapeHtml(song.artist) : ""}">
    <span class="check" aria-hidden="true">${isSelected ? "✓" : ""}</span>
    <div class="song-main">
      <div class="song-title">${highlight(song.title, query)}</div>
      ${showArtist ? `<div class="song-artist">${highlight(song.artist || "—", query)}</div>` : ""}
    </div>
    <div class="song-meta">
      ${badge("JASRAC", song.jasrac)}
      ${badge("NexTone", song.nextone)}
      ${requestApiBase ? `<button type="button" class="request-btn" data-request-id="${song._id}">🎵 リクエスト</button>` : ""}
    </div>
  </article>`;
}

/* ---------- 絞り込み・並び替え ---------- */

function filteredSongs() {
  const query = normalize($("search").value.trim());
  return songs.filter((song) => {
    if (activeGroup && song.group !== activeGroup) return false;
    if (activeInitial && song.initial !== activeInitial) return false;
    if (
      query &&
      !normalize(song.title).includes(query) &&
      !normalize(song.artist).includes(query)
    )
      return false;
    return true;
  });
}

function renderTitleView(list, query) {
  let html = "";
  let lastGroup = null;
  for (const song of list) {
    if (song.group && song.group !== lastGroup) {
      html += `<h2 class="group-heading" id="jump-${escapeHtml(song.group)}">${escapeHtml(song.group)}</h2>`;
      lastGroup = song.group;
    }
    html += songCard(song, query);
  }
  return html;
}

function renderArtistView(list, query) {
  const byArtist = new Map();
  for (const song of list) {
    const key = song.artist || "—";
    if (!byArtist.has(key)) byArtist.set(key, []);
    byArtist.get(key).push(song);
  }
  const artists = [...byArtist.entries()].sort((a, b) =>
    a[0].localeCompare(b[0], "ja")
  );

  const anchoredGroups = new Set();
  let html = "";
  for (const [artist, artistSongs] of artists) {
    // 行ジャンプ用アンカー（その行の曲が最初に現れるカードの直前）
    for (const song of artistSongs) {
      if (song.group && !anchoredGroups.has(song.group)) {
        anchoredGroups.add(song.group);
        html += `<span class="jump-anchor" id="jump-${escapeHtml(song.group)}"></span>`;
      }
    }
    const heart = artistSongs.length >= 20 ? `<span class="heart" title="20曲以上">♥</span>` : "";
    html += `<section class="artist-card">
      <h2 class="artist-heading">${heart}${highlight(artist, query)}
        <span class="artist-count">${artistSongs.length}曲</span></h2>
      ${artistSongs.map((s) => songCard(s, query, { showArtist: false })).join("")}
    </section>`;
  }
  return html;
}

function render() {
  const list = filteredSongs();
  const query = normalize($("search").value.trim());
  $("count").innerHTML = `<strong>${list.length}</strong> / ${songs.length} 曲を表示中`;
  $("empty").hidden = list.length > 0;
  $("song-list").innerHTML =
    sortMode === "artist" ? renderArtistView(list, query) : renderTitleView(list, query);
  syncSelectionBar();
}

/* ---------- 統計 ---------- */

function renderStats() {
  const artistCount = new Set(songs.map((s) => s.artist).filter(Boolean)).size;
  const groupCount = new Set(songs.map((s) => s.group).filter(Boolean)).size;
  $("stats").innerHTML = [
    `<span class="stat"><strong>${songs.length}</strong> 曲</span>`,
    `<span class="stat"><strong>${artistCount}</strong> アーティスト</span>`,
    `<span class="stat"><strong>${groupCount}</strong> 行</span>`,
  ].join("");
}

/* ---------- フィルタ・ジャンプ ---------- */

function buildFilters() {
  const groups = [...new Set(songs.map((s) => s.group).filter(Boolean))];
  const initials = [...new Set(songs.map((s) => s.initial).filter(Boolean))];

  const groupBox = $("group-filters");
  groupBox.innerHTML =
    `<button type="button" class="filter-btn active" data-group="">すべて</button>` +
    groups
      .map(
        (g) =>
          `<button type="button" class="filter-btn" data-group="${escapeHtml(g)}">${escapeHtml(g)}</button>`
      )
      .join("");
  groupBox.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-group]");
    if (!btn) return;
    activeGroup = btn.dataset.group;
    activeInitial = "";
    syncFilterButtons();
    render();
  });

  const initialBox = $("initial-filters");
  initialBox.innerHTML = initials
    .map(
      (i) =>
        `<button type="button" class="filter-btn" data-initial="${escapeHtml(i)}">${escapeHtml(i)}</button>`
    )
    .join("");
  initialBox.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-initial]");
    if (!btn) return;
    activeInitial = activeInitial === btn.dataset.initial ? "" : btn.dataset.initial;
    syncFilterButtons();
    render();
  });

  // 頭文字（行）ジャンプチップ: 存在する行だけ
  const jumpBox = $("jump-chips");
  jumpBox.innerHTML =
    `<span class="jump-label">ジャンプ</span>` +
    groups
      .map(
        (g) =>
          `<button type="button" class="jump-chip" data-jump="${escapeHtml(g)}">${escapeHtml(g.replace(/行$/, ""))}</button>`
      )
      .join("");
  jumpBox.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-jump]");
    if (!btn) return;
    jumpToGroup(btn.dataset.jump);
  });
}

function jumpToGroup(group) {
  // 絞り込みで対象が消えている場合は絞り込みを解除してからジャンプ
  let target = document.getElementById(`jump-${group}`);
  if (!target) {
    activeGroup = "";
    activeInitial = "";
    $("search").value = "";
    syncFilterButtons();
    render();
    target = document.getElementById(`jump-${group}`);
  }
  if (!target) return;
  const controlsHeight = $("controls").offsetHeight;
  const y = target.getBoundingClientRect().top + window.scrollY - controlsHeight - 14;
  window.scrollTo({ top: Math.max(y, 0), behavior: "smooth" });
}

function syncFilterButtons() {
  document.querySelectorAll("[data-group]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.group === activeGroup);
  });
  document.querySelectorAll("[data-initial]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.initial === activeInitial);
  });
}

/* ---------- 選択・コピー ---------- */

function toggleSelect(id) {
  if (selected.has(id)) selected.delete(id);
  else selected.add(id);
  document
    .querySelectorAll(`[data-song-id="${id}"]`)
    .forEach((card) => {
      const on = selected.has(id);
      card.classList.toggle("selected", on);
      card.setAttribute("aria-checked", String(on));
      card.querySelector(".check").textContent = on ? "✓" : "";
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

async function sendRequest(song, button) {
  if (!requestApiBase || !song) return;
  if (config.requestNotice) {
    showToast(config.requestNotice);
    return;
  }
  const savedName = localStorage.getItem("spoonRequestName") || "";
  const input = window.prompt(
    `「${song.title}」をリクエストします。\nお名前（任意・空欄でもOK）`,
    savedName
  );
  if (input === null) return; // キャンセル
  const name = input.trim().slice(0, 30);
  localStorage.setItem("spoonRequestName", name);

  if (button) {
    button.disabled = true;
    button.textContent = "送信中…";
  }
  try {
    const res = await fetch(`${requestApiBase}/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: song.title, artist: song.artist || "", name }),
    });
    const data = await res.json().catch(() => ({}));
    showToast(
      data.message ||
        (res.ok ? "リクエストを送りました！" : "送信に失敗しました。少し待って再度お試しください。")
    );
  } catch {
    showToast("送信に失敗しました。通信環境を確認して再度お試しください。");
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "🎵 リクエスト";
    }
  }
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.hidden = false;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => (toast.hidden = true), 300);
  }, 2200);
}

/* ---------- ランダム ---------- */

function pickRandom() {
  const list = filteredSongs();
  const box = $("random-result");
  if (!list.length) {
    box.hidden = true;
    return;
  }
  const song = list[Math.floor(Math.random() * list.length)];
  box.innerHTML = `<p class="label">🎲 ランダムピック（タップで選択できます）</p>` + songCard(song);
  box.hidden = false;
  box.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

/* ---------- 初期化 ---------- */

function setupControls() {
  $("search").addEventListener("input", render);
  $("random-btn").addEventListener("click", pickRandom);

  document.querySelectorAll("[data-sort]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.sort === sortMode);
    btn.addEventListener("click", () => {
      sortMode = btn.dataset.sort;
      document
        .querySelectorAll("[data-sort]")
        .forEach((b) => b.classList.toggle("active", b.dataset.sort === sortMode));
      render();
    });
  });

  const collapseBtn = $("collapse-btn");
  collapseBtn.addEventListener("click", () => {
    const collapsed = $("controls").classList.toggle("collapsed");
    collapseBtn.textContent = collapsed ? "▼" : "▲";
    collapseBtn.setAttribute("aria-expanded", String(!collapsed));
    collapseBtn.title = collapsed ? "検索パネルを開く" : "検索パネルを折りたたむ";
  });

  // 曲タップで選択トグル（リストとランダム結果の両方）
  const onCardActivate = (e) => {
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
    const res = await fetch("songs.json");
    if (!res.ok) throw new Error(res.status);
    songs = await res.json();
    songs.forEach((s, i) => (s._id = i));
    if (!config.updatedAt) {
      const modified = res.headers.get("Last-Modified");
      if (modified) {
        $("site-updated").textContent = `曲データ更新日: ${formatDate(modified)}`;
      }
    }
  } catch (err) {
    $("count").textContent = "曲データの読み込みに失敗しました。";
    return;
  }
  renderStats();
  buildFilters();
  render();
}

init();
