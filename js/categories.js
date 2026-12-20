let customCategoriesMap = {};

const categoryNamesPL = {
  tractorsS: "Ciągniki małe", tractorsM: "Ciągniki średnie", tractorsL: "Ciągniki duże",
  harvesters: "Kombajny zbożowe", forageHarvesters: "Sieczkarnie polowe",
  forageHarvesterCutters: "Przystawki do sieczkarni", cutters: "Hedery",
  cutterTrailers: "Wózki do hederów", cornHeaders: "Przystawki do kukurydzy",
  trailers: "Przyczepy", tippers: "Przyczepy wywrotki", semiTrailers: "Naczepy",
  lowLoaders: "Naczepy niskopodwoziowe", flatbedTrailers: "Przyczepy platformowe",
  dollys: "Wózki Dolly", dollies: "Wózki Dolly",
  augerWagons: "Przyczepy przeładowcze", trucks: "Ciężarówki", cars: "Samochody",
  wheelLoaders: "Ładowarki kołowe", telehandlers: "Ładowarki teleskopowe",
  frontLoaders: "Ładowacze czołowe", skidSteers: "Miniładowarki", forklifts: "Wózki widłowe",
  frontLoaderTools: "Osprzęt ładowacza czołowego", telehandlerTools: "Osprzęt ładowarki teleskopowej",
  wheelLoaderTools: "Osprzęt ładowarki kołowej", skidSteerTools: "Osprzęt miniładowarki",
  plows: "Pługi", cultivators: "Kultywatory", discHarrows: "Brony talerzowe",
  powerHarrows: "Brony aktywne", subsoilers: "Głębosze", spaders: "Gryzarki / Koparki",
  rollers: "Wały", mulchers: "Mulczery", stonePickers: "Zbieracze kamieni",
  seeders: "Siewniki", planters: "Sadzarki i siewniki punktowe",
  fertilizerSpreaders: "Rozsiewacze nawozów i wapna", limeSpreaders: "Rozsiewacze wapna",
  sprayers: "Opryskiwacze", selfPropelledSprayers: "Opryskiwacze samojezdne",
  manureSpreaders: "Rozrzutniki obornika", slurryTanks: "Wozy asenizacyjne",
  slurrySpreaders: "Rozlewacze gnojowicy", weeders: "Chwastowniki i pielęgnacja łąk",
  grasslandCare: "Pielęgnacja użytków zielonych",
  mowers: "Kosiarki", tedders: "Przetrząsacze", windrowers: "Zgrabiarki",
  balers: "Prasy", balerRound: "Prasy rolujące", roundBalers: "Prasy rolujące",
  balerSquare: "Prasy kostkujące", squareBalers: "Prasy kostkujące",
  baling: "Prasy i bele", baleWrappers: "Owijarki bel", baleLoaders: "Przyczepy do bel",
  baleTrailers: "Przyczepy do bel", loaderWagons: "Przyczepy samozbierające",
  forageWagons: "Przyczepy samozbierające",
  forestryVehicles: "Maszyny leśne", forestryEquipment: "Sprzęt leśny",
  forestryExcavators: "Koparki leśne", forestryForwarders: "Forwardery leśne",
  forestryHarvesters: "Harwestery leśne", forestryMulchers: "Mulczery leśne",
  forestryPlanters: "Sadzarki leśne", forestryWinches: "Wciągarki leśne",
  woodChippers: "Rębaki do drewna", chainsaws: "Pilarki łańcuchowe",
  woodHarvesting: "Pozyskiwanie drewna", wood: "Maszyny do drewna",
  animalTransport: "Transport zwierząt", animals: "Zwierzęta / Sprzęt hodowlany",
  feedMixers: "Wozy paszowe", selfPropelled: "Samojezdne", trailed: "Ciągane",
  weights: "Obciążniki", misc: "Różne", levelers: "Równiarki i ugniatacze do kiszonki",
  silageCompactors: "Ugniatacze do kiszonki", winterEquipment: "Sprzęt zimowy",
  snowPlows: "Pługi śnieżne", saltSpreaders: "Posypywarki",
  beetVehicles: "Kombajny do buraków", beetHarvesting: "Zbiór buraków",
  potatoVehicles: "Kombajny do ziemniaków", potatoHarvesting: "Zbiór ziemniaków",
  sugarcaneVehicles: "Maszyny do trzciny cukrowej", sugarcaneHarvesting: "Zbiór trzciny cukrowej",
  cottonVehicles: "Kombajny do bawełny", cottonHarvesting: "Zbiór bawełny",
  grapeVehicles: "Maszyny do winorośli", grapeHarvesting: "Zbiór winorośli",
  oliveVehicles: "Maszyny do oliwek", oliveHarvesting: "Zbiór oliwek",
  vegetableVehicles: "Maszyny do warzyw", vegetableHarvesting: "Zbiór warzyw",
  riceVehicles: "Maszyny do ryżu", spinachVehicles: "Maszyny do szpinaku",
  peaVehicles: "Maszyny do grochu", greenBeanVehicles: "Maszyny do fasolki",
  pallets: "Palety", bigbags: "Big-Bagi",
  // kategorie z FS 25, których brakowało (wcześniej wyświetlały się jako surowy klucz)
  nexat: "Nexat (system modułowy)", potatoPlanting: "Sadzarki do ziemniaków",
  vegetablePlanters: "Sadzarki do warzyw", seedTanks: "Zbiorniki na nasiona",
  forageHarvesterCutterTrailers: "Wózki do przystawek sieczkarni",
  beetHarvesterCutters: "Przystawki do kombajnów buraczanych",
  handtoolsMisc: "Narzędzia ręczne"
};

const mainCategoryGroups = [
  { id: "tractors", label: "Ciągniki", cats: new Set(["tractorsS", "tractorsM", "tractorsL"]) },
  { id: "harvesters", label: "Kombajny i zbiór", cats: new Set([
    "harvesters", "forageHarvesters", "forageHarvesterCutters", "cutters", "cutterTrailers", "cornHeaders",
    "beetVehicles", "beetHarvesting", "potatoVehicles", "potatoHarvesting",
    "sugarcaneVehicles", "sugarcaneHarvesting", "cottonVehicles", "cottonHarvesting",
    "grapeVehicles", "grapeHarvesting", "oliveVehicles", "oliveHarvesting",
    "vegetableVehicles", "vegetableHarvesting", "riceVehicles", "spinachVehicles", "peaVehicles", "greenBeanVehicles",
    "forageHarvesterCutterTrailers", "beetHarvesterCutters"
  ]) },
  { id: "trailers", label: "Przyczepy i pojazdy", cats: new Set([
    "trailers", "tippers", "semiTrailers", "lowLoaders", "flatbedTrailers",
    "dollys", "dollies", "augerWagons", "trucks", "cars"
  ]) },
  { id: "soil", label: "Uprawa gleby", cats: new Set([
    "plows", "cultivators", "discHarrows", "powerHarrows", "subsoilers",
    "spaders", "weeders", "grasslandCare", "rollers", "mulchers", "stonePickers"
  ]) },
  { id: "seeding", label: "Siew i nawożenie", cats: new Set([
    "seeders", "planters", "potatoPlanting", "vegetablePlanters", "seedTanks", "fertilizerSpreaders", "limeSpreaders",
    "sprayers", "selfPropelledSprayers", "manureSpreaders", "slurryTanks", "slurrySpreaders"
  ]) },
  { id: "grass", label: "Zielonka i bele", cats: new Set([
    "mowers", "tedders", "windrowers", "balers", "balerRound", "roundBalers",
    "balerSquare", "squareBalers", "baling", "baleWrappers", "baleLoaders",
    "baleTrailers", "loaderWagons", "forageWagons"
  ]) },
  { id: "loaders", label: "Ładowarki i osprzęt", cats: new Set([
    "wheelLoaders", "telehandlers", "frontLoaders", "skidSteers", "forklifts",
    "frontLoaderTools", "telehandlerTools", "wheelLoaderTools", "skidSteerTools"
  ]) },
  { id: "animals", label: "Zwierzęta i pasza", cats: new Set(["animalTransport", "animals", "feedMixers"]) },
  { id: "forestry", label: "Leśnictwo", cats: new Set([
    "forestryVehicles", "forestryEquipment", "forestryExcavators", "forestryForwarders",
    "forestryHarvesters", "forestryMulchers", "forestryPlanters", "forestryWinches",
    "woodChippers", "chainsaws", "woodHarvesting", "wood"
  ]) }
];

function getMachineCategories(m) {
  const raw = Array.isArray(m.category) ? m.category : [m.category];
  // zabezpieczenie: klucz typu "augerWagons seedTanks" to w rzeczywistości dwie kategorie
  const clean = raw.filter(Boolean).flatMap(c => String(c).trim().split(/\s+/));
  return clean.length > 0 ? clean : ["misc"];
}

function getMainCategoryGroup(rawCat) {
  if (customCategoriesMap[rawCat]?.group) return customCategoriesMap[rawCat].group;
  for (const grp of mainCategoryGroups) {
    if (grp.cats.has(rawCat)) return grp.id;
  }
  return "other";
}

function getMachineMainGroups(m) {
  const set = new Set();
  getMachineCategories(m).forEach(cat => set.add(getMainCategoryGroup(cat)));
  return set;
}

function translateCategory(cat) {
  if (customCategoriesMap[cat]?.label) return customCategoriesMap[cat].label;
  if (categoryNamesPL[cat]) return categoryNamesPL[cat];
  const low = (cat || "").toLowerCase();
  for (const [k, v] of Object.entries(categoryNamesPL)) {
    if (k.toLowerCase() === low) return v;
  }
  return cat;
}

function formatMachineCategoriesPL(m) {
  return getMachineCategories(m).map(translateCategory).join(" • ");
}

function getAllCategoryEntries(extraKeys = []) {
  const map = new Map(Object.entries(categoryNamesPL));
  Object.entries(customCategoriesMap).forEach(([k, obj]) => {
    if (obj?.label) map.set(k, obj.label);
  });
  (Array.isArray(extraKeys) ? extraKeys : [extraKeys]).forEach(k => {
    if (k && !map.has(k)) map.set(k, translateCategory(k));
  });
  return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], "pl"));
}

function createOrUpdateCustomCategory(label, groupId) {
  const cleanLabel = label.trim();
  if (!cleanLabel) return null;
  const slug = cleanLabel
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const key = "custom_" + (slug || Date.now());
  customCategoriesMap[key] = { label: cleanLabel, group: groupId || "other" };
  persistLocalChanges("Nowa kategoria: " + cleanLabel);
  return key;
}