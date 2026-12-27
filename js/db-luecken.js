// Fortschritt der Lückensätze. Eigene Datenbank, damit der Lernstand der
// Vokabeln unberührt bleibt.

const DB_NAME = 'vokabeltrainer-luecken';
const STORE_NAME = 'fortschritt';

let db = null;

function request(run) {
  return new Promise((resolve, reject) => {
    const req = run();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const store = (mode) => db.transaction(STORE_NAME, mode).objectStore(STORE_NAME);

export async function loadGapProgress() {
  db = await request(() => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
    return open;
  });
  const entries = await request(() => store('readonly').getAll());
  return new Map(entries.map(entry => [entry.id, entry]));
}

export function saveGapProgress(entry) {
  return request(() => store('readwrite').put(entry));
}

export async function deleteGapProgress(ids) {
  for (const id of ids) await request(() => store('readwrite').delete(id));
}
