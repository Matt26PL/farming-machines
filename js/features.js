/* ===== Funkcje dla odwiedzających: wyszukiwarka globalna, porównywarka, zdjęcia wg gry,
        ostatnio oglądane, skróty klawiszowe ===== */
const RECENT_KEY = "fs_catalog_recent_v1";
const COMPARE_KEY = "fs_catalog_compare_v1";
let compareIds = [];
let recentIds = [];
let searchIdx = null;
let searchVocab = null;

const byId = id => document.getElementById(id);

function onDataChanged() { searchIdx = null; searchVocab = null; }

function showToast(msg) {
  let t = byId("toast");
  if (!t) {
    t = document.createElement("div");
    t.id = "toast";
    t.className = "toast";
    t.setAttribute("role", "status");
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.remove("show"), 2800);
}

function copyText(text) {
  const done = () => showToast("🔗 Skopiowano link do schowka");
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
  } else {
    fallbackCopy(text, done);
  }
}
function fallbackCopy(text, done) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand("copy"); done(); } catch (e) { showToast("Nie udało się skopiować – skopiuj adres z paska przeglądarki"); }
  document.body.removeChild(ta);
}

/* ---------- Nawigacja pomocnicza ---------- */
function openMachineInContext(id) {
  const m = machineData.find(x => x.id === id);
  if (!m) return;
  const params = new URLSearchParams();
  params.set("view", "machines");
  params.set("brand", m.brand);
  params.set("machine", String(id));
  modalOpenedFromHash = false;
  markUiNav();
  window.location.hash = params.toString();
}

function openAllMachinesWithQuery(q) {
  if (currentViewState.view === "machines" && !currentViewState.brand) {
    byId("searchInput").value = q;
    currentLimit = PAGE_SIZE;
    renderMachines();
  } else {
    markUiNav();
    window.location.hash = "view=machines&q=" + encodeURIComponent(q);
  }
}

/* ---------- 1. Wyszukiwarka globalna ---------- */
// Odległość edycyjna z zamianą sąsiednich liter (typowa literówka: "fednt" -> "fendt" = 1)
function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  let prev2 = null;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
      }
    }
    prev2 = prev;
    prev = cur;
  }
  return prev[n];
}

function buildSearchIndex() {
  searchIdx = machineData.map(m => ({
    m,
    h: normText(`${m.brand} ${m.model} ${(m.dlcTags || []).join(" ")}`),
    b: normText(m.brand)
  }));
  const set = new Set();
  searchIdx.forEach(x => x.h.split(" ").forEach(w => { if (w.length >= 3) set.add(w); }));
  searchVocab = [...set];
}

function runSearch(qn) {
  const tokens = qn.split(" ");
  const compact = qn.replace(/ /g, "");
  const brandMap = new Map();
  const hits = [];
  searchIdx.forEach(x => {
    if (tokens.every(t => x.h.includes(t)) || x.h.replace(/ /g, "").includes(compact)) hits.push(x);
    if (tokens.every(t => x.b.includes(t)) || x.b.replace(/ /g, "").includes(compact)) {
      brandMap.set(x.m.brand, (brandMap.get(x.m.brand) || 0) + 1);
    }
  });
  const score = x => x.h.startsWith(qn) ? 0 : (x.h.split(" ").some(w => w.startsWith(tokens[0])) ? 1 : 2);
  hits.sort((a, b) => score(a) - score(b) || (a.m.brand + a.m.model).localeCompare(b.m.brand + b.m.model, "pl"));
  const brands = [...brandMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => (normText(b.name).startsWith(qn) ? 1 : 0) - (normText(a.name).startsWith(qn) ? 1 : 0) || b.count - a.count)
    .slice(0, 5);

  let suggest = null;
  if (!hits.length && !brands.length) {
    const vocabSet = new Set(searchVocab);
    const fixed = tokens.map(t => {
      if (t.length < 3 || vocabSet.has(t)) return t;
      const lim = t.length > 5 ? 2 : 1;
      let best = t, bd = 9;
      for (const w of searchVocab) { const d = lev(t, w); if (d < bd && d <= lim) { bd = d; best = w; } }
      return best;
    });
    const joined = fixed.join(" ");
    if (joined !== qn) suggest = joined;
  }
  return { brands, machines: hits.slice(0, 10), total: hits.length, suggest };
}

function renderGlobalResults() {
  const input = byId("globalSearch"), box = byId("gsResults");
  const q = input.value;
  const qn = normText(q);
  if (!qn) { box.classList.add("hidden"); box.innerHTML = ""; return; }
  if (!searchIdx) buildSearchIndex();
  const r = runSearch(qn);
  let html = "";
  if (r.brands.length) {
    html += `<div class="gs-head">Marki</div>` + r.brands.map(b =>
      `<button type="button" class="gs-item" role="option" data-type="brand" data-v="${esc(b.name)}">
         <span class="gs-ico">🏭</span><span class="gs-main">${esc(b.name)}</span><span class="gs-sub">${b.count} maszyn</span></button>`).join("");
  }
  if (r.machines.length) {
    html += `<div class="gs-head">Maszyny (${r.total})</div>` + r.machines.map(x => {
      const m = x.m, img = getMachineImage(m);
      return `<button type="button" class="gs-item" role="option" data-type="machine" data-v="${m.id}">
        <span class="gs-thumb">${img ? `<img src="${esc(img)}" alt="" loading="lazy" />` : ""}</span>
        <span class="gs-main">${esc(m.brand)} ${esc(m.model)}</span>
        <span class="gs-sub">${esc(formatMachineCategoriesPL(m))} • ${esc(sortGamesList(m.games).join(", "))}</span></button>`;
    }).join("");
    if (r.total > r.machines.length) {
      html += `<button type="button" class="gs-item gs-all" data-type="all" data-v="${esc(q.trim())}">Pokaż wszystkie wyniki (${r.total}) w katalogu →</button>`;
    }
  }
  if (!html) {
    html = `<div class="gs-empty">Brak wyników dla „${esc(q)}”.</div>`;
    if (r.suggest) html += `<button type="button" class="gs-item" data-type="suggest" data-v="${esc(r.suggest)}">Czy chodziło o: <strong>${esc(r.suggest)}</strong>?</button>`;
  }
  box.innerHTML = html;
  box.classList.remove("hidden");
}

function closeGlobalResults() { byId("gsResults").classList.add("hidden"); }

function activateGsItem(el) {
  const t = el.dataset.type, v = el.dataset.v;
  const input = byId("globalSearch");
  if (t === "suggest") { input.value = v; renderGlobalResults(); input.focus(); return; }
  closeGlobalResults();
  if (t === "brand") { input.value = ""; navigateToMachines(v); }
  else if (t === "machine") { input.value = ""; openMachineInContext(parseInt(v, 10)); }
  else if (t === "all") { openAllMachinesWithQuery(v); input.value = ""; }
}

function initGlobalSearch() {
  const input = byId("globalSearch"), box = byId("gsResults");
  input.addEventListener("input", renderGlobalResults);
  input.addEventListener("focus", renderGlobalResults);
  box.addEventListener("mousedown", e => e.preventDefault());
  box.addEventListener("click", e => { const it = e.target.closest(".gs-item"); if (it) activateGsItem(it); });
  input.addEventListener("keydown", (e) => {
    const items = [...box.querySelectorAll(".gs-item")];
    const cur = items.findIndex(i => i.classList.contains("active"));
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!items.length) return;
      e.preventDefault();
      const next = e.key === "ArrowDown" ? (cur + 1) % items.length : (cur <= 0 ? items.length - 1 : cur - 1);
      items.forEach(i => i.classList.remove("active"));
      items[next].classList.add("active");
      if (items[next].scrollIntoView) items[next].scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      const target = cur >= 0 ? items[cur] : items[0];
      if (target) { e.preventDefault(); activateGsItem(target); }
    } else if (e.key === "Escape") {
      closeGlobalResults();
      input.blur();
    }
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".gs-wrap")) closeGlobalResults(); });
}

/* ---------- 2. Porównywarka ---------- */
function loadCompare() {
  try { const a = JSON.parse(safeStorageGet(COMPARE_KEY) || "[]"); if (Array.isArray(a)) compareIds = a.filter(Number.isInteger).slice(0, 3); } catch (e) {}
}
function saveCompare() { safeStorageSet(COMPARE_KEY, JSON.stringify(compareIds)); }
function isInCompare(id) { return compareIds.includes(id); }

function toggleCompare(id) {
  const i = compareIds.indexOf(id);
  if (i >= 0) compareIds.splice(i, 1);
  else {
    if (compareIds.length >= 3) { showToast("Do porównania można dodać maksymalnie 3 maszyny"); return false; }
    compareIds.push(id);
  }
  saveCompare();
  renderCompareTray();
  syncCompareButtons();
  return isInCompare(id);
}

function syncCompareButtons() {
  document.querySelectorAll(".cmp-btn").forEach(b => {
    const host = b.closest("[data-id]");
    if (host) b.classList.toggle("on", isInCompare(parseInt(host.dataset.id, 10)));
  });
  updateModalCompareBtn();
}

function renderCompareTray() {
  const tray = byId("compareTray");
  compareIds = compareIds.filter(id => machineData.some(m => m.id === id));
  if (!compareIds.length) { tray.classList.add("hidden"); tray.innerHTML = ""; return; }
  const chips = compareIds.map(id => {
    const m = machineData.find(x => x.id === id);
    return `<span class="cmp-chip">${esc(m.brand)} ${esc(m.model)}<button type="button" data-rm="${id}" aria-label="Usuń z porównania">&times;</button></span>`;
  }).join("");
  tray.innerHTML = `<strong>⚖ Porównanie (${compareIds.length}/3)</strong>${chips}
    <button type="button" class="btn-primary" id="cmpOpenBtn" ${compareIds.length < 2 ? "disabled" : ""}>Porównaj</button>
    <button type="button" class="btn-reset" id="cmpClearBtn">Wyczyść</button>`;
  tray.classList.remove("hidden");
}

function numRow(items, label, get, fmt, best) {
  const vals = items.map(get);
  const pos = vals.filter(v => v > 0);
  let target = null;
  if (best && pos.length >= 2 && new Set(pos).size > 1) target = best === "max" ? Math.max(...pos) : Math.min(...pos);
  return `<tr><th>${label}</th>${vals.map(v => `<td class="${target !== null && v === target ? "best" : ""}">${v > 0 ? fmt(v) : "—"}</td>`).join("")}</tr>`;
}

function openCompareModal() {
  const items = compareIds.map(id => machineData.find(m => m.id === id)).filter(Boolean);
  if (items.length < 2) { showToast("Wybierz co najmniej 2 maszyny do porównania"); return; }
  const loc = n => n.toLocaleString("pl-PL");
  const head = items.map(m => {
    const img = getMachineImage(m);
    return `<th class="cmp-col"><div class="cmp-img">${img ? `<img src="${esc(img)}" alt="" />` : ""}</div>
      <div class="cmp-name">${esc(m.brand)}<br><strong>${esc(m.model)}</strong></div>
      <button type="button" class="tag-x" data-rm="${m.id}" title="Usuń z porównania">&times;</button></th>`;
  }).join("");
  const rows = [
    numRow(items, "Cena", m => m.price || 0, v => loc(v) + " €", "min"),
    numRow(items, "Moc", m => m.power || 0, v => v + " KM", "max"),
    numRow(items, "Wymagana moc", m => m.neededPower || 0, v => v + " KM"),
    numRow(items, "Szerokość robocza", m => m.workingWidth || 0, v => v + " m", "max"),
    numRow(items, "Pojemność", m => m.capacity || 0, v => loc(v) + " l", "max"),
    numRow(items, "Prędkość maks.", m => m.maxSpeed || 0, v => v + " km/h", "max"),
    numRow(items, "Konfiguracje silnika", m => m.engineConfigs || 0, v => String(v)),
    numRow(items, "Masa", m => m.mass || 0, v => loc(v) + " kg"),
    `<tr><th>Kategorie</th>${items.map(m => `<td>${esc(formatMachineCategoriesPL(m))}</td>`).join("")}</tr>`,
    `<tr><th>Części gry</th>${items.map(m => `<td>${sortGamesList(m.games).map(g => `<span class="game-tag">${esc(g)}</span>`).join(" ")}</td>`).join("")}</tr>`,
    `<tr><th>Źródło</th>${items.map(m => `<td>${(m.dlcTags && m.dlcTags.length) ? m.dlcTags.map(t => `<span class="dlc-tag">${esc(t)}</span>`).join(" ") : "Podstawka"}</td>`).join("")}</tr>`
  ].join("");
  byId("compareBody").innerHTML = `<table class="compare-table"><thead><tr><th></th>${head}</tr></thead><tbody>${rows}</tbody></table>
    <p class="muted cmp-legend">Zielone pole = najlepsza wartość (najtańsza / największa). Pola z „—” oznaczają brak danych.</p>`;
  byId("compareModalOverlay").classList.add("active");
}

function closeCompareModal() {
  byId("compareModalOverlay").classList.remove("active");
  const p = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  if (p.has("cmp")) { p.delete("cmp"); replaceHash(p.toString()); }
}

function loadCompareFromHash(str) {
  const ids = String(str || "").split(",").map(x => parseInt(x, 10)).filter(id => machineData.some(m => m.id === id)).slice(0, 3);
  if (ids.length < 2) return;
  compareIds = ids;
  saveCompare();
  renderCompareTray();
  syncCompareButtons();
  if (!byId("compareModalOverlay").classList.contains("active")) openCompareModal();
}

function initCompare() {
  loadCompare();
  renderCompareTray();
  byId("compareTray").addEventListener("click", (e) => {
    const rm = e.target.closest("[data-rm]");
    if (rm) { toggleCompare(parseInt(rm.dataset.rm, 10)); return; }
    if (e.target.id === "cmpOpenBtn") openCompareModal();
    if (e.target.id === "cmpClearBtn") { compareIds = []; saveCompare(); renderCompareTray(); syncCompareButtons(); }
  });
  byId("compareBody").addEventListener("click", (e) => {
    const rm = e.target.closest("[data-rm]");
    if (!rm) return;
    toggleCompare(parseInt(rm.dataset.rm, 10));
    if (compareIds.length < 2) closeCompareModal(); else openCompareModal();
  });
  byId("compareModalClose").onclick = closeCompareModal;
  byId("compareModalOverlay").addEventListener("click", (e) => { if (e.target.id === "compareModalOverlay") closeCompareModal(); });
  byId("compareCopyBtn").onclick = () => {
    const base = window.location.href.split("#")[0];
    copyText(`${base}#cmp=${compareIds.join(",")}`);
  };
  byId("modalCompareBtn").onclick = () => {
    if (currentModalMachine) toggleCompare(currentModalMachine.id);
  };
}

function updateModalCompareBtn() {
  const b = byId("modalCompareBtn");
  if (!b || !currentModalMachine) return;
  const on = isInCompare(currentModalMachine.id);
  b.textContent = on ? "✔ W porównaniu (kliknij, aby usunąć)" : "⚖ Dodaj do porównania";
  b.classList.toggle("on", on);
}

/* ---------- 3. Modal: zdjęcia wg wersji gry, strzałki, ostatnio oglądane ---------- */
function onModalShown(m) {
  // zakładki zdjęć dla poszczególnych części gry
  const tabs = byId("modalImgTabs");
  const imgs = m.images || {};
  const games = sortGamesList(Object.keys(imgs).filter(g => imgs[g]));
  tabs.innerHTML = "";
  if (games.length >= 2) {
    const box = byId("modalImgBox");
    box.style.display = "flex";
    let img = box.querySelector("img");
    if (!img) { img = document.createElement("img"); box.innerHTML = ""; box.appendChild(img); }
    const startGame = games.find(g => imgs[g] === m.image) || games[games.length - 1];
    const show = (g) => {
      box.style.display = "flex";
      img.src = imgs[g];
      img.alt = `${m.brand} ${m.model} (${g})`;
      tabs.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.g === g));
    };
    games.forEach(g => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.g = g;
      b.textContent = g;
      b.onclick = () => show(g);
      tabs.appendChild(b);
    });
    show(startGame);
    tabs.classList.remove("hidden");
  } else {
    tabs.classList.add("hidden");
  }

  // strzałki do sąsiednich maszyn z aktualnej listy
  const nav = byId("modalNav");
  const ids = lastFiltered.map(x => x.id);
  const i = ids.indexOf(m.id);
  const usable = currentViewState.view === "machines" && i >= 0 && ids.length > 1;
  nav.classList.toggle("hidden", !usable);
  if (usable) {
    byId("modalPos").textContent = `${i + 1} / ${ids.length}`;
    byId("modalPrev").disabled = i === 0;
    byId("modalNext").disabled = i === ids.length - 1;
  }

  updateModalCompareBtn();
  pushRecent(m.id);
}

function openNeighbor(delta) {
  if (!currentModalMachine || currentViewState.view !== "machines") return;
  const ids = lastFiltered.map(x => x.id);
  const i = ids.indexOf(currentModalMachine.id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= ids.length) return;
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  params.set("machine", String(ids[j]));
  if (replaceHash(params.toString())) syncFromHash();
  else window.location.hash = params.toString();
}

function loadRecent() {
  try { const a = JSON.parse(safeStorageGet(RECENT_KEY) || "[]"); if (Array.isArray(a)) recentIds = a.filter(Number.isInteger).slice(0, 10); } catch (e) {}
}
function pushRecent(id) {
  recentIds = [id, ...recentIds.filter(x => x !== id)].slice(0, 10);
  safeStorageSet(RECENT_KEY, JSON.stringify(recentIds));
  renderRecent();
}
function renderRecent() {
  const wrap = byId("recentWrap");
  if (!wrap) return;
  const items = recentIds.map(id => machineData.find(m => m.id === id)).filter(Boolean).slice(0, 8);
  if (!items.length) { wrap.classList.add("hidden"); wrap.innerHTML = ""; return; }
  wrap.innerHTML = `<span class="recent-label">Ostatnio oglądane:</span>` + items.map(m => {
    const img = getMachineImage(m);
    return `<button type="button" class="recent-chip" data-id="${m.id}" title="${esc(m.brand + " " + m.model)}">
      ${img ? `<img src="${esc(img)}" alt="" loading="lazy" />` : ""}<span>${esc(m.brand)} ${esc(m.model)}</span></button>`;
  }).join("") + `<button type="button" class="recent-clear" id="recentClearBtn" title="Wyczyść listę">✕</button>`;
  wrap.classList.remove("hidden");
}

/* ---------- Skróty klawiszowe ---------- */
function initShortcuts() {
  // Esc w nowych oknach: zamyka najwyższe z nich i nie przepuszcza zdarzenia do starszej obsługi
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const oldOnes = ["editModalOverlay", "mergeModalOverlay", "bulkCatModalOverlay", "dupesModalOverlay"];
    if (oldOnes.some(id => byId(id).classList.contains("active"))) return;
    const order = ["brandModalOverlay", "historyModalOverlay", "qualityModalOverlay", "compareModalOverlay"];
    const open = order.find(id => byId(id) && byId(id).classList.contains("active"));
    if (!open) return;
    e.stopPropagation();
    e.preventDefault();
    if (open === "compareModalOverlay") closeCompareModal();
    else byId(open).classList.remove("active");
  }, true);

  document.addEventListener("keydown", (e) => {
    const tag = (e.target.tagName || "").toLowerCase();
    const typing = tag === "input" || tag === "textarea" || tag === "select" || e.target.isContentEditable;
    if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      byId("globalSearch").focus();
      byId("globalSearch").select();
      return;
    }
    if (!typing && (e.key === "ArrowLeft" || e.key === "ArrowRight") &&
        byId("modalOverlay").classList.contains("active") &&
        !document.querySelector(".modal-overlay.active:not(#modalOverlay)")) {
      e.preventDefault();
      openNeighbor(e.key === "ArrowLeft" ? -1 : 1);
    }
  });
}

function initFeatures() {
  loadRecent();
  initGlobalSearch();
  initCompare();
  initShortcuts();
  renderRecent();

  byId("modalPrev").onclick = () => openNeighbor(-1);
  byId("modalNext").onclick = () => openNeighbor(1);
  byId("copyLinkBtn").onclick = () => copyText(window.location.href);

  byId("recentWrap").addEventListener("click", (e) => {
    if (e.target.closest("#recentClearBtn")) { recentIds = []; safeStorageSet(RECENT_KEY, "[]"); renderRecent(); return; }
    const chip = e.target.closest(".recent-chip");
    if (chip) openMachineInContext(parseInt(chip.dataset.id, 10));
  });
}
