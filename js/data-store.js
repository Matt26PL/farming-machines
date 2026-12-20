// Zabezpieczenie przed psuciem HTML-a przez znaki typu " ' < > & w nazwach (np. Versatile 1080 "Big Roy")
function esc(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Tekst do wyszukiwania: małe litery, bez ogonków, znaki specjalne -> spacje ("Pöttinger 900-Vario" -> "pottinger 900 vario")
function normText(s) {
  return String(s == null ? "" : s)
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const STORAGE_KEY = "fs_catalog_custom_machines_v1";
const CUSTOM_CAT_STORAGE_KEY = "fs_catalog_custom_categories_v1";
const LOGO_STORAGE_KEY = "fs_catalog_custom_logos_v1";
const LOG_STORAGE_KEY = "fs_catalog_changelog_v1";

// Panel admina działa wyłącznie lokalnie na komputerze (file://) bez parametru ?podglad
const IS_LOCAL_ADMIN =
  window.location.protocol === "file:" &&
  !window.location.search.includes("podglad");

if (!IS_LOCAL_ADMIN) {
  document.body.classList.add("public-readonly");
}

// Zmiana adresu bez nowego wpisu w historii. Na niektórych przeglądarkach/adresach file:// replaceState
// rzuca SecurityError – wtedy po prostu pomijamy (zwraca false) albo, jeśli trzeba, ustawiamy location.hash.
function replaceHash(hash, assignOnFail) {
  const h = hash.startsWith("#") ? hash : "#" + hash;
  try { history.replaceState(null, "", h); return true; }
  catch (e) { if (assignOnFail) window.location.hash = h; return false; }
}

function safeStorageGet(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
function safeStorageSet(key, val) { try { localStorage.setItem(key, val); return true; } catch (e) { return false; } }
function safeStorageRemove(key) { try { localStorage.removeItem(key); } catch (e) {} }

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
const diskLogos = JSON.parse(JSON.stringify(logosMap));
const diskCustomCats = (typeof customCategories !== "undefined" && customCategories) ? customCategories : {};

// ---------- Historia zmian (tylko tryb lokalny) ----------
let changeLog = [];          // zmiany od ostatniego zapisu do pliku
const undoStack = [];        // { snap, label }
const redoStack = [];
let lastSnap = null;         // stan po ostatniej zmianie (JSON)
let baseSnapStr = null;      // stan zapisany na dysku (do "Cofnij zmiany do pliku")
let suppressHistory = false;
let storageWarned = false;
let fileHandle = null;

function takeSnap() {
  return JSON.stringify({ m: machineData, c: customCategoriesMap, l: logosMap });
}

function loadInitialMachineData() {
  let loadedCats = JSON.parse(JSON.stringify(diskCustomCats));
  let draftMachines = null;

  if (IS_LOCAL_ADMIN) {
    baseSnapStr = JSON.stringify({ m: baseDiskData, c: diskCustomCats, l: diskLogos });

    const savedCats = safeStorageGet(CUSTOM_CAT_STORAGE_KEY);
    if (savedCats) { try { loadedCats = JSON.parse(savedCats); } catch (e) {} }

    const savedLogos = safeStorageGet(LOGO_STORAGE_KEY);
    if (savedLogos) {
      try {
        const l = JSON.parse(savedLogos);
        Object.keys(logosMap).forEach(k => delete logosMap[k]);
        Object.assign(logosMap, l);
      } catch (e) {}
    }

    const savedMachines = safeStorageGet(STORAGE_KEY);
    if (savedMachines) {
      try {
        const parsed = JSON.parse(savedMachines);
        if (Array.isArray(parsed) && parsed.length > 0) draftMachines = parsed;
      } catch (e) {}
    }

    const savedLog = safeStorageGet(LOG_STORAGE_KEY);
    if (savedLog) { try { changeLog = JSON.parse(savedLog) || []; } catch (e) {} }
  }

  customCategoriesMap = loadedCats || {};

  if (draftMachines) {
    document.getElementById("unsavedBanner").classList.add("visible");
    return draftMachines;
  }
  return JSON.parse(JSON.stringify(baseDiskData));
}

let machineData = loadInitialMachineData();
if (IS_LOCAL_ADMIN) lastSnap = takeSnap();

if (!hasExternalData) {
  document.getElementById("demoBanner").classList.add("visible");
}

function persistLocalChanges(label) {
  if (!IS_LOCAL_ADMIN) return;
  const cur = takeSnap();
  if (lastSnap !== null && cur !== lastSnap && !suppressHistory) {
    undoStack.push({ snap: lastSnap, label: label || "Zmiana" });
    if (undoStack.length > 25) undoStack.shift();
    redoStack.length = 0;
    changeLog.push({ t: Date.now(), label: label || "Zmiana" });
  }
  lastSnap = cur;

  const ok =
    safeStorageSet(STORAGE_KEY, JSON.stringify(machineData)) &&
    safeStorageSet(CUSTOM_CAT_STORAGE_KEY, JSON.stringify(customCategoriesMap)) &&
    safeStorageSet(LOGO_STORAGE_KEY, JSON.stringify(logosMap));
  safeStorageSet(LOG_STORAGE_KEY, JSON.stringify(changeLog));
  document.getElementById("unsavedBanner").classList.add("visible");

  if (!ok && !storageWarned) {
    storageWarned = true;
    alert("Przeglądarka nie mogła zapisać zmian w pamięci. Używaj przycisku 'Zapisz do pliku' na dolnym pasku, żeby ich nie stracić.");
  }
  if (typeof onDataChanged === "function") onDataChanged();
  if (typeof updateAdminUI === "function") updateAdminUI();
}

function applySnapshot(str) {
  const o = JSON.parse(str);
  machineData = o.m;
  customCategoriesMap = o.c || {};
  Object.keys(logosMap).forEach(k => delete logosMap[k]);
  Object.assign(logosMap, o.l || {});
  selectedIds.clear();
}

function finishHistoryJump(msg) {
  suppressHistory = true;
  persistLocalChanges();
  suppressHistory = false;
  ["editModalOverlay", "bulkCatModalOverlay", "mergeModalOverlay", "dupesModalOverlay"]
    .forEach(id => document.getElementById(id).classList.remove("active"));
  refreshAllAfterMutation();
  if (document.getElementById("modalOverlay").classList.contains("active")) {
    const cur = currentModalMachine && machineData.find(x => x.id === currentModalMachine.id);
    if (cur) {
      showModalUI(cur);
    } else {
      hideModalUI();
      const p = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      if (p.has("machine")) { p.delete("machine"); replaceHash(p.toString()); }
    }
  }
  if (typeof showToast === "function") showToast(msg);
}

function undoChange() {
  if (!IS_LOCAL_ADMIN || undoStack.length === 0) return;
  const e = undoStack.pop();
  redoStack.push({ snap: takeSnap(), label: e.label });
  applySnapshot(e.snap);
  changeLog.pop();
  finishHistoryJump("↶ Cofnięto: " + e.label);
}

function redoChange() {
  if (!IS_LOCAL_ADMIN || redoStack.length === 0) return;
  const e = redoStack.pop();
  undoStack.push({ snap: takeSnap(), label: e.label });
  applySnapshot(e.snap);
  changeLog.push({ t: Date.now(), label: e.label });
  finishHistoryJump("↷ Ponowiono: " + e.label);
}

// Po zapisie na dysk bieżący stan staje się "stanem z pliku"
function markSavedToDisk() {
  safeStorageRemove(STORAGE_KEY);
  safeStorageRemove(CUSTOM_CAT_STORAGE_KEY);
  safeStorageRemove(LOGO_STORAGE_KEY);
  safeStorageRemove(LOG_STORAGE_KEY);
  baseSnapStr = takeSnap();
  changeLog = [];
  document.getElementById("unsavedBanner").classList.remove("visible");
  if (typeof updateAdminUI === "function") updateAdminUI();
}

function buildMachinesJsText() {
  return (
    "const machines = " + JSON.stringify(machineData, null, 2) + ";\n" +
    "const brandLogos = " + JSON.stringify(logosMap, null, 2) + ";\n" +
    "const customCategories = " + JSON.stringify(customCategoriesMap, null, 2) + ";\n"
  );
}

function downloadUpdatedMachinesJs() {
  if (!IS_LOCAL_ADMIN) return;
  const blob = new Blob([buildMachinesJsText()], { type: "application/javascript;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "machines.js";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  if (confirm("Pobrano plik machines.js!\nPo podmienieniu go w folderze warto wyczyścić tymczasową pamięć przeglądarki, żeby strona czytała zawsze z nowego pliku. Wyczyścić teraz?")) {
    markSavedToDisk();
  }
}

// Zapis bezpośrednio do pliku machines.js (Chrome / Edge). Plik wskazujesz raz na sesję.
async function saveToFile() {
  if (!IS_LOCAL_ADMIN) return;
  if (!window.showOpenFilePicker) {
    alert("Ta przeglądarka nie pozwala zapisywać bezpośrednio do pliku (potrzebny Chrome lub Edge). Pobieram plik – podmień go ręcznie w folderze strony.");
    downloadUpdatedMachinesJs();
    return;
  }
  try {
    if (!fileHandle) {
      alert("Wskaż plik machines.js z folderu tej strony. Zapiszę zmiany bezpośrednio do niego.");
      const [h] = await window.showOpenFilePicker({
        multiple: false,
        types: [{ description: "machines.js", accept: { "text/javascript": [".js"] } }]
      });
      if (h.name !== "machines.js" && !confirm(`Wybrano plik „${h.name}”, a nie machines.js. Nadpisać go mimo to?`)) return;
      fileHandle = h;
    }
    const w = await fileHandle.createWritable();
    await w.write(buildMachinesJsText());
    await w.close();
    markSavedToDisk();
    if (typeof showToast === "function") showToast("💾 Zapisano do pliku " + fileHandle.name);
  } catch (e) {
    if (e && e.name === "AbortError") return;
    fileHandle = null;
    alert("Nie udało się zapisać do pliku (" + (e && e.message ? e.message : e) + "). Pobieram plik – podmień go ręcznie.");
    downloadUpdatedMachinesJs();
  }
}

function revertLocalChanges() {
  if (!IS_LOCAL_ADMIN) return;
  if (!confirm("Cofnąć wszystkie niezapisane do pliku zmiany i wczytać oryginalny plik machines.js z dysku?")) return;
  safeStorageRemove(STORAGE_KEY);
  safeStorageRemove(CUSTOM_CAT_STORAGE_KEY);
  safeStorageRemove(LOGO_STORAGE_KEY);
  safeStorageRemove(LOG_STORAGE_KEY);
  document.getElementById("unsavedBanner").classList.remove("visible");
  applySnapshot(baseSnapStr);
  undoStack.length = 0;
  redoStack.length = 0;
  changeLog = [];
  lastSnap = takeSnap();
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

// Zdjęcie maszyny dla wybranej części gry (z awaryjnym powrotem do głównego zdjęcia)
function getMachineImage(m, game) {
  if (game && game !== "all" && m.images && m.images[game]) return m.images[game];
  return m.image || "";
}
