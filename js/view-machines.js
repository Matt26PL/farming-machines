const PAGE_SIZE = 60;
let currentLimit = PAGE_SIZE;
let activeBrand = null;
let activeGamePill = "all";
let activeMainCat = "all";
let viewMode = "cards";      // "cards" | "table"
let customSort = null;       // { key, dir } – sortowanie klikaniem w nagłówki tabeli
let lastFiltered = [];       // aktualnie przefiltrowana i posortowana lista (cała, nie tylko widoczna strona)
let lastClickedId = null;    // do zaznaczania zakresu shiftem

// ---------- Suwaki zakresów ----------
const RANGE_DEFS = {
  price: { label: "Cena", field: "price", step: 500, fmt: v => v.toLocaleString("pl-PL") + " €" },
  power: { label: "Moc", field: "power", step: 5, fmt: v => v + " KM" },
  width: { label: "Szerokość robocza", field: "workingWidth", step: 0.5, fmt: v => v + " m" }
};
const ranges = {
  price: { max: 0, lo: 0, hi: 0 },
  power: { max: 0, lo: 0, hi: 0 },
  width: { max: 0, lo: 0, hi: 0 }
};
let rangeTimer = null;

function getContextMachines() {
  return activeBrand
    ? machineData.filter(m => m.brand === activeBrand)
    : machineData;
}

function isRangeActive(k) {
  const r = ranges[k];
  return r.max > 0 && (r.lo > 0 || r.hi < r.max);
}

// mode: "reset" (nowy widok) albo "keep" (po edycji danych); preset: wartości z adresu URL
function computeRangeBounds(mode, preset) {
  const ctx = getContextMachines();
  Object.entries(RANGE_DEFS).forEach(([k, d]) => {
    const r = ranges[k];
    let mx = 0;
    ctx.forEach(m => { const v = m[d.field] || 0; if (v > mx) mx = v; });
    mx = Math.ceil(mx / d.step) * d.step;
    const wasFullHi = r.hi === r.max;
    r.max = mx;
    if (mode === "reset") { r.lo = 0; r.hi = mx; }
    else { r.lo = Math.min(r.lo, mx); r.hi = wasFullHi ? mx : Math.min(r.hi, mx); }
    if (preset) {
      const lo = parseFloat(preset[k + "Min"]), hi = parseFloat(preset[k + "Max"]);
      if (!isNaN(lo)) r.lo = Math.max(0, Math.min(lo, mx));
      if (!isNaN(hi)) r.hi = Math.max(0, Math.min(hi, mx));
    }
    if (r.lo > r.hi) r.lo = r.hi;
  });
}

function updateRangeLabel(boxEl) {
  const k = boxEl.dataset.r, r = ranges[k], d = RANGE_DEFS[k];
  boxEl.querySelector(".range-val").textContent = isRangeActive(k) ? `${d.fmt(r.lo)} – ${d.fmt(r.hi)}` : "dowolna";
  boxEl.classList.toggle("active", isRangeActive(k));
  const dr = boxEl.querySelector(".dual-range");
  dr.style.setProperty("--lo", (r.max ? r.lo / r.max * 100 : 0) + "%");
  dr.style.setProperty("--hi", (r.max ? r.hi / r.max * 100 : 100) + "%");
}

function renderRangeFilters() {
  const box = document.getElementById("rangeFilters");
  const parts = Object.entries(RANGE_DEFS).filter(([k]) => ranges[k].max > 0).map(([k, d]) => {
    const r = ranges[k];
    return `<div class="range-box" data-r="${k}">
      <div class="range-head"><span>${d.label}</span><strong class="range-val"></strong></div>
      <div class="dual-range">
        <input type="range" class="r-lo" min="0" max="${r.max}" step="${d.step}" value="${r.lo}" aria-label="${d.label} – od" />
        <input type="range" class="r-hi" min="0" max="${r.max}" step="${d.step}" value="${r.hi}" aria-label="${d.label} – do" />
      </div>
    </div>`;
  });
  box.innerHTML = parts.join("");
  box.classList.toggle("hidden", parts.length === 0);
  box.querySelectorAll(".range-box").forEach(updateRangeLabel);
}

document.getElementById("rangeFilters").addEventListener("input", (e) => {
  const t = e.target;
  const boxEl = t.closest(".range-box");
  if (!boxEl) return;
  const r = ranges[boxEl.dataset.r];
  let lo = parseFloat(boxEl.querySelector(".r-lo").value);
  let hi = parseFloat(boxEl.querySelector(".r-hi").value);
  if (lo > hi) {
    if (t.classList.contains("r-lo")) { lo = hi; t.value = lo; } else { hi = lo; t.value = hi; }
  }
  r.lo = lo; r.hi = hi;
  updateRangeLabel(boxEl);
  clearTimeout(rangeTimer);
  rangeTimer = setTimeout(() => { currentLimit = PAGE_SIZE; renderMachines(); }, 70);
});

function resetRanges() {
  computeRangeBounds("reset");
  renderRangeFilters();
}

// ---------- Otwarcie widoku maszyn ----------
function openBrandViewUI(brandName, initialGame = "all", initialMainCat = "all", initialSource = "all", extra = {}) {
  const $ = id => document.getElementById(id);
  activeBrand = brandName;
  activeGamePill = initialGame || "all";
  activeMainCat = initialMainCat || "all";
  currentLimit = PAGE_SIZE;
  customSort = null;
  lastClickedId = null;

  $("searchInput").value = extra.q || "";
  $("missingInFilter").value = "none";
  $("sourceFilter").value = "all";
  $("sortSelect").value = "name-asc";
  $("categoryFilter").value = "all";
  viewMode = extra.v === "table" ? "table" : "cards";

  if (extra.sort) {
    if (/^col-/.test(extra.sort)) {
      const [, key, dir] = extra.sort.split("-");
      if (key && (dir === "asc" || dir === "desc")) customSort = { key, dir };
    } else {
      $("sortSelect").value = extra.sort;
      if (!$("sortSelect").value) $("sortSelect").value = "name-asc";
    }
  }

  const brandFilterGroup = $("brandFilterGroup");
  const brandFilter = $("brandFilter");
  const brandHero = $("brandHero");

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

  const setIfValid = (id, val) => {
    if (!val) return;
    $(id).value = val;
    if ($(id).value !== val) $(id).selectedIndex = 0;
  };
  setIfValid("categoryFilter", extra.cat);
  setIfValid("missingInFilter", extra.miss);
  setIfValid("sourceFilter", initialSource !== "all" ? initialSource : "");
  if (!activeBrand) setIfValid("brandFilter", extra.b);

  computeRangeBounds("reset", extra);
  renderRangeFilters();
  updateViewToggleUI();
  if (typeof updateAdminHeroButtons === "function") updateAdminHeroButtons();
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

  const choose = (val) => {
    activeGamePill = val;
    currentLimit = PAGE_SIZE;
    renderGamePills();
    renderCategoryTiles();
    populateMachineFiltersForContext();
    renderMachines();
  };

  const allBtn = document.createElement("button");
  allBtn.className = `game-pill ${activeGamePill === "all" ? "active" : ""}`;
  allBtn.textContent = `Wszystkie (${relevant.length})`;
  allBtn.onclick = () => choose("all");
  container.appendChild(allBtn);

  games.forEach(g => {
    const countInGame = relevant.filter(m => (m.games || []).includes(g)).length;
    const btn = document.createElement("button");
    btn.className = `game-pill ${activeGamePill === g ? "active" : ""}`;
    btn.textContent = `${g} (${countInGame})`;
    btn.onclick = () => choose(g);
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

  // aktywny kafelek mógł zniknąć po zmianie części gry – wróć do "Wszystkie"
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

// ---------- Filtrowanie i sortowanie ----------
function machineHay(m) {
  return normText(`${m.brand} ${m.model} ${(m.dlcTags || []).join(" ")} ${formatMachineCategoriesPL(m)}`);
}

function getFilteredMachines() {
  const $ = id => document.getElementById(id);
  const qNorm = normText($("searchInput").value);
  const qTokens = qNorm ? qNorm.split(" ") : [];
  const qCompact = qNorm.replace(/ /g, "");
  const selectedBrand = activeBrand || $("brandFilter").value;
  const selectedCategory = $("categoryFilter").value;
  const missingIn = $("missingInFilter").value;
  const srcVal = $("sourceFilter").value;
  const sortBy = $("sortSelect").value;
  const activeRanges = Object.keys(RANGE_DEFS).filter(isRangeActive);

  const filtered = machineData.filter(m => {
    if (qTokens.length) {
      const h = machineHay(m);
      if (!(qTokens.every(t => h.includes(t)) || h.replace(/ /g, "").includes(qCompact))) return false;
    }
    if (activeGamePill !== "all" && !(m.games && m.games.includes(activeGamePill))) return false;
    if (selectedBrand !== "all" && m.brand !== selectedBrand) return false;
    if (activeMainCat !== "all" && !getMachineMainGroups(m).has(activeMainCat)) return false;
    if (selectedCategory !== "all" && !getMachineCategories(m).includes(selectedCategory)) return false;
    if (missingIn !== "none" && (m.games || []).includes(missingIn)) return false;

    const hasDlc = Array.isArray(m.dlcTags) && m.dlcTags.length > 0;
    const matchesSource =
      srcVal === "all" ||
      (srcVal === "base" && !hasDlc) ||
      (srcVal === "dlc" && hasDlc) ||
      (m.dlcTags && m.dlcTags.includes(srcVal));
    if (!matchesSource) return false;

    for (const k of activeRanges) {
      const v = m[RANGE_DEFS[k].field] || 0;
      if (!(v > 0) || v < ranges[k].lo || v > ranges[k].hi) return false;
    }
    return true;
  });

  const nameOf = m => `${m.brand} ${m.model}`;

  if (customSort) {
    const { key, dir } = customSort;
    const sign = dir === "asc" ? 1 : -1;
    const getters = {
      price: m => m.price || 0, power: m => m.power || 0, width: m => m.workingWidth || 0,
      capacity: m => m.capacity || 0, speed: m => m.maxSpeed || 0
    };
    filtered.sort((a, b) => {
      if (key === "name") return nameOf(a).localeCompare(nameOf(b), "pl") * sign;
      const g = getters[key];
      if (!g) return 0;
      const va = g(a), vb = g(b);
      if (!va && !vb) return nameOf(a).localeCompare(nameOf(b), "pl");
      if (!va) return 1;   // brak danych zawsze na końcu
      if (!vb) return -1;
      return va !== vb ? (va - vb) * sign : nameOf(a).localeCompare(nameOf(b), "pl");
    });
    return filtered;
  }

  filtered.sort((a, b) => {
    const nameA = nameOf(a), nameB = nameOf(b);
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
  return filtered;
}

// ---------- Karty ----------
function inlineEditHtml(m) {
  const cats = getMachineCategories(m);
  return `<div class="inline-edit">
    <input class="ie-model" type="text" value="${esc(m.model)}" title="Model (edycja w miejscu)" aria-label="Model" />
    <div class="ie-row">
      <input class="ie-price" type="number" min="0" step="500" value="${m.price || 0}" title="Cena (€)" aria-label="Cena" />
      <select class="ie-cat" title="Kategoria główna" aria-label="Kategoria">
        <option value="${esc(cats[0])}">${esc(translateCategory(cats[0]))}${cats.length > 1 ? ` (+${cats.length - 1})` : ""}</option>
      </select>
    </div>
  </div>`;
}

function attachInlineEdit(card, m) {
  const box = card.querySelector(".inline-edit");
  if (!box) return;
  ["click", "keydown", "dblclick"].forEach(ev => box.addEventListener(ev, e => e.stopPropagation()));

  const sel = box.querySelector(".ie-cat");
  const fillCats = () => {
    if (sel.dataset.full) return;
    sel.dataset.full = "1";
    const cur = sel.value;
    sel.innerHTML = "";
    getAllCategoryEntries(getMachineCategories(m)).forEach(([k, l]) => {
      const o = document.createElement("option");
      o.value = k; o.textContent = l;
      sel.appendChild(o);
    });
    sel.value = cur;
  };
  sel.addEventListener("focus", fillCats);
  sel.addEventListener("mouseenter", fillCats);

  box.querySelector(".ie-model").addEventListener("change", (e) => {
    const v = e.target.value.trim();
    const old = m.model;
    if (!v) { e.target.value = old; return; }
    if (v === old) return;
    m.model = v;
    card.querySelector(".card-title").textContent = `${m.brand} ${m.model}`;
    persistLocalChanges(`Nazwa: ${m.brand} ${old} → ${v}`);
  });

  box.querySelector(".ie-price").addEventListener("change", (e) => {
    const v = Math.max(0, parseInt(e.target.value, 10) || 0);
    e.target.value = v;
    if (v === (m.price || 0)) return;
    m.price = v;
    const strong = card.querySelector(".spec-item strong");
    if (strong) strong.textContent = formatPrice(v);
    persistLocalChanges(`Cena: ${m.brand} ${m.model} → ${formatPrice(v)}`);
  });

  sel.addEventListener("change", () => {
    const cats = getMachineCategories(m).slice();
    cats[0] = sel.value;
    const uniq = [...new Set(cats)];
    m.category = uniq.length === 1 ? uniq[0] : uniq;
    card.querySelector(".card-category").textContent = formatMachineCategoriesPL(m);
    persistLocalChanges(`Kategoria: ${m.brand} ${m.model} → ${translateCategory(sel.value)}`);
  });
}

function createMachineCard(m) {
  const isChecked = selectedIds.has(m.id);
  const card = document.createElement("article");
  card.className = `machine-card ${isChecked ? "selected-for-merge" : ""}`;
  card.dataset.id = m.id;
  card.tabIndex = 0;
  card.setAttribute("role", "button");

  const imgSrc = getMachineImage(m, activeGamePill);
  const imgContent = imgSrc
    ? `<img src="${esc(imgSrc)}" alt="${esc(m.brand + " " + m.model)}" loading="lazy" />`
    : `<div class="card-placeholder">Brak zdjęcia sklepowego</div>`;
  const inCmp = typeof isInCompare === "function" && isInCompare(m.id);

  card.innerHTML = `
    <label class="select-checkbox-wrap">
      <input type="checkbox" class="sel-cb" ${isChecked ? "checked" : ""} />
      Zaznacz
    </label>
    <div class="card-img">
      <span class="brand-badge">${esc(m.brand)}</span>
      <button type="button" class="cmp-btn ${inCmp ? "on" : ""}" title="Dodaj do porównania" aria-label="Dodaj do porównania">⚖</button>
      ${imgContent}
    </div>
    <div class="card-body">
      <div class="card-category">${esc(formatMachineCategoriesPL(m))}</div>
      <h3 class="card-title">${esc(m.brand)} ${esc(m.model)}</h3>
      <div class="specs-row">${buildCardSpecsHtml(m)}</div>
      <div class="games-tags">${buildTagsHtml(m)}</div>
      ${IS_LOCAL_ADMIN ? inlineEditHtml(m) : ""}
    </div>
  `;

  card.addEventListener("click", (ev) => {
    if (manageMode) handleSelectClick(m.id, ev.shiftKey);
    else navigateToMachineModal(m.id);
  });
  card.addEventListener("keydown", (ev) => {
    if ((ev.key === "Enter" || ev.key === " ") && ev.target === card) {
      ev.preventDefault();
      card.click();
    }
  });

  card.querySelector(".select-checkbox-wrap").addEventListener("click", e => e.stopPropagation());
  const cb = card.querySelector(".sel-cb");
  cb.addEventListener("click", (ev) => {
    ev.stopPropagation();
    handleSelectClick(m.id, ev.shiftKey, cb.checked);
  });

  const cmpBtn = card.querySelector(".cmp-btn");
  cmpBtn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    cmpBtn.classList.toggle("on", toggleCompare(m.id));
  });

  attachInlineEdit(card, m);
  return card;
}

// ---------- Tabela ----------
function renderTable(slice) {
  const wrap = document.getElementById("machinesTableWrap");
  const arrow = key => customSort && customSort.key === key ? (customSort.dir === "asc" ? " ▲" : " ▼") : "";
  const th = (key, label, cls = "") =>
    `<th class="sortable ${cls}" data-sort="${key}" tabindex="0" title="Sortuj">${label}${arrow(key)}</th>`;
  const num = (v, suffix) => v > 0 ? `${v.toLocaleString("pl-PL")}${suffix}` : "—";

  const rows = slice.map(m => {
    const sel = selectedIds.has(m.id);
    const img = getMachineImage(m, activeGamePill);
    const inCmp = typeof isInCompare === "function" && isInCompare(m.id);
    return `<tr class="${sel ? "selected-for-merge" : ""}" data-id="${m.id}" tabindex="0">
      <td class="col-sel"><input type="checkbox" class="sel-cb" ${sel ? "checked" : ""} aria-label="Zaznacz" /></td>
      <td class="col-img">${img ? `<img src="${esc(img)}" alt="" loading="lazy" />` : ""}</td>
      <td class="col-name"><strong>${esc(m.brand)} ${esc(m.model)}</strong></td>
      <td class="col-cat">${esc(formatMachineCategoriesPL(m))}</td>
      <td class="num">${formatPrice(m.price)}</td>
      <td class="num">${num(m.power, " KM")}</td>
      <td class="num">${num(m.workingWidth, " m")}</td>
      <td class="num">${num(m.capacity, " l")}</td>
      <td class="num">${num(m.maxSpeed, " km/h")}</td>
      <td class="col-games">${sortGamesList(m.games).map(g => `<span class="game-tag">${esc(g)}</span>`).join("")}</td>
      <td class="col-cmp"><button type="button" class="cmp-btn ${inCmp ? "on" : ""}" title="Dodaj do porównania" aria-label="Dodaj do porównania">⚖</button></td>
    </tr>`;
  }).join("");

  wrap.innerHTML = `<table class="machines-table">
    <thead><tr>
      <th class="col-sel"></th><th class="col-img"></th>
      ${th("name", "Maszyna")}<th>Kategoria</th>
      ${th("price", "Cena", "num")}${th("power", "Moc", "num")}${th("width", "Szer.", "num")}
      ${th("capacity", "Poj.", "num")}${th("speed", "V max", "num")}
      <th>Gry</th><th class="col-cmp">⚖</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

(function initTableEvents() {
  const wrap = document.getElementById("machinesTableWrap");
  const sortBy = (thEl) => {
    const key = thEl.dataset.sort;
    if (customSort && customSort.key === key) customSort.dir = customSort.dir === "asc" ? "desc" : "asc";
    else customSort = { key, dir: key === "name" ? "asc" : "desc" };
    currentLimit = PAGE_SIZE;
    renderMachines();
  };
  wrap.addEventListener("click", (ev) => {
    const thEl = ev.target.closest("th.sortable");
    if (thEl) { sortBy(thEl); return; }
    const tr = ev.target.closest("tr[data-id]");
    if (!tr) return;
    const id = parseInt(tr.dataset.id, 10);
    const cmp = ev.target.closest(".cmp-btn");
    if (cmp) { cmp.classList.toggle("on", toggleCompare(id)); return; }
    if (ev.target.classList.contains("sel-cb")) { handleSelectClick(id, ev.shiftKey, ev.target.checked); return; }
    if (manageMode) handleSelectClick(id, ev.shiftKey);
    else navigateToMachineModal(id);
  });
  wrap.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" && ev.key !== " ") return;
    const thEl = ev.target.closest("th.sortable");
    if (thEl) { ev.preventDefault(); sortBy(thEl); return; }
    if (ev.target.tagName === "TR") { ev.preventDefault(); ev.target.click(); }
  });
})();

function updateViewToggleUI() {
  document.getElementById("viewCardsBtn").classList.toggle("active", viewMode === "cards");
  document.getElementById("viewTableBtn").classList.toggle("active", viewMode === "table");
}

document.getElementById("viewCardsBtn").onclick = () => { viewMode = "cards"; updateViewToggleUI(); renderMachines(); };
document.getElementById("viewTableBtn").onclick = () => { viewMode = "table"; updateViewToggleUI(); renderMachines(); };

// ---------- Stan widoku w adresie (udostępnianie linków) ----------
function syncStateToHash() {
  if (currentViewState.view !== "machines") return;
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const set = (k, v, def) => {
    if (v === undefined || v === null || v === "" || v === def) params.delete(k);
    else params.set(k, String(v));
  };
  set("game", activeGamePill, "all");
  set("catgroup", activeMainCat, "all");
  set("cat", $("categoryFilter").value, "all");
  set("source", $("sourceFilter").value, "all");
  set("miss", $("missingInFilter").value, "none");
  set("q", $("searchInput").value.trim());
  set("sort", customSort ? `col-${customSort.key}-${customSort.dir}` : $("sortSelect").value, "name-asc");
  set("v", viewMode, "cards");
  if (!activeBrand) set("b", $("brandFilter").value, "all");
  Object.keys(RANGE_DEFS).forEach(k => {
    if (isRangeActive(k)) { set(k + "Min", ranges[k].lo, 0); set(k + "Max", ranges[k].hi, ranges[k].max); }
    else { params.delete(k + "Min"); params.delete(k + "Max"); }
  });
  const next = "#" + params.toString();
  if (next !== window.location.hash && !(next === "#" && !window.location.hash)) {
    replaceHash(next);
  }
}

// ---------- Render listy ----------
function renderMachines() {
  const filtered = getFilteredMachines();
  lastFiltered = filtered;

  const grid = document.getElementById("machinesGrid");
  const tableWrap = document.getElementById("machinesTableWrap");
  const resultsCount = document.getElementById("resultsCount");
  const loadMoreWrap = document.getElementById("loadMoreWrap");
  const loadMoreBtn = document.getElementById("loadMoreBtn");

  resultsCount.textContent = `Znaleziono: ${filtered.length} maszyn`;
  grid.innerHTML = "";

  if (filtered.length === 0) {
    grid.classList.remove("hidden");
    tableWrap.classList.add("hidden");
    tableWrap.innerHTML = "";
    grid.innerHTML = `<div class="empty-state">Brak maszyn spełniających wybrane kryteria.</div>`;
    loadMoreWrap.classList.add("hidden");
    syncStateToHash();
    if (typeof updateAdminUI === "function") updateAdminUI();
    return;
  }

  const visibleSlice = filtered.slice(0, currentLimit);
  if (viewMode === "table") {
    grid.classList.add("hidden");
    tableWrap.classList.remove("hidden");
    renderTable(visibleSlice);
  } else {
    tableWrap.classList.add("hidden");
    tableWrap.innerHTML = "";
    grid.classList.remove("hidden");
    visibleSlice.forEach(m => grid.appendChild(createMachineCard(m)));
  }

  const remaining = filtered.length - visibleSlice.length;
  if (remaining > 0) {
    loadMoreWrap.classList.remove("hidden");
    loadMoreBtn.textContent = `Pokaż kolejne ${Math.min(PAGE_SIZE, remaining)} (pozostało ${remaining})`;
  } else {
    loadMoreWrap.classList.add("hidden");
  }

  syncStateToHash();
  if (typeof updateAdminUI === "function") updateAdminUI();
}
