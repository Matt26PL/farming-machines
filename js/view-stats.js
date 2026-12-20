function renderStats() {
  const kpiGrid = document.getElementById("statsKpiGrid");
  const panels = document.getElementById("statsPanels");

  const totalMachines = machineData.length;
  const brandsCountMap = {};
  const gamesCountMap = {};
  const mainCatMap = {};
  const dlcCountMap = {};

  let dlcMachinesCount = 0;
  let maxPowerItem = null;
  let maxPriceItem = null;

  machineData.forEach(m => {
    if (m.brand) brandsCountMap[m.brand] = (brandsCountMap[m.brand] || 0) + 1;
    (m.games || []).forEach(g => { gamesCountMap[g] = (gamesCountMap[g] || 0) + 1; });
    getMachineMainGroups(m).forEach(gid => {
      mainCatMap[gid] = (mainCatMap[gid] || 0) + 1;
    });

    if (m.dlcTags && m.dlcTags.length > 0) {
      dlcMachinesCount++;
      m.dlcTags.forEach(t => { dlcCountMap[t] = (dlcCountMap[t] || 0) + 1; });
    }

    if ((m.power || 0) > (maxPowerItem?.power || 0)) maxPowerItem = m;
    if ((m.price || 0) > (maxPriceItem?.price || 0)) maxPriceItem = m;
  });

  const totalBrands = Object.keys(brandsCountMap).length;
  const baseCount = totalMachines - dlcMachinesCount;

  kpiGrid.innerHTML = `
    <div class="kpi-card">
      <div class="kpi-label">Łącznie maszyn w bazie</div>
      <div class="kpi-value">${totalMachines.toLocaleString("pl-PL")}</div>
      <div class="kpi-sub">Podstawka: ${baseCount} • DLC/ZIP: ${dlcMachinesCount}</div>
    </div>
    <div class="kpi-card clickable" id="kpiBrandsCard">
      <div class="kpi-label">Liczba marek</div>
      <div class="kpi-value">${totalBrands}</div>
      <div class="kpi-sub">Kliknij, aby przejrzeć marki</div>
    </div>
    <div class="kpi-card ${maxPowerItem ? "clickable" : ""}" id="kpiMaxPowerCard">
      <div class="kpi-label">Najmocniejsza maszyna</div>
      <div class="kpi-value">${maxPowerItem ? maxPowerItem.power + " KM" : "—"}</div>
      <div class="kpi-sub">${maxPowerItem ? esc(maxPowerItem.brand + " " + maxPowerItem.model) : "Brak danych"}</div>
    </div>
    <div class="kpi-card ${maxPriceItem ? "clickable" : ""}" id="kpiMaxPriceCard">
      <div class="kpi-label">Najdroższa maszyna</div>
      <div class="kpi-value">${maxPriceItem ? formatPrice(maxPriceItem.price) : "—"}</div>
      <div class="kpi-sub">${maxPriceItem ? esc(maxPriceItem.brand + " " + maxPriceItem.model) : "Brak danych"}</div>
    </div>
  `;

  document.getElementById("kpiBrandsCard").onclick = navigateToBrands;
  if (maxPowerItem) document.getElementById("kpiMaxPowerCard").onclick = () => navigateToMachineModal(maxPowerItem.id);
  if (maxPriceItem) document.getElementById("kpiMaxPriceCard").onclick = () => navigateToMachineModal(maxPriceItem.id);

  panels.innerHTML = "";

  const gamesSorted = sortGamesList(Object.keys(gamesCountMap));
  const maxGameVal = Math.max(...Object.values(gamesCountMap), 1);
  const gamesPanel = document.createElement("div");
  gamesPanel.className = "stats-panel";
  gamesPanel.innerHTML = `<h3>Maszyny według części gry</h3>`;
  gamesSorted.forEach(g => {
    const val = gamesCountMap[g];
    const pct = Math.round((val / maxGameVal) * 100);
    const row = document.createElement("div");
    row.className = "bar-row";
    row.onclick = () => navigateToMachines(null, g);
    row.innerHTML = `
      <div class="bar-head"><span class="bar-label">${esc(g)}</span><span class="bar-num">${val} maszyn</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
    `;
    gamesPanel.appendChild(row);
  });
  panels.appendChild(gamesPanel);

  const topBrands = Object.entries(brandsCountMap).sort((a, b) => b[1] - a[1]).slice(0, 12);
  const maxBrandVal = topBrands.length ? topBrands[0][1] : 1;
  const brandsPanel = document.createElement("div");
  brandsPanel.className = "stats-panel";
  brandsPanel.innerHTML = `<h3>TOP 12 marek (najwięcej maszyn)</h3>`;
  topBrands.forEach(([bName, val]) => {
    const pct = Math.round((val / maxBrandVal) * 100);
    const row = document.createElement("div");
    row.className = "bar-row";
    row.onclick = () => navigateToMachines(bName);
    row.innerHTML = `
      <div class="bar-head"><span class="bar-label">${esc(bName)}</span><span class="bar-num">${val} maszyn</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
    `;
    brandsPanel.appendChild(row);
  });
  panels.appendChild(brandsPanel);

  const groupLabels = { other: "Pozostałe" };
  mainCategoryGroups.forEach(g => { groupLabels[g.id] = g.label; });
  const sortedCats = Object.entries(mainCatMap).sort((a, b) => b[1] - a[1]);
  const maxCatVal = sortedCats.length ? sortedCats[0][1] : 1;
  const catsPanel = document.createElement("div");
  catsPanel.className = "stats-panel";
  catsPanel.innerHTML = `<h3>Podział na główne kategorie</h3>`;
  sortedCats.forEach(([gid, val]) => {
    const pct = Math.round((val / maxCatVal) * 100);
    const row = document.createElement("div");
    row.className = "bar-row";
    row.onclick = () => navigateToMachines(null, "all", gid);
    row.innerHTML = `
      <div class="bar-head"><span class="bar-label">${esc(groupLabels[gid] || gid)}</span><span class="bar-num">${val} maszyn</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
    `;
    catsPanel.appendChild(row);
  });
  panels.appendChild(catsPanel);

  const sortedDlcs = Object.entries(dlcCountMap).sort((a, b) => b[1] - a[1]);
  const dlcsPanel = document.createElement("div");
  dlcsPanel.className = "stats-panel";
  dlcsPanel.innerHTML = `<h3>Wczytane DLC i paczki (${sortedDlcs.length})</h3>`;
  if (sortedDlcs.length === 0) {
    dlcsPanel.innerHTML += `<p style="color:var(--text-muted); font-size:0.9rem;">Brak zaimportowanych DLC / paczek .zip.</p>`;
  } else {
    const maxDlcVal = sortedDlcs[0][1];
    sortedDlcs.slice(0, 15).forEach(([tag, val]) => {
      const pct = Math.round((val / maxDlcVal) * 100);
      const row = document.createElement("div");
      row.className = "bar-row";
      row.onclick = () => navigateToMachines(null, "all", "all", tag);
      row.innerHTML = `
        <div class="bar-head"><span class="bar-label">${esc(tag)}</span><span class="bar-num">${val} maszyn</span></div>
        <div class="bar-track"><div class="bar-fill amber" style="width:${pct}%"></div></div>
      `;
      dlcsPanel.appendChild(row);
    });
  }
  panels.appendChild(dlcsPanel);
}