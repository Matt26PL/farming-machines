let manageMode = false;
const selectedIds = new Set();
let currentModalMachine = null;
let editCatsDraft = [];
let editGamesDraft = [];
let editDlcsDraft = [];
let mergeChosenImage = "";

function updateManageDock() {
  if (!IS_LOCAL_ADMIN) return;
  const count = selectedIds.size;
  document.getElementById("dockSelectedCount").textContent = `Zaznaczono: ${count}`;
  document.getElementById("dockCategoryBtn").disabled = count < 1;
  document.getElementById("dockMergeBtn").disabled = count < 2;
  document.getElementById("dockDeleteBtn").disabled = count < 1;
  if (typeof updateAdminUI === "function") updateAdminUI();
}

function toggleManageMode() {
  if (!IS_LOCAL_ADMIN) return;
  manageMode = !manageMode;
  document.body.classList.toggle("manage-mode", manageMode);
  document.getElementById("toggleManageBtn").classList.toggle("on", manageMode);
  document.getElementById("manageDock").classList.toggle("visible", manageMode);
  document.getElementById("findDupesBtn").classList.toggle("hidden", !manageMode);
  if (typeof updateAdminHeroButtons === "function") updateAdminHeroButtons();
  updateManageDock();
}

function toggleSelectMachine(id, cardEl) {
  if (!IS_LOCAL_ADMIN) return;
  const cb = cardEl.querySelector('input[type="checkbox"]');
  if (selectedIds.has(id)) {
    selectedIds.delete(id);
    cb.checked = false;
    cardEl.classList.remove("selected-for-merge");
  } else {
    selectedIds.add(id);
    cb.checked = true;
    cardEl.classList.add("selected-for-merge");
  }
  updateManageDock();
}

function showModalUI(m) {
  currentModalMachine = m;
  const imgBox = document.getElementById("modalImgBox");
  if (m.image) {
    imgBox.style.display = "flex";
    imgBox.innerHTML = `<img src="${esc(m.image)}" alt="${esc(m.brand + " " + m.model)}" />`;
  } else {
    imgBox.style.display = "none";
    imgBox.innerHTML = "";
  }

  document.getElementById("modalMeta").textContent = `${m.brand} • ${formatMachineCategoriesPL(m)}`;
  document.getElementById("modalTitle").textContent = `${m.brand} ${m.model}`;

  const modalItems = [
    `<div class="spec-item"><span>Cena</span><strong>${formatPrice(m.price)}</strong></div>`,
    `<div class="spec-item"><span>Moc</span><strong>${m.power > 0 ? m.power + " KM" : "—"}</strong></div>`,
    `<div class="spec-item"><span>Wymagana moc</span><strong>${m.neededPower > 0 ? m.neededPower + " KM" : "—"}</strong></div>`,
    `<div class="spec-item"><span>Konfiguracje silnika</span><strong>${m.engineConfigs > 0 ? m.engineConfigs : "—"}</strong></div>`,
    `<div class="spec-item"><span>Szerokość robocza</span><strong>${m.workingWidth > 0 ? m.workingWidth + " m" : "—"}</strong></div>`,
    `<div class="spec-item"><span>Pojemność</span><strong>${m.capacity > 0 ? m.capacity.toLocaleString("pl-PL") + " l" : "—"}</strong></div>`,
    `<div class="spec-item"><span>Prędkość maks.</span><strong>${m.maxSpeed > 0 ? m.maxSpeed + " km/h" : "—"}</strong></div>`,
    `<div class="spec-item"><span>Występuje w</span><strong>${(m.games || []).length} części(ach)</strong></div>`
  ];
  document.getElementById("modalSpecs").innerHTML = modalItems.join("");

  const modalGamesEl = document.getElementById("modalGames");
  modalGamesEl.innerHTML = "";

  sortGamesList(m.games).forEach(g => {
    const tag = document.createElement("span");
    tag.className = "game-tag";
    if (IS_LOCAL_ADMIN) {
      tag.innerHTML = `${esc(g)} <button type="button" class="tag-x" title="Usuń grę ${esc(g)}">&times;</button>`;
      tag.querySelector("button").onclick = () => {
        if ((m.games || []).length <= 1) {
          if (!confirm(`To jedyna przypisana część gry (${g}) dla tej maszyny. Usunąć mimo to?`)) return;
        }
        m.games = (m.games || []).filter(x => x !== g);
        persistLocalChanges(`Usunięto grę ${g}: ${m.brand} ${m.model}`);
        showModalUI(m);
        refreshAllAfterMutation();
      };
    } else {
      tag.textContent = g;
    }
    modalGamesEl.appendChild(tag);
  });

  sortGamesList(m.dlcTags).forEach(t => {
    const tag = document.createElement("span");
    tag.className = "dlc-tag";
    if (IS_LOCAL_ADMIN) {
      tag.innerHTML = `${esc(t)} <button type="button" class="tag-x" title="Usuń tag DLC">&times;</button>`;
      tag.querySelector("button").onclick = () => {
        m.dlcTags = (m.dlcTags || []).filter(x => x !== t);
        persistLocalChanges(`Usunięto tag DLC: ${m.brand} ${m.model}`);
        showModalUI(m);
        refreshAllAfterMutation();
      };
    } else {
      tag.textContent = t;
    }
    modalGamesEl.appendChild(tag);
  });

  document.getElementById("modalNotes").textContent = m.notes || "Brak dodatkowych notatek.";
  document.getElementById("modalOverlay").classList.add("active");
  if (typeof onModalShown === "function") onModalShown(m);
}

function hideModalUI() {
  document.getElementById("modalOverlay").classList.remove("active");
}

function populateCategorySelectEl(selectEl, currentCat) {
  selectEl.innerHTML = "";
  getAllCategoryEntries(currentCat).forEach(([key, label]) => {
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = label === key ? key : `${label} (${key})`;
    selectEl.appendChild(opt);
  });
  if (currentCat && !Array.isArray(currentCat)) selectEl.value = currentCat;
}

function populateMainGroupSelectEl(selectEl) {
  selectEl.innerHTML = "";
  mainCategoryGroups.forEach(g => {
    selectEl.innerHTML += `<option value="${g.id}">${g.label}</option>`;
  });
  selectEl.innerHTML += `<option value="other">Pozostałe</option>`;
}

function renderEditCatBoxes() {
  const cBox = document.getElementById("editCatsBox");
  cBox.innerHTML = "";
  if (editCatsDraft.length === 0) {
    cBox.innerHTML = `<span style="color:var(--text-muted); font-size:0.82rem;">Brak kategorii (zapisze się jako Różne)</span>`;
  } else {
    editCatsDraft.forEach(catKey => {
      const span = document.createElement("span");
      span.className = "game-tag";
      span.innerHTML = `${esc(translateCategory(catKey))} <button type="button" class="tag-x" title="Usuń kategorię">&times;</button>`;
      span.querySelector("button").onclick = () => {
        editCatsDraft = editCatsDraft.filter(x => x !== catKey);
        renderEditCatBoxes();
      };
      cBox.appendChild(span);
    });
  }
}

function renderEditTagBoxes() {
  const gBox = document.getElementById("editGamesBox");
  const dBox = document.getElementById("editDlcsBox");

  gBox.innerHTML = "";
  if (editGamesDraft.length === 0) {
    gBox.innerHTML = `<span style="color:var(--text-muted); font-size:0.82rem;">Brak przypisanych gier</span>`;
  } else {
    sortGamesList(editGamesDraft).forEach(g => {
      const span = document.createElement("span");
      span.className = "game-tag";
      span.innerHTML = `${esc(g)} <button type="button" class="tag-x" title="Usuń grę">&times;</button>`;
      span.querySelector("button").onclick = () => {
        editGamesDraft = editGamesDraft.filter(x => x !== g);
        renderEditTagBoxes();
      };
      gBox.appendChild(span);
    });
  }

  dBox.innerHTML = "";
  if (editDlcsDraft.length === 0) {
    dBox.innerHTML = `<span style="color:var(--text-muted); font-size:0.82rem;">Brak tagów DLC (podstawka)</span>`;
  } else {
    sortGamesList(editDlcsDraft).forEach(tag => {
      const span = document.createElement("span");
      span.className = "dlc-tag";
      span.innerHTML = `${esc(tag)} <button type="button" class="tag-x" title="Usuń tag DLC">&times;</button>`;
      span.querySelector("button").onclick = () => {
        editDlcsDraft = editDlcsDraft.filter(x => x !== tag);
        renderEditTagBoxes();
      };
      dBox.appendChild(span);
    });
  }
}

function openEditModal(m) {
  if (!IS_LOCAL_ADMIN) return;
  currentModalMachine = m;
  document.getElementById("editBrand").value = m.brand || "";
  document.getElementById("editModel").value = m.model || "";
  editCatsDraft = [...getMachineCategories(m)];
  populateCategorySelectEl(document.getElementById("editCategorySelect"), editCatsDraft);
  populateMainGroupSelectEl(document.getElementById("editNewCatGroup"));
  document.getElementById("editNewCatInput").value = "";
  document.getElementById("editPrice").value = m.price || 0;
  document.getElementById("editPower").value = m.power || 0;
  document.getElementById("editCapacity").value = m.capacity || 0;
  document.getElementById("editWidth").value = m.workingWidth || 0;
  document.getElementById("editSpeed").value = m.maxSpeed || 0;
  document.getElementById("editNotes").value = m.notes || "";

  editGamesDraft = [...(m.games || [])];
  editDlcsDraft = [...(m.dlcTags || [])];
  renderEditCatBoxes();
  renderEditTagBoxes();
  document.getElementById("editModalOverlay").classList.add("active");
}

function closeEditModal() {
  document.getElementById("editModalOverlay").classList.remove("active");
}

function openBulkCategoryModal() {
  if (!IS_LOCAL_ADMIN) return;
  const items = machineData.filter(m => selectedIds.has(m.id));
  if (items.length === 0) return;

  const previewNames = items.slice(0, 6).map(m => `${m.brand} ${m.model}`).join(", ");
  const extra = items.length > 6 ? ` i jeszcze ${items.length - 6}...` : "";
  document.getElementById("bulkCatSummary").textContent =
    `Wybrano maszyn: ${items.length} (${previewNames}${extra})`;

  const firstCat = getMachineCategories(items[0])[0] || "misc";
  populateCategorySelectEl(document.getElementById("bulkCatSelect"), firstCat);
  populateMainGroupSelectEl(document.getElementById("bulkNewCatGroup"));
  document.getElementById("bulkNewCatInput").value = "";
  document.getElementById("bulkCatModalOverlay").classList.add("active");
}

function closeBulkCategoryModal() {
  document.getElementById("bulkCatModalOverlay").classList.remove("active");
}

function deleteMachinesByIds(idsSet) {
  if (!IS_LOCAL_ADMIN) return false;
  if (!confirm(`Usunąć trwale z bazy wybrane maszyny (${idsSet.size})?`)) return false;
  machineData = machineData.filter(m => !idsSet.has(m.id));
  idsSet.forEach(id => selectedIds.delete(id));
  persistLocalChanges(`Usunięto maszyny (${idsSet.size})`);
  refreshAllAfterMutation();
  return true;
}

function openMergeModal(itemsToMerge) {
  if (!IS_LOCAL_ADMIN || itemsToMerge.length < 2) return;
  const brandInput = document.getElementById("mergeBrand");
  const modelInput = document.getElementById("mergeModel");
  const presetSel = document.getElementById("mergeModelPreset");
  const imgChoices = document.getElementById("mergeImgChoices");

  const sortedByNewest = [...itemsToMerge].sort((a, b) => {
    const gA = sortGamesList(a.games).slice(-1)[0] || "";
    const gB = sortGamesList(b.games).slice(-1)[0] || "";
    return gB.localeCompare(gA);
  });

  brandInput.value = sortedByNewest[0].brand;
  modelInput.value = sortedByNewest[0].model;

  presetSel.innerHTML = "";
  sortedByNewest.forEach(it => {
    const opt = document.createElement("option");
    opt.value = it.model;
    opt.textContent = `${it.brand} ${it.model} (${(it.games || []).join(", ")})`;
    presetSel.appendChild(opt);
  });
  presetSel.onchange = () => { modelInput.value = presetSel.value; };

  const imgs = [...new Set(itemsToMerge.map(i => i.image).filter(Boolean))];
  mergeChosenImage = imgs[0] || "";
  imgChoices.innerHTML = "";
  if (imgs.length === 0) {
    imgChoices.innerHTML = `<span style="color:var(--text-muted); font-size:0.85rem;">Brak zdjęć w zaznaczonych maszynach</span>`;
  } else {
    imgs.forEach((src, idx) => {
      const box = document.createElement("div");
      box.className = `merge-img-option ${idx === 0 ? "chosen" : ""}`;
      box.innerHTML = `<img src="${esc(src)}" alt="" />`;
      box.onclick = () => {
        mergeChosenImage = src;
        imgChoices.querySelectorAll(".merge-img-option").forEach(el => el.classList.remove("chosen"));
        box.classList.add("chosen");
      };
      imgChoices.appendChild(box);
    });
  }

  document.getElementById("mergeConfirmBtn").onclick = () => {
    const targetBrand = brandInput.value.trim() || sortedByNewest[0].brand;
    const targetModel = modelInput.value.trim() || sortedByNewest[0].model;

    const base = { ...sortedByNewest[0] };
    base.brand = targetBrand;
    base.model = targetModel;
    base.image = mergeChosenImage;

    const allCats = new Set();
    const allGames = new Set();
    const allDlcs = new Set();
    const allNotes = new Set();
    const allImages = {};
    const allFillTypes = new Set();
    const allAttachers = new Set();

    itemsToMerge.forEach(it => {
      Object.entries(it.images || {}).forEach(([g, src]) => { if (!allImages[g]) allImages[g] = src; });
      (it.fillTypes || []).forEach(f => allFillTypes.add(f));
      (it.attacherTypes || []).forEach(a => allAttachers.add(a));
      getMachineCategories(it).forEach(c => allCats.add(c));
      (it.games || []).forEach(g => allGames.add(g));
      (it.dlcTags || []).forEach(t => allDlcs.add(t));
      if (it.notes) allNotes.add(it.notes);
      for (const fld of ["price", "power", "neededPower", "workingWidth", "capacity", "engineConfigs", "maxSpeed", "mass"]) {
        if ((it[fld] || 0) > (base[fld] || 0)) base[fld] = it[fld];
      }
    });

    const catsArr = [...allCats];
    base.category = catsArr.length <= 1 ? (catsArr[0] || "misc") : catsArr;
    base.games = sortGamesList([...allGames]);
    base.dlcTags = sortGamesList([...allDlcs]);
    base.notes = [...allNotes].join(" | ");
    if (Object.keys(allImages).length > 0) base.images = allImages;
    if (allFillTypes.size > 0) base.fillTypes = [...allFillTypes];
    if (allAttachers.size > 0) base.attacherTypes = [...allAttachers];

    const removeSet = new Set(itemsToMerge.map(i => i.id));
    machineData = machineData.filter(m => !removeSet.has(m.id));
    machineData.push(base);

    removeSet.forEach(id => selectedIds.delete(id));
    persistLocalChanges(`Scalono ${itemsToMerge.length} maszyn → ${targetBrand} ${targetModel}`);
    closeMergeModal();
    refreshAllAfterMutation();
  };

  document.getElementById("mergeModalOverlay").classList.add("active");
}

function closeMergeModal() {
  document.getElementById("mergeModalOverlay").classList.remove("active");
}

function openDupesFinder() {
  if (!IS_LOCAL_ADMIN) return;
  const scope = getContextMachines();
  const byBrand = new Map();
  scope.forEach(m => {
    if (!byBrand.has(m.brand)) byBrand.set(m.brand, []);
    byBrand.get(m.brand).push(m);
  });

  const suggestions = [];
  byBrand.forEach((items, brand) => {
    if (items.length < 2) return;
    const groups = new Map();
    items.forEach(m => {
      const clean = m.model.toLowerCase().replace(/[^a-z0-9 ]/g, " ").trim();
      const firstToken = clean.split(/\s+/)[0] || "";
      if (firstToken.length < 2) return;
      const key = `${brand}|${firstToken}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(m);
    });

    groups.forEach((grpItems) => {
      if (grpItems.length < 2 || grpItems.length > 6) return;
      const gameSets = grpItems.map(x => sortGamesList(x.games).join(","));
      if (new Set(gameSets).size > 1) suggestions.push({ brand, items: grpItems });
    });
  });

  const dupesList = document.getElementById("dupesList");
  dupesList.innerHTML = "";
  if (suggestions.length === 0) {
    dupesList.innerHTML = `<p style="color:var(--text-muted);">Nie znaleziono oczywistych dubli w tym widoku.</p>`;
  } else {
    suggestions.slice(0, 40).forEach(s => {
      const box = document.createElement("div");
      box.className = "dupe-group";
      const itemsHtml = s.items.map(it =>
        `<div>• <strong>${esc(it.model)}</strong> <span style="color:var(--fs-green)">[${esc(sortGamesList(it.games).join(", "))}]</span></div>`
      ).join("");
      box.innerHTML = `
        <div class="dupe-group-head">
          <strong>${esc(s.brand)} (${s.items.length} modele)</strong>
          <button class="btn-primary">🔗 Scal tę grupę</button>
        </div>
        <div class="dupe-items">${itemsHtml}</div>
      `;
      box.querySelector("button").onclick = () => {
        document.getElementById("dupesModalOverlay").classList.remove("active");
        openMergeModal(s.items);
      };
      dupesList.appendChild(box);
    });
  }
  document.getElementById("dupesModalOverlay").classList.add("active");
}