function renderBrands() {
  const search = normText(document.getElementById("brandSearchInput").value);
  const searchCompact = search.replace(/ /g, "");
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
    .filter(b => {
      if (!search) return true;
      const n = normText(b.name);
      return search.split(" ").every(t => n.includes(t)) || n.replace(/ /g, "").includes(searchCompact);
    })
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
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.onclick = () => navigateToMachines(b.name, gameFilterVal);
    card.addEventListener("keydown", (ev) => {
      if ((ev.key === "Enter" || ev.key === " ") && ev.target === card) { ev.preventDefault(); card.click(); }
    });

    const logoPath = logosMap[b.name];
    const logoHtml = logoPath
      ? `<img src="${esc(logoPath)}" alt="${esc(b.name)}" loading="lazy" />`
      : `<div class="brand-monogram">${esc(b.name)}</div>`;

    const gamesHtml = sortGamesList([...b.games])
      .map(g => `<span class="game-tag">${esc(g)}</span>`)
      .join("");

    card.innerHTML = `
      ${IS_LOCAL_ADMIN ? `<button type="button" class="brand-edit-btn" title="Zmień nazwę / scal markę" aria-label="Zmień nazwę marki">✏</button>` : ""}
      <div class="brand-logo-wrap">${logoHtml}</div>
      <div class="brand-card-name">${esc(b.name)}</div>
      <div class="brand-card-count">${b.count} ${b.count === 1 ? "maszyna" : (b.count < 5 ? "maszyny" : "maszyn")}</div>
      <div class="games-tags">${gamesHtml}</div>
    `;
    const editBtn = card.querySelector(".brand-edit-btn");
    if (editBtn) editBtn.onclick = (ev) => { ev.stopPropagation(); openBrandManager(b.name); };
    brandsGrid.appendChild(card);
  });
}