/* ===== Narzędzia admina – działają wyłącznie lokalnie (file://) ===== */

function updateAdminHeroButtons() {
  if (!IS_LOCAL_ADMIN) return;
  byId("findDupesBtn").classList.toggle("hidden", !manageMode);
  byId("renameBrandBtn").classList.toggle("hidden", !(manageMode && activeBrand));
}

function updateAdminUI() {
  if (!IS_LOCAL_ADMIN) return;
  const undo = byId("dockUndoBtn"), redo = byId("dockRedoBtn");
  undo.disabled = undoStack.length === 0;
  redo.disabled = redoStack.length === 0;
  undo.title = undoStack.length ? "Cofnij: " + undoStack[undoStack.length - 1].label : "Brak zmian do cofnięcia";
  redo.title = redoStack.length ? "Ponów: " + redoStack[redoStack.length - 1].label : "Brak zmian do ponowienia";
  byId("dockChangeCount").textContent = changeLog.length;
  const all = byId("dockSelectAllBtn");
  const inList = currentViewState.view === "machines";
  all.disabled = !inList || lastFiltered.length === 0;
  all.textContent = inList ? `☑ Zaznacz wszystkie z filtra (${lastFiltered.length})` : "☑ Zaznacz wszystkie z filtra";
}

/* ---------- Zaznaczanie: zakres shiftem + wszystkie z filtra ---------- */
function syncSelectionUI() {
  document.querySelectorAll("[data-id]").forEach(el => {
    if (!el.classList.contains("machine-card") && el.tagName !== "TR") return;
    const sel = selectedIds.has(parseInt(el.dataset.id, 10));
    el.classList.toggle("selected-for-merge", sel);
    const cb = el.querySelector(".sel-cb");
    if (cb) cb.checked = sel;
  });
}

function handleSelectClick(id, shift, forceState) {
  const on = forceState !== undefined ? forceState : !selectedIds.has(id);
  const apply = (x) => { if (on) selectedIds.add(x); else selectedIds.delete(x); };
  if (shift && lastClickedId != null && lastClickedId !== id) {
    const ids = lastFiltered.map(m => m.id);
    const a = ids.indexOf(lastClickedId), b = ids.indexOf(id);
    if (a >= 0 && b >= 0) {
      const [s, e] = a < b ? [a, b] : [b, a];
      for (let i = s; i <= e; i++) apply(ids[i]);
    } else apply(id);
  } else apply(id);
  lastClickedId = id;
  syncSelectionUI();
  updateManageDock();
}

function selectAllFromFilter() {
  if (currentViewState.view !== "machines" || !lastFiltered.length) return;
  if (lastFiltered.length > 200 && !confirm(`Zaznaczyć wszystkie ${lastFiltered.length} maszyn z aktualnego filtra?`)) return;
  lastFiltered.forEach(m => selectedIds.add(m.id));
  syncSelectionUI();
  updateManageDock();
  showToast(`Zaznaczono ${lastFiltered.length} maszyn`);
}

/* ---------- Dziennik zmian ---------- */
function renderHistory() {
  const list = byId("historyList");
  if (!changeLog.length) {
    list.innerHTML = `<div class="empty-state">Brak zmian od ostatniego zapisu do pliku.</div>`;
  } else {
    list.innerHTML = [...changeLog].reverse().map(e => {
      const t = new Date(e.t).toLocaleTimeString("pl-PL");
      return `<div class="log-row"><span class="log-time">${t}</span><span>${esc(e.label)}</span></div>`;
    }).join("");
  }
  byId("historyCount").textContent = changeLog.length;
}
function openHistoryModal() {
  if (!IS_LOCAL_ADMIN) return;
  renderHistory();
  byId("historyModalOverlay").classList.add("active");
}

/* ---------- Marki: zmiana nazwy i scalanie ---------- */
function brandCounts() {
  const map = new Map();
  machineData.forEach(m => map.set(m.brand, (map.get(m.brand) || 0) + 1));
  return map;
}

function renameBrand(from, to) {
  from = from.trim(); to = to.trim();
  if (!from || !to || from === to) return 0;
  let n = 0;
  machineData.forEach(m => { if (m.brand === from) { m.brand = to; n++; } });
  if (logosMap[from]) {
    if (!logosMap[to]) logosMap[to] = logosMap[from];
    delete logosMap[from];
  }
  persistLocalChanges(`Marka: ${from} → ${to} (${n} maszyn)`);
  return n;
}

function updateBrandPreview() {
  const from = byId("brandFromInput").value.trim(), to = byId("brandToInput").value.trim();
  const counts = brandCounts();
  const box = byId("brandPreview"), btn = byId("brandApplyBtn");
  btn.disabled = true;
  if (!from || !counts.has(from)) { box.textContent = from ? "Taka marka źródłowa nie istnieje." : "Wybierz markę źródłową z listy poniżej."; return; }
  if (!to) { box.textContent = "Wpisz nową nazwę albo nazwę istniejącej marki (scalenie)."; return; }
  if (to === from) { box.textContent = "Nazwa docelowa jest taka sama jak źródłowa."; return; }
  const n = counts.get(from);
  if (counts.has(to)) box.textContent = `Scalenie: ${n} maszyn marki „${from}” trafi do marki „${to}” (ma już ${counts.get(to)} maszyn).`;
  else box.textContent = `Zmiana nazwy: ${n} maszyn marki „${from}” → „${to}”.`;
  if (logosMap[from] && !logosMap[to]) box.textContent += " Logo zostanie przeniesione.";
  btn.disabled = false;
}

function renderBrandList() {
  const q = normText(byId("brandListSearch").value);
  const rows = [...brandCounts().entries()]
    .filter(([n]) => !q || normText(n).includes(q))
    .sort((a, b) => a[0].localeCompare(b[0], "pl"))
    .slice(0, 120);
  byId("brandListBox").innerHTML = rows.map(([n, c]) =>
    `<div class="q-item"><span>${esc(n)} <small>(${c})${logosMap[n] ? "" : " • bez logo"}</small></span>
       <button type="button" class="btn-secondary" data-pick="${esc(n)}">Wybierz</button></div>`).join("") ||
    `<div class="empty-state">Brak marek.</div>`;
}

function openBrandManager(from, to) {
  if (!IS_LOCAL_ADMIN) return;
  byId("brandDatalist").innerHTML = [...brandCounts().keys()].sort((a, b) => a.localeCompare(b, "pl"))
    .map(n => `<option value="${esc(n)}"></option>`).join("");
  byId("brandFromInput").value = from || "";
  byId("brandToInput").value = to || "";
  byId("brandListSearch").value = "";
  renderBrandList();
  updateBrandPreview();
  byId("brandModalOverlay").classList.add("active");
  (from ? byId("brandToInput") : byId("brandFromInput")).focus();
}

function applyBrandRename() {
  const from = byId("brandFromInput").value.trim(), to = byId("brandToInput").value.trim();
  const counts = brandCounts();
  if (!counts.has(from) || !to || from === to) return;
  const merging = counts.has(to);
  if (!confirm(merging ? `Scalić markę „${from}” z „${to}”?` : `Zmienić nazwę marki „${from}” na „${to}”?`)) return;
  const wasActive = activeBrand === from;
  const n = renameBrand(from, to);
  byId("brandModalOverlay").classList.remove("active");
  refreshAllAfterMutation();
  if (wasActive) navigateToMachines(to);
  showToast(`Przeniesiono ${n} maszyn do marki „${to}”`);
}

/* ---------- Jakość danych ---------- */
let qualityOpenId = null;
let qualityIssues = [];

function computeQualityIssues() {
  const issues = [];
  const add = (id, title, hint, kind, items) => issues.push({ id, title, hint, kind, items });
  const cats = m => getMachineCategories(m);

  add("noprice", "Bez ceny (0 €)", "Cena równa 0 wyświetla się jako „—”.", "machines", machineData.filter(m => !(m.price > 0)));
  add("misc", "Kategoria „Różne” lub brak kategorii", "Warto przypisać konkretną kategorię.", "machines",
    machineData.filter(m => cats(m).includes("misc")));
  add("unkcat", "Kategoria bez tłumaczenia (surowy klucz)", "Dodaj tłumaczenie w categories.js albo utwórz kategorię własną.", "machines",
    machineData.filter(m => cats(m).some(c => !categoryNamesPL[c] && !customCategoriesMap[c])));
  add("placeholder", "Nazwa z nierozwiązanym placeholderem (%s, $l10n)", "Pozostałość po imporcie z gry – popraw nazwę.", "machines",
    machineData.filter(m => /%s|\$l10n/.test(m.model)));
  add("noimg", "Bez zdjęcia", "Karta pokaże tylko placeholder.", "machines", machineData.filter(m => !m.image));
  add("nogames", "Bez przypisanej części gry", "Maszyna nie pojawi się przy filtrowaniu po grze.", "machines",
    machineData.filter(m => !(m.games && m.games.length)));
  add("notractorpower", "Ciągniki bez mocy", "Brak mocy psuje sortowanie i statystyki.", "machines",
    machineData.filter(m => getMachineMainGroups(m).has("tractors") && !(m.power > 0)));

  const groups = new Map();
  machineData.forEach(m => {
    const k = normText(m.brand) + "|" + normText(m.model);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(m);
  });
  add("dupes", "Możliwe duble (ta sama marka i nazwa)", "Zwykle ta sama maszyna z różnych części gry – można scalić.", "groups",
    [...groups.values()].filter(g => g.length > 1).sort((a, b) => a[0].brand.localeCompare(b[0].brand, "pl")));

  const counts = brandCounts();
  const brandItems = names => names.map(n => ({ name: n, count: counts.get(n) }));
  add("brandnologo", "Marki bez logo", "Na kafelku marki pojawi się monogram.", "brands",
    brandItems([...counts.keys()].filter(n => !logosMap[n]).sort((a, b) => a.localeCompare(b, "pl"))));
  add("brandjunk", "Podejrzane nazwy marek", "Np. Trailer, Baleloader, Inne – to raczej kategorie, nie marki.", "brands",
    brandItems([...counts.keys()].filter(n => /^(inne|trailer|baleloader|unknown|misc|other|various)$/i.test(n.trim()))));
  add("brandone", "Marki z jedną maszyną", "Część może być literówką lub wariantem innej marki.", "brands",
    brandItems([...counts.entries()].filter(([, c]) => c === 1).map(([n]) => n).sort((a, b) => a.localeCompare(b, "pl"))));

  const names = [...counts.keys()], pairs = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const a = normText(names[i]), b = normText(names[j]);
    if (!a || !b) continue;
    if (a === b || a.replace(/ /g, "") === b.replace(/ /g, "") || b.startsWith(a + " ") || a.startsWith(b + " ")) {
      pairs.push({ a: names[i], b: names[j], ca: counts.get(names[i]), cb: counts.get(names[j]) });
    }
  }
  add("brandpairs", "Podobne marki (np. Deutz / Deutz-Fahr)", "Możliwe warianty tej samej marki – scal jedną z drugą.", "pairs", pairs);
  return issues;
}

function renderQualityDetail(issue) {
  const items = issue.items;
  const hint = `<p class="muted q-hint">${esc(issue.hint)}</p>`;
  if (issue.kind === "machines") {
    const rows = items.slice(0, 50).map(m =>
      `<div class="q-item"><span>#${m.id} ${esc(m.brand)} ${esc(m.model)} <small>[${esc(sortGamesList(m.games).join(", "))}]</small></span>
        <span class="q-btns"><button type="button" class="btn-secondary" data-qa="edit" data-id="${m.id}">✏ Edytuj</button>
        <button type="button" class="btn-secondary" data-qa="show" data-id="${m.id}">👁 Pokaż</button></span></div>`).join("");
    const more = items.length > 50 ? `<div class="muted">… i jeszcze ${items.length - 50}</div>` : "";
    return `<div class="q-detail">${hint}<div class="q-tools"><button type="button" class="btn-amber" data-qa="selectall" data-q="${issue.id}">☑ Zaznacz wszystkie (${items.length}) w katalogu</button></div>${rows}${more}</div>`;
  }
  if (issue.kind === "groups") {
    const rows = items.slice(0, 40).map((g, gi) =>
      `<div class="dupe-group"><div class="dupe-group-head"><strong>${esc(g[0].brand)} ${esc(g[0].model)}</strong>
        <button type="button" class="btn-amber" data-qa="merge" data-gi="${gi}">🔗 Scal (${g.length})</button></div>
        <div class="dupe-items">${g.map(m => `<div>• #${m.id} ${esc(m.model)} <small>[${esc(sortGamesList(m.games).join(", "))}]</small></div>`).join("")}</div></div>`).join("");
    return `<div class="q-detail">${hint}${rows}${items.length > 40 ? `<div class="muted">… i jeszcze ${items.length - 40} grup</div>` : ""}</div>`;
  }
  if (issue.kind === "brands") {
    const rows = items.slice(0, 60).map(b =>
      `<div class="q-item"><span>${esc(b.name)} <small>(${b.count})</small></span>
        <button type="button" class="btn-secondary" data-qa="brand" data-name="${esc(b.name)}">✏ Zmień nazwę / scal</button></div>`).join("");
    return `<div class="q-detail">${hint}${rows}${items.length > 60 ? `<div class="muted">… i jeszcze ${items.length - 60}</div>` : ""}</div>`;
  }
  const rows = items.slice(0, 40).map(p =>
    `<div class="q-item"><span>${esc(p.a)} <small>(${p.ca})</small> ⟷ ${esc(p.b)} <small>(${p.cb})</small></span>
      <button type="button" class="btn-secondary" data-qa="pair" data-a="${esc(p.a)}" data-b="${esc(p.b)}">🔗 Scal marki</button></div>`).join("");
  return `<div class="q-detail">${hint}${rows}</div>`;
}

function renderQuality() {
  qualityIssues = computeQualityIssues();
  byId("qualityList").innerHTML = qualityIssues.map(i => {
    const n = i.items.length;
    const open = qualityOpenId === i.id && n > 0;
    return `<div class="q-issue ${n ? "warn" : "ok"} ${open ? "open" : ""}">
      <button type="button" class="q-row" data-qid="${i.id}"><span class="q-title">${esc(i.title)}</span><span class="q-count">${n ? n : "✓"}</span></button>
      ${open ? renderQualityDetail(i) : ""}</div>`;
  }).join("");
}

function openQualityModal() {
  if (!IS_LOCAL_ADMIN) return;
  renderQuality();
  byId("qualityModalOverlay").classList.add("active");
}

function handleQualityClick(e) {
  const row = e.target.closest(".q-row");
  if (row) { qualityOpenId = qualityOpenId === row.dataset.qid ? null : row.dataset.qid; renderQuality(); return; }
  const btn = e.target.closest("[data-qa]");
  if (!btn) return;
  const act = btn.dataset.qa;
  const issue = qualityIssues.find(i => i.id === qualityOpenId);
  if (act === "edit") {
    const m = machineData.find(x => x.id === parseInt(btn.dataset.id, 10));
    if (m) openEditModal(m);
  } else if (act === "show") {
    byId("qualityModalOverlay").classList.remove("active");
    openMachineInContext(parseInt(btn.dataset.id, 10));
  } else if (act === "selectall" && issue) {
    issue.items.forEach(m => selectedIds.add(m.id));
    byId("qualityModalOverlay").classList.remove("active");
    if (!manageMode) toggleManageMode();
    if (currentViewState.view !== "machines" || currentViewState.brand) navigateToMachines(null);
    else renderMachines();
    updateManageDock();
    showToast(`Zaznaczono ${issue.items.length} maszyn – użyj dolnego paska, np. „Kategoria”`);
  } else if (act === "merge" && issue) {
    const g = issue.items[parseInt(btn.dataset.gi, 10)];
    if (g) openMergeModal(g);
  } else if (act === "brand") {
    openBrandManager(btn.dataset.name);
  } else if (act === "pair") {
    const a = btn.dataset.a, b = btn.dataset.b, c = brandCounts();
    openBrandManager((c.get(a) <= c.get(b)) ? a : b, (c.get(a) <= c.get(b)) ? b : a);
  }
}

// wywoływane po każdej zmianie danych (refreshAllAfterMutation)
function refreshAdminPanels() {
  if (!IS_LOCAL_ADMIN) return;
  if (byId("qualityModalOverlay").classList.contains("active")) renderQuality();
  if (byId("historyModalOverlay").classList.contains("active")) renderHistory();
  if (byId("brandModalOverlay").classList.contains("active")) { renderBrandList(); updateBrandPreview(); }
}

function initAdmin() {
  if (!IS_LOCAL_ADMIN) return;
  byId("dockSelectAllBtn").onclick = selectAllFromFilter;
  byId("dockUndoBtn").onclick = undoChange;
  byId("dockRedoBtn").onclick = redoChange;
  byId("dockHistoryBtn").onclick = openHistoryModal;
  byId("dockQualityBtn").onclick = openQualityModal;
  byId("dockBrandsBtn").onclick = () => openBrandManager();
  byId("dockSaveBtn").onclick = saveToFile;
  byId("bannerSaveBtn").onclick = saveToFile;
  byId("renameBrandBtn").onclick = () => openBrandManager(activeBrand);

  byId("historyModalClose").onclick = () => byId("historyModalOverlay").classList.remove("active");
  byId("historySaveBtn").onclick = saveToFile;
  byId("qualityModalClose").onclick = () => byId("qualityModalOverlay").classList.remove("active");
  byId("qualityList").addEventListener("click", handleQualityClick);

  byId("brandModalClose").onclick = () => byId("brandModalOverlay").classList.remove("active");
  byId("brandFromInput").addEventListener("input", updateBrandPreview);
  byId("brandToInput").addEventListener("input", updateBrandPreview);
  byId("brandListSearch").addEventListener("input", renderBrandList);
  byId("brandApplyBtn").onclick = applyBrandRename;
  byId("brandListBox").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pick]");
    if (!b) return;
    byId("brandFromInput").value = b.dataset.pick;
    updateBrandPreview();
    byId("brandToInput").focus();
  });

  ["historyModalOverlay", "qualityModalOverlay", "brandModalOverlay"].forEach(id => {
    byId(id).addEventListener("click", (e) => { if (e.target.id === id) byId(id).classList.remove("active"); });
  });

  // Ctrl+Z / Ctrl+Y w trybie zarządzania
  document.addEventListener("keydown", (e) => {
    if (!manageMode || !(e.ctrlKey || e.metaKey)) return;
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    const k = e.key.toLowerCase();
    if (k === "z" && !e.shiftKey) { e.preventDefault(); undoChange(); }
    else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); redoChange(); }
  });

  updateAdminUI();
}
