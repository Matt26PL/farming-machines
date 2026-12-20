let currentViewState = { view: null, brand: null };
let modalOpenedFromHash = false;

// ---------- Zapamiętywanie pozycji przewijania ----------
// Przy powrocie (przycisk Wstecz przeglądarki lub „Wróć do marek”) wracamy w to samo miejsce listy,
// a nie na samą górę. Przejście "do przodu" (klik w markę, zakładkę) dalej zaczyna od góry.
try { history.scrollRestoration = "manual"; } catch (e) {}
const scrollMemory = {};   // klucz widoku -> { y, limit }
let uiNavTop = false;      // true = nawigacja wywołana kliknięciem w UI (zaczynamy od góry)

function markUiNav() {
  uiNavTop = true;
  setTimeout(() => { uiNavTop = false; }, 150);   // zabezpieczenie, gdy adres się nie zmieni
}
function viewKey(view, brand) { return view === "machines" ? "machines|" + (brand || "") : view; }

let scrollTick = false;
window.addEventListener("scroll", () => {
  if (scrollTick) return;
  scrollTick = true;
  requestAnimationFrame(() => {
    scrollTick = false;
    if (!currentViewState.view) return;
    if (document.getElementById("modalOverlay").classList.contains("active")) return;
    scrollMemory[viewKey(currentViewState.view, currentViewState.brand)] = {
      y: window.scrollY,
      limit: currentViewState.view === "machines" ? currentLimit : 0
    };
  });
}, { passive: true });

function applyScrollForView(view, brand, goTop) {
  const key = viewKey(view, brand);
  const saved = scrollMemory[key];
  if (goTop || !saved) {
    delete scrollMemory[key];
    window.scrollTo({ top: 0, behavior: "instant" });
    return;
  }
  // użytkownik mógł wcześniej kliknąć „Pokaż kolejne” – dociągnij tyle samo kart, żeby było gdzie przewinąć
  if (view === "machines" && saved.limit > currentLimit) {
    currentLimit = saved.limit;
    renderMachines();
  }
  window.scrollTo({ top: saved.y, behavior: "instant" });
}

function initGlobalGameFilters() {
  const brandGameFilter = document.getElementById("brandGameFilter");
  const missingInFilter = document.getElementById("missingInFilter");
  const sourceFilter = document.getElementById("sourceFilter");
  const prev = { bg: brandGameFilter.value, mi: missingInFilter.value, sf: sourceFilter.value };

  brandGameFilter.innerHTML = `<option value="all">Wszystkie części</option>`;
  missingInFilter.innerHTML = `<option value="none">Nie filtruj</option>`;
  sourceFilter.innerHTML = `
    <option value="all">Wszystkie źródła</option>
    <option value="base">Tylko podstawka</option>
    <option value="dlc">Wszystkie DLC / ZIP</option>
  `;

  getAllGames().forEach(g => {
    brandGameFilter.innerHTML += `<option value="${esc(g)}">${esc(g)}</option>`;
    missingInFilter.innerHTML += `<option value="${esc(g)}">Nie ma w ${esc(g)}</option>`;
  });

  const dlcSet = new Set();
  machineData.forEach(m => (m.dlcTags || []).forEach(t => dlcSet.add(t)));
  sortGamesList([...dlcSet]).forEach(tag => {
    sourceFilter.innerHTML += `<option value="${esc(tag)}">${esc(tag)}</option>`;
  });

  // przywróć poprzedni wybór, jeśli opcja nadal istnieje
  [[brandGameFilter, prev.bg], [missingInFilter, prev.mi], [sourceFilter, prev.sf]].forEach(([el, val]) => {
    if (val) { el.value = val; if (el.value !== val) el.selectedIndex = 0; }
  });
}

function updateNavTabs(view, brand) {
  document.getElementById("navBrands").classList.toggle("active", view === "brands");
  document.getElementById("navMachines").classList.toggle("active", view === "machines" && !brand);
  document.getElementById("navStats").classList.toggle("active", view === "stats");
}

function refreshAllAfterMutation() {
  initGlobalGameFilters();
  renderBrands();
  if (typeof renderRecent === "function") renderRecent();
  if (typeof renderCompareTray === "function") renderCompareTray();
  if (currentViewState.view === "machines") {
    renderGamePills();
    renderCategoryTiles();
    populateMachineFiltersForContext();
    computeRangeBounds("keep");
    renderRangeFilters();
    renderMachines();
  } else if (currentViewState.view === "stats") {
    renderStats();
  }
  updateManageDock();
  if (typeof refreshAdminPanels === "function") refreshAdminPanels();
}

function navigateToBrands(restoreScroll) {
  if (restoreScroll !== true) markUiNav();
  window.location.hash = "";
}
function navigateToStats() { markUiNav(); window.location.hash = "view=stats"; }

function navigateToMachines(brandName, initialGame = "all", initialMainCat = "all", initialSource = "all") {
  markUiNav();
  const params = new URLSearchParams();
  params.set("view", "machines");
  if (brandName) params.set("brand", brandName);
  if (initialGame && initialGame !== "all") params.set("game", initialGame);
  if (initialMainCat && initialMainCat !== "all") params.set("catgroup", initialMainCat);
  if (initialSource && initialSource !== "all") params.set("source", initialSource);
  window.location.hash = params.toString();
}

function navigateToMachineModal(machineId) {
  const raw = window.location.hash.replace(/^#/, "");
  const params = new URLSearchParams(raw);
  if (!params.has("view")) {
    params.set("view", "machines");
    if (activeBrand) params.set("brand", activeBrand);
  }
  params.set("machine", String(machineId));
  modalOpenedFromHash = true;
  window.location.hash = params.toString();
}

function closeModalFromUI() {
  if (modalOpenedFromHash && window.location.hash.includes("machine=")) {
    modalOpenedFromHash = false;
    history.back();
  } else {
    const raw = window.location.hash.replace(/^#/, "");
    const params = new URLSearchParams(raw);
    params.delete("machine");
    const nextHash = params.toString();
    window.location.hash = nextHash ? "#" + nextHash : "";
  }
}

function syncFromHash() {
  const raw = window.location.hash.replace(/^#/, "");
  const params = new URLSearchParams(raw);
  const view = params.get("view") || (params.has("brand") ? "machines" : "brands");
  const brand = params.get("brand") || null;
  const game = params.get("game") || "all";
  const catgroup = params.get("catgroup") || "all";
  const source = params.get("source") || "all";
  const machineId = params.get("machine") ? parseInt(params.get("machine"), 10) : null;
  const extra = {
    q: params.get("q") || "", cat: params.get("cat"), sort: params.get("sort"),
    miss: params.get("miss"), v: params.get("v"), b: params.get("b")
  };
  ["price", "power", "width"].forEach(k => {
    extra[k + "Min"] = params.get(k + "Min");
    extra[k + "Max"] = params.get(k + "Max");
  });
  if (params.has("cmp") && typeof loadCompareFromHash === "function") loadCompareFromHash(params.get("cmp"));
  // jeśli w adresie nie ma już ?machine=, znacznik "otwarte z hasha" jest nieaktualny (np. po użyciu przycisku Wstecz)
  if (!machineId) modalOpenedFromHash = false;

  updateNavTabs(view, brand);
  const goTop = uiNavTop;
  uiNavTop = false;

  const brandsView = document.getElementById("brandsView");
  const machinesView = document.getElementById("machinesView");
  const statsView = document.getElementById("statsView");

  if (view === "brands") {
    hideModalUI();
    machinesView.classList.add("hidden");
    statsView.classList.add("hidden");
    brandsView.classList.remove("hidden");
    if (currentViewState.view !== "brands") {
      currentViewState = { view: "brands", brand: null };
      applyScrollForView("brands", null, goTop);
    }
    return;
  }

  if (view === "stats") {
    brandsView.classList.add("hidden");
    machinesView.classList.add("hidden");
    statsView.classList.remove("hidden");
    if (currentViewState.view !== "stats") {
      renderStats();
      currentViewState = { view: "stats", brand: null };
      applyScrollForView("stats", null, goTop);
    }
    if (machineId) {
      const found = machineData.find(x => x.id === machineId);
      if (found) showModalUI(found);
      else hideModalUI();
    } else {
      hideModalUI();
    }
    return;
  }

  brandsView.classList.add("hidden");
  statsView.classList.add("hidden");
  machinesView.classList.remove("hidden");

  if (currentViewState.view !== "machines" || currentViewState.brand !== brand) {
    openBrandViewUI(brand, game, catgroup, source, extra);
    currentViewState = { view: "machines", brand };
    applyScrollForView("machines", brand, goTop);
  }

  if (machineId) {
    const found = machineData.find(x => x.id === machineId);
    if (found) showModalUI(found);
    else hideModalUI();
  } else {
    hideModalUI();
  }
}

window.addEventListener("hashchange", syncFromHash);

document.getElementById("navBrands").onclick = () => navigateToBrands();
document.getElementById("navMachines").onclick = () => navigateToMachines(null, "all");
document.getElementById("navStats").onclick = () => navigateToStats();
document.getElementById("toggleManageBtn").onclick = toggleManageMode;
document.getElementById("backToBrandsBtn").onclick = () => navigateToBrands(true);   // wracamy w to samo miejsce listy

document.getElementById("brandSearchInput").addEventListener("input", renderBrands);
document.getElementById("brandGameFilter").addEventListener("change", renderBrands);

["searchInput", "brandFilter", "categoryFilter", "missingInFilter", "sourceFilter", "sortSelect"].forEach(id => {
  const el = document.getElementById(id);
  const onChange = () => {
    if (id === "sortSelect") customSort = null;   // wybór z listy wyłącza sortowanie po nagłówku tabeli
    currentLimit = PAGE_SIZE;
    renderMachines();
  };
  el.addEventListener("input", onChange);
  el.addEventListener("change", onChange);
});

document.getElementById("resetBtn").onclick = () => {
  document.getElementById("searchInput").value = "";
  activeGamePill = "all";
  activeMainCat = "all";
  currentLimit = PAGE_SIZE;
  if (!activeBrand) document.getElementById("brandFilter").value = "all";
  document.getElementById("categoryFilter").value = "all";
  document.getElementById("missingInFilter").value = "none";
  document.getElementById("sourceFilter").value = "all";
  document.getElementById("sortSelect").value = "name-asc";
  customSort = null;
  renderGamePills();
  renderCategoryTiles();
  populateMachineFiltersForContext();
  resetRanges();
  renderMachines();
};

document.getElementById("loadMoreBtn").onclick = () => {
  currentLimit += PAGE_SIZE;
  renderMachines();
};

document.getElementById("dockClearSelBtn").onclick = () => {
  selectedIds.clear();
  syncSelectionUI();
  updateManageDock();
};
document.getElementById("dockCategoryBtn").onclick = openBulkCategoryModal;
document.getElementById("dockMergeBtn").onclick = () => openMergeModal(machineData.filter(m => selectedIds.has(m.id)));
document.getElementById("dockDeleteBtn").onclick = () => deleteMachinesByIds(new Set(selectedIds));
document.getElementById("dockFindDupesBtn").onclick = openDupesFinder;
document.getElementById("findDupesBtn").onclick = openDupesFinder;
document.getElementById("dockDownloadBtn").onclick = downloadUpdatedMachinesJs;
document.getElementById("bannerDownloadBtn").onclick = downloadUpdatedMachinesJs;
document.getElementById("bannerRevertBtn").onclick = revertLocalChanges;

document.getElementById("modalClose").onclick = closeModalFromUI;
document.getElementById("modalOverlay").onclick = (e) => {
  if (e.target.id === "modalOverlay") closeModalFromUI();
};
document.getElementById("modalEditBtn").onclick = () => {
  if (currentModalMachine) openEditModal(currentModalMachine);
};
document.getElementById("modalDeleteBtn").onclick = () => {
  if (currentModalMachine && deleteMachinesByIds(new Set([currentModalMachine.id]))) {
    closeModalFromUI();
  }
};

document.getElementById("editAddCatBtn").onclick = () => {
  const cat = document.getElementById("editCategorySelect").value;
  if (cat && !editCatsDraft.includes(cat)) {
    editCatsDraft.push(cat);
    renderEditCatBoxes();
  }
};

document.getElementById("editNewCatBtn").onclick = () => {
  const name = document.getElementById("editNewCatInput").value;
  const grp = document.getElementById("editNewCatGroup").value;
  const newKey = createOrUpdateCustomCategory(name, grp);
  if (newKey) {
    if (!editCatsDraft.includes(newKey)) editCatsDraft.push(newKey);
    populateCategorySelectEl(document.getElementById("editCategorySelect"), newKey);
    renderEditCatBoxes();
    document.getElementById("editNewCatInput").value = "";
  }
};

document.getElementById("bulkNewCatBtn").onclick = () => {
  const name = document.getElementById("bulkNewCatInput").value;
  const grp = document.getElementById("bulkNewCatGroup").value;
  const newKey = createOrUpdateCustomCategory(name, grp);
  if (newKey) {
    populateCategorySelectEl(document.getElementById("bulkCatSelect"), newKey);
    document.getElementById("bulkNewCatInput").value = "";
  }
};

function applyBulkCategory(appendMode) {
  if (!IS_LOCAL_ADMIN) return;
  const targetCat = document.getElementById("bulkCatSelect").value;
  if (!targetCat) return;
  const affected = selectedIds.size;
  machineData.forEach(m => {
    if (!selectedIds.has(m.id)) return;
    if (appendMode) {
      const cats = getMachineCategories(m);
      if (!cats.includes(targetCat)) cats.push(targetCat);
      m.category = cats.length === 1 ? cats[0] : cats;
    } else {
      m.category = targetCat;
    }
  });
  selectedIds.clear();
  persistLocalChanges(`${appendMode ? "Dodano kategorię" : "Zmieniono kategorię"} „${translateCategory(targetCat)}” (${affected} maszyn)`);
  closeBulkCategoryModal();
  refreshAllAfterMutation();
}

document.getElementById("bulkCatReplaceBtn").onclick = () => applyBulkCategory(false);
document.getElementById("bulkCatAppendBtn").onclick = () => applyBulkCategory(true);

document.getElementById("editAddGameBtn").onclick = () => {
  const g = document.getElementById("editAddGameSel").value;
  if (g && !editGamesDraft.includes(g)) {
    editGamesDraft.push(g);
    renderEditTagBoxes();
  }
};

document.getElementById("editAddDlcBtn").onclick = () => {
  const fs = document.getElementById("editDlcFsPrefix").value;
  const name = document.getElementById("editAddDlcInput").value.trim();
  if (!name) return;
  const fullTag = name.includes(":") ? name : `${fs}: ${name}`;
  if (!editDlcsDraft.includes(fullTag)) editDlcsDraft.push(fullTag);
  if (!editGamesDraft.includes(fs)) editGamesDraft.push(fs);
  document.getElementById("editAddDlcInput").value = "";
  renderEditTagBoxes();
};

document.getElementById("editSaveBtn").onclick = () => {
  if (!IS_LOCAL_ADMIN || !currentModalMachine) return;
  currentModalMachine.brand = document.getElementById("editBrand").value.trim() || "Inne";
  currentModalMachine.model = document.getElementById("editModel").value.trim() || "Bez nazwy";

  const cleanCats = [...new Set(editCatsDraft)].filter(Boolean);
  currentModalMachine.category = cleanCats.length === 0 ? "misc" : (cleanCats.length === 1 ? cleanCats[0] : cleanCats);

  currentModalMachine.price = parseInt(document.getElementById("editPrice").value, 10) || 0;
  currentModalMachine.power = parseInt(document.getElementById("editPower").value, 10) || 0;
  currentModalMachine.capacity = parseInt(document.getElementById("editCapacity").value, 10) || 0;
  currentModalMachine.workingWidth = parseFloat(document.getElementById("editWidth").value) || 0;
  currentModalMachine.maxSpeed = parseInt(document.getElementById("editSpeed").value, 10) || 0;
  currentModalMachine.notes = document.getElementById("editNotes").value.trim();
  currentModalMachine.games = sortGamesList([...new Set(editGamesDraft)]);
  currentModalMachine.dlcTags = sortGamesList([...new Set(editDlcsDraft)]);

  persistLocalChanges(`Edycja: ${currentModalMachine.brand} ${currentModalMachine.model}`);
  closeEditModal();
  // okno szczegółów otwieramy tylko jeśli edycja zaczęła się z niego (nie z panelu jakości danych)
  if (document.getElementById("modalOverlay").classList.contains("active")) showModalUI(currentModalMachine);
  refreshAllAfterMutation();
};

document.getElementById("editModalClose").onclick = closeEditModal;
document.getElementById("editCancelBtn").onclick = closeEditModal;
document.getElementById("bulkCatModalClose").onclick = closeBulkCategoryModal;
document.getElementById("bulkCatCancelBtn").onclick = closeBulkCategoryModal;
document.getElementById("mergeModalClose").onclick = closeMergeModal;
document.getElementById("mergeCancelBtn").onclick = closeMergeModal;
document.getElementById("dupesModalClose").onclick = () => {
  document.getElementById("dupesModalOverlay").classList.remove("active");
};

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (document.getElementById("bulkCatModalOverlay").classList.contains("active")) closeBulkCategoryModal();
    else if (document.getElementById("editModalOverlay").classList.contains("active")) closeEditModal();
    else if (document.getElementById("mergeModalOverlay").classList.contains("active")) closeMergeModal();
    else if (document.getElementById("dupesModalOverlay").classList.contains("active")) {
      document.getElementById("dupesModalOverlay").classList.remove("active");
    } else if (document.getElementById("modalOverlay").classList.contains("active")) {
      closeModalFromUI();
    }
  }
});

// Brakujące zdjęcia / logotypy: zamiast uszkodzonej ikony pokaż placeholder
document.addEventListener("error", (e) => {
  const img = e.target;
  if (!img || img.tagName !== "IMG") return;
  if (img.closest(".card-img")) {
    const ph = document.createElement("div");
    ph.className = "card-placeholder";
    ph.textContent = "Brak zdjęcia sklepowego";
    img.replaceWith(ph);
  } else if (img.closest(".brand-logo-wrap")) {
    const mono = document.createElement("div");
    mono.className = "brand-monogram";
    mono.textContent = img.alt || "";
    img.replaceWith(mono);
  } else if (img.closest(".modal-img-box")) {
    img.closest(".modal-img-box").style.display = "none";
  } else if (img.classList.contains("brand-hero-logo")) {
    img.remove();
  } else if (img.closest(".gs-thumb, .col-img, .recent-chip, .cmp-img")) {
    img.remove();
  }
}, true);

initGlobalGameFilters();
renderBrands();
if (typeof initFeatures === "function") initFeatures();
if (typeof initAdmin === "function") initAdmin();
syncFromHash();