// Zabezpieczenie przed psuciem HTML-a przez znaki typu " ' < > & w nazwach (np. Versatile 1080 "Big Roy")
function esc(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const STORAGE_KEY = "fs_catalog_custom_machines_v1";
const CUSTOM_CAT_STORAGE_KEY = "fs_catalog_custom_categories_v1";

// Panel admina działa wyłącznie lokalnie na komputerze (file://) bez parametru ?podglad
const IS_LOCAL_ADMIN =
  window.location.protocol === "file:" &&
  !window.location.search.includes("podglad");

if (!IS_LOCAL_ADMIN) {
  document.body.classList.add("public-readonly");
}

const fallbackMachines = [
  {
    id: 1, brand: "Fendt", model: "900 Vario", category: "tractorsL",
    power: 296, neededPower: 0, workingWidth: 0, capacity: 0,
    engineConfigs: 5, price: 249000, maxSpeed: 60,
    games: ["FS 17", "FS 19", "FS 22", "FS 25"], dlcTags: [], image: "",
    notes: "Przykładowa maszyna."
  }
];

const hasExternalData = typeof machines !== "undefined" && Array.isArray(machines);
const baseDiskData = hasExternalData ? machines : fallbackMachines;
const logosMap = (typeof brandLogos !== "undefined" && brandLogos) ? brandLogos : {};
const diskCustomCats = (typeof customCategories !== "undefined" && customCategories) ? customCategories : {};

function loadInitialMachineData() {
  let loadedCats = JSON.parse(JSON.stringify(diskCustomCats));
  if (IS_LOCAL_ADMIN) {
    try {
      const savedCats = localStorage.getItem(CUSTOM_CAT_STORAGE_KEY);
      if (savedCats) loadedCats = JSON.parse(savedCats);
    } catch (e) {}
  }
  customCategoriesMap = loadedCats || {};

  if (IS_LOCAL_ADMIN) {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          document.getElementById("unsavedBanner").classList.add("visible");
          return parsed;
        }
      }
    } catch (e) {}
  }
  return JSON.parse(JSON.stringify(baseDiskData));
}

let machineData = loadInitialMachineData();

if (!hasExternalData) {
  document.getElementById("demoBanner").classList.add("visible");
}

function persistLocalChanges() {
  if (!IS_LOCAL_ADMIN) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(machineData));
    localStorage.setItem(CUSTOM_CAT_STORAGE_KEY, JSON.stringify(customCategoriesMap));
    document.getElementById("unsavedBanner").classList.add("visible");
  } catch (e) {
    alert("Przeglądarka nie mogła zapisać zmian w pamięci. Kliknij 'Pobierz nowy machines.js' na dolnym pasku.");
  }
}

function downloadUpdatedMachinesJs() {
  if (!IS_LOCAL_ADMIN) return;
  const text =
    "const machines = " + JSON.stringify(machineData, null, 2) + ";\n" +
    "const brandLogos = " + JSON.stringify(logosMap, null, 2) + ";\n" +
    "const customCategories = " + JSON.stringify(customCategoriesMap, null, 2) + ";\n";
  const blob = new Blob([text], { type: "application/javascript;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "machines.js";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  if (confirm("Pobrano plik machines.js!\nPo podmienieniu go w folderze warto wyczyścić tymczasową pamięć przeglądarki, żeby strona czytała zawsze z nowego pliku. Wyczyścić teraz?")) {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(CUSTOM_CAT_STORAGE_KEY);
    } catch (e) {}
    document.getElementById("unsavedBanner").classList.remove("visible");
  }
}

function revertLocalChanges() {
  if (!IS_LOCAL_ADMIN) return;
  if (!confirm("Cofnąć wszystkie niezapisane do pliku zmiany i wczytać oryginalny plik machines.js z dysku?")) return;
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(CUSTOM_CAT_STORAGE_KEY);
  } catch (e) {}
  document.getElementById("unsavedBanner").classList.remove("visible");
  customCategoriesMap = JSON.parse(JSON.stringify(diskCustomCats));
  machineData = JSON.parse(JSON.stringify(baseDiskData));
  selectedIds.clear();
  refreshAllAfterMutation();
}

function sortGamesList(gamesArr) {
  return [...(gamesArr || [])].sort((a, b) => {
    const numA = parseInt((a.match(/\d+/) || [9999])[0], 10);
    const numB = parseInt((b.match(/\d+/) || [9999])[0], 10);
    return numA !== numB ? numA - numB : a.localeCompare(b, "pl");
  });
}

function formatPrice(price) {
  return price > 0 ? price.toLocaleString("pl-PL") + " €" : "—";
}

function getAllGames() {
  const s = new Set();
  machineData.forEach(m => (m.games || []).forEach(g => s.add(g)));
  return sortGamesList([...s]);
}