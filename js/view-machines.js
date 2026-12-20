const PAGE_SIZE = 60;
let currentLimit = PAGE_SIZE;
let activeBrand = null;
let activeGamePill = "all";
let activeMainCat = "all";

function getContextMachines() {
  return activeBrand
    ? machineData.filter(m => m.brand === activeBrand)
    : machineData;
}

function openBrandViewUI(brandName, initialGame = "all", initialMainCat = "all", initialSource = "all") {
  activeBrand = brandName;
  activeGamePill = initialGame || "all";
  activeMainCat = initialMainCat || "all";
  currentLimit = PAGE_SIZE;

  document.getElementById("searchInput").value = "";
  document.getElementById("missingInFilter").value = "none";
  document.getElementById("sourceFilter").value = "all";
  document.getElementById("sortSelect").value = "name-asc";
  document.getElementById("categoryFilter").value = "all";

  const brandFilterGroup = document.getElementById("brandFilterGroup");
  const brandFilter = document.getElementById("brandFilter");
  const brandHero = document.getElementById("brandHero");

  if (activeBrand) {
    brandFilterGroup.classList.add("hidden");
    brandFilter.value = "all";
    const logoPath = logosMap[activeBrand];
    const logoTag = logoPath ? `<img class="brand-hero-logo" src="${esc(logoPath)}" alt="${esc(activeBrand)}" />` : "";
    brandHero.innerHTML = `
      ${logoTag}
      <div>
        <h2>${esc(activeBrand)}</h2>
        <span>Maszyny tej marki według części gry i kategorii</span>
      </div>
    `;
  } else {
    brandFilterGroup.classList.remove("hidden");
    brandHero.innerHTML = `
      <div>
        <h2>Wszystkie maszyny</h2>
        <span>Pełny katalog ze wszystkich marek i części gry</span>
      </div>
    `;
  }

  renderGamePills();
  renderCategoryTiles();
  populateMachineFiltersForContext();
  if (initialSource && initialSource !== "all") {
    const srcSel = document.getElementById("sourceFilter");
    srcSel.value = initialSource;
    if (srcSel.value !== initialSource) srcSel.value = "all";
  }
  renderMachines();
}

function renderGamePills() {
  const relevant = getContextMachines();
  const gamesSet = new Set();
  relevant.forEach(m => (m.games || []).forEach(g => gamesSet.add(g)));
  const games = sortGamesList([...gamesSet]);

  if (activeGamePill !== "all" && !games.includes(activeGamePill)) {
    activeGamePill = "all";
  }

  const container = document.getElementById("gamePills");
  container.innerHTML = "";

  const allBtn = document.createElement("button");
  allBtn.className = `game-pill ${activeGamePill === "all" ? "active" : ""}`;
  allBtn.textContent = `Wszystkie (${relevant.length})`;
  allBtn.onclick = () => {
    activeGamePill = "all";
    currentLimit = PAGE_SIZE;
    renderGamePills();
    renderCategoryTiles();
    populateMachineFiltersForContext();
    renderMachines();
  };
  container.appendChild(allBtn);

  games.forEach(g => {
    const countInGame = relevant.filter(m => (m.games || []).includes(g)).length;
    const btn = document.createElement("button");
    btn.className = `game-pill ${activeGamePill === g ? "active" : ""}`;
    btn.textContent = `${g} (${countInGame})`;
    btn.onclick = () => {
      activeGamePill = g;
      currentLimit = PAGE_SIZE;
      renderGamePills();
      renderCategoryTiles();
      populateMachineFiltersForContext();
      renderMachines();
    };
    container.appendChild(btn);
  });
}

function renderCategoryTiles() {
  const relevant = getContextMachines().filter(m =>
    activeGamePill === "all" || (m.games && m.games.includes(activeGamePill))
  );

  const counts = { all: relevant.length };
  mainCategoryGroups.forEach(g => { counts[g.id] = 0; });
  counts.other = 0;

  relevant.forEach(m => {
    getMachineMainGroups(m).forEach(gid => {
      counts[gid] = (counts[gid] || 0) + 1;
    });
  });

  if (activeMainCat !== "all" && !counts[activeMainCat]) {
    activeMainCat = "all";
  }

  const allTiles = [
    { id: "all", label: "Wszystkie" },
    ...mainCategoryGroups.map(g => ({ id: g.id, label: g.label })),
    { id: "other", label: "Pozostałe" }
  ];

  const container = document.getElementById("categoryTiles");
  const categoryFilter = document.getElementById("categoryFilter");
  container.innerHTML = "";

  allTiles.forEach(t => {
    if (t.id !== "all" && !counts[t.id]) return;
    const btn = document.createElement("button");
    btn.className = `cat-tile ${activeMainCat === t.id ? "active" : ""}`;
    btn.innerHTML = `${esc(t.label)} <span class="cat-tile-count">${counts[t.id]}</span>`;
    btn.onclick = () => {
      activeMainCat = t.id;
      currentLimit = PAGE_SIZE;
      categoryFilter.value = "all";
      renderCategoryTiles();
      populateMachineFiltersForContext();
      renderMachines();
    };
    container.appendChild(btn);
  });
}

function populateMachineFiltersForContext() {
  const relevant = getContextMachines();
  const brandFilter = document.getElementById("brandFilter");
  const categoryFilter = document.getElementById("categoryFilter");

  const prevBrand = brandFilter.value;
  brandFilter.innerHTML = `<option value="all">Wszystkie marki</option>`;
  if (!activeBrand) {
    const brandsSet = new Set(relevant.map(m => m.brand).filter(Boolean));
    [...brandsSet].sort((a, b) => a.localeCompare(b, "pl")).forEach(b => {
      brandFilter.innerHTML += `<option value="${esc(b)}">${esc(b)}</option>`;
    });
    if ([...brandsSet].includes(prevBrand)) brandFilter.value = prevBrand;
  }

  const prevCat = categoryFilter.value;
  categoryFilter.innerHTML = `<option value="all">Wszystkie podkategorie</option>`;
  const catMap = new Map();
  relevant.forEach(m => {
    getMachineCategories(m).forEach(cat => {
      if (activeMainCat !== "all" && getMainCategoryGroup(cat) !== activeMainCat) return;
      catMap.set(cat, translateCategory(cat));
    });
  });
  [...catMap.entries()]
    .sort((a, b) => a[1].localeCompare(b[1], "pl"))
    .forEach(([rawCat, label]) => {
      categoryFilter.innerHTML += `<option value="${esc(rawCat)}">${esc(label)}</option>`;
    });
  if (catMap.has(prevCat)) categoryFilter.value = prevCat;
}

function buildCardSpecsHtml(m) {
  const items = [];
  items.push(`<div class="spec-item"><span>Cena</span><strong>${formatPrice(m.price)}</strong></div>`);
  if (m.power > 0) {
    items.push(`<div class="spec-item"><span>Moc</span><strong>${m.power} KM</strong></div>`);
  } else if (m.neededPower > 0) {
    items.push(`<div class="spec-item"><span>Wym. moc</span><strong>${m.neededPower} KM</strong></div>`);
  }
  if (m.workingWidth > 0) {
    items.push(`<div class="spec-item"><span>Szer. robocza</span><strong>${m.workingWidth} m</strong></div>`);
  }
  if (m.capacity > 0) {
    items.push(`<div class="spec-item"><span>Pojemność</span><strong>${m.capacity.toLocaleString("pl-PL")} l</strong></div>`);
  }
  if (m.engineConfigs > 0) {
    items.push(`<div class="spec-item"><span>Silniki</span><strong>${m.engineConfigs}</strong></div>`);
  }
  return items.join("");
}

function buildTagsHtml(m) {
  const gamesHtml = sortGamesList(m.games)
    .map(g => `<span class="game-tag">${esc(g)}</span>`)
    .join("");
  const dlcHtml = (m.dlcTags || [])
    .map(t => `<span class="dlc-tag">${esc(t)}</span>`)
    .join("");
  return gamesHtml + dlcHtml;
}

function renderMachines() {
  const search = document.getElementById("searchInput").value.toLowerCase().trim();
  const selectedBrand = activeBrand || document.getElementById("brandFilter").value;
  const selectedCategory = document.getElementById("categoryFilter").value;
  const missingIn = document.getElementById("missingInFilter").value;
  const srcVal = document.getElementById("sourceFilter").value;
  const sortBy = document.getElementById("sortSelect").value;

  const grid = document.getElementById("machinesGrid");
  const resultsCount = document.getElementById("resultsCount");
  const loadMoreWrap = document.getElementById("loadMoreWrap");
  const loadMoreBtn = document.getElementById("loadMoreBtn");

  let filtered = machineData.filter(m => {
    const cats = getMachineCategories(m);
    const catLabel = formatMachineCategoriesPL(m);
    const fullName = `${m.brand} ${m.model} ${(m.dlcTags || []).join(" ")}`.toLowerCase();
    const matchesSearch = fullName.includes(search) || catLabel.toLowerCase().includes(search);
    const matchesGame = activeGamePill === "all" || (m.games && m.games.includes(activeGamePill));
    const matchesBrand = selectedBrand === "all" || m.brand === selectedBrand;
    const matchesMainCat = activeMainCat === "all" || getMachineMainGroups(m).has(activeMainCat);
    const matchesCategory = selectedCategory === "all" || cats.includes(selectedCategory);
    const matchesMissing = missingIn === "none" || !(m.games || []).includes(missingIn);

    const hasDlc = Array.isArray(m.dlcTags) && m.dlcTags.length > 0;
    const matchesSource =
      srcVal === "all" ||
      (srcVal === "base" && !hasDlc) ||
      (srcVal === "dlc" && hasDlc) ||
      (m.dlcTags && m.dlcTags.includes(srcVal));

    return matchesSearch && matchesGame && matchesBrand && matchesMainCat && matchesCategory && matchesMissing && matchesSource;
  });

  filtered.sort((a, b) => {
    const nameA = `${a.brand} ${a.model}`;
    const nameB = `${b.brand} ${b.model}`;
    switch (sortBy) {
      case "name-asc": return nameA.localeCompare(nameB, "pl");
      case "name-desc": return nameB.localeCompare(nameA, "pl");
      case "power-desc": return (b.power || 0) - (a.power || 0);
      case "power-asc": return (a.power || 0) - (b.power || 0);
      case "price-desc": return (b.price || 0) - (a.price || 0);
      case "price-asc": return (a.price || 0) - (b.price || 0);
      case "capacity-desc": return (b.capacity || 0) - (a.capacity || 0);
      case "width-desc": return (b.workingWidth || 0) - (a.workingWidth || 0);
      case "source-base-first": {
        const dA = (a.dlcTags && a.dlcTags.length > 0) ? 1 : 0;
        const dB = (b.dlcTags && b.dlcTags.length > 0) ? 1 : 0;
        return dA !== dB ? dA - dB : nameA.localeCompare(nameB, "pl");
      }
      case "source-dlc-first": {
        const dA = (a.dlcTags && a.dlcTags.length > 0) ? 0 : 1;
        const dB = (b.dlcTags && b.dlcTags.length > 0) ? 0 : 1;
        return dA !== dB ? dA - dB : nameA.localeCompare(nameB, "pl");
      }
      case "dlc-name": {
        const tA = (a.dlcTags && a.dlcTags[0]) || "zzz";
        const tB = (b.dlcTags && b.dlcTags[0]) || "zzz";
        return tA !== tB ? tA.localeCompare(tB, "pl") : nameA.localeCompare(nameB, "pl");
      }
      default: return 0;
    }
  });

  resultsCount.textContent = `Znaleziono: ${filtered.length} maszyn`;
  grid.innerHTML = "";

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="empty-state">Brak maszyn spełniających wybrane kryteria.</div>`;
    loadMoreWrap.classList.add("hidden");
    return;
  }

  const visibleSlice = filtered.slice(0, currentLimit);
  visibleSlice.forEach(m => {
    const isChecked = selectedIds.has(m.id);
    const card = document.createElement("article");
    card.className = `machine-card ${isChecked ? "selected-for-merge" : ""}`;
    card.onclick = () => {
      if (manageMode) {
        toggleSelectMachine(m.id, card);
      } else {
        navigateToMachineModal(m.id);
      }
    };

    const imgContent = m.image
      ? `<img src="${esc(m.image)}" alt="${esc(m.brand + " " + m.model)}" loading="lazy" />`
      : `<div class="card-placeholder">Brak zdjęcia sklepowego</div>`;

    card.innerHTML = `
      <label class="select-checkbox-wrap" onclick="event.stopPropagation()">
        <input type="checkbox" ${isChecked ? "checked" : ""} />
        Zaznacz
      </label>
      <div class="card-img">
        <span class="brand-badge">${esc(m.brand)}</span>
        ${imgContent}
      </div>
      <div class="card-body">
        <div class="card-category">${esc(formatMachineCategoriesPL(m))}</div>
        <h3 class="card-title">${esc(m.brand)} ${esc(m.model)}</h3>
        <div class="specs-row">${buildCardSpecsHtml(m)}</div>
        <div class="games-tags">${buildTagsHtml(m)}</div>
      </div>
    `;

    const cb = card.querySelector('input[type="checkbox"]');
    cb.addEventListener("change", () => {
      if (cb.checked) selectedIds.add(m.id);
      else selectedIds.delete(m.id);
      card.classList.toggle("selected-for-merge", cb.checked);
      updateManageDock();
    });

    grid.appendChild(card);
  });

  const remaining = filtered.length - visibleSlice.length;
  if (remaining > 0) {
    loadMoreWrap.classList.remove("hidden");
    loadMoreBtn.textContent = `Pokaż kolejne ${Math.min(PAGE_SIZE, remaining)} (pozostało ${remaining})`;
  } else {
    loadMoreWrap.classList.add("hidden");
  }
}