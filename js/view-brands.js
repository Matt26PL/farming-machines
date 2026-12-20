function renderBrands() {
  const search = document.getElementById("brandSearchInput").value.toLowerCase().trim();
  const gameFilterVal = document.getElementById("brandGameFilter").value;
  const brandsCount = document.getElementById("brandsCount");
  const brandsGrid = document.getElementById("brandsGrid");

  const brandsMap = new Map();
  machineData.forEach(m => {
    if (!m.brand) return;
    if (gameFilterVal !== "all" && !(m.games || []).includes(gameFilterVal)) return;

    if (!brandsMap.has(m.brand)) {
      brandsMap.set(m.brand, { name: m.brand, count: 0, games: new Set() });
    }
    const entry = brandsMap.get(m.brand);
    entry.count++;
    (m.games || []).forEach(g => entry.games.add(g));
  });

  const brandsList = [...brandsMap.values()]
    .filter(b => b.name.toLowerCase().includes(search))
    .sort((a, b) => a.name.localeCompare(b.name, "pl"));

  brandsCount.textContent = `Liczba marek: ${brandsList.length}`;
  brandsGrid.innerHTML = "";

  if (brandsList.length === 0) {
    brandsGrid.innerHTML = `<div class="empty-state">Brak marek spełniających kryteria.</div>`;
    return;
  }

  brandsList.forEach(b => {
    const card = document.createElement("article");
    card.className = "brand-card";
    card.onclick = () => navigateToMachines(b.name, gameFilterVal);

    const logoPath = logosMap[b.name];
    const logoHtml = logoPath
      ? `<img src="${esc(logoPath)}" alt="${esc(b.name)}" loading="lazy" />`
      : `<div class="brand-monogram">${esc(b.name)}</div>`;

    const gamesHtml = sortGamesList([...b.games])
      .map(g => `<span class="game-tag">${esc(g)}</span>`)
      .join("");

    card.innerHTML = `
      <div class="brand-logo-wrap">${logoHtml}</div>
      <div class="brand-card-name">${esc(b.name)}</div>
      <div class="brand-card-count">${b.count} ${b.count === 1 ? "maszyna" : (b.count < 5 ? "maszyny" : "maszyn")}</div>
      <div class="games-tags">${gamesHtml}</div>
    `;
    brandsGrid.appendChild(card);
  });
}