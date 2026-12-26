// IndexedDB-Wrapper für Vokabeltrainer Fortschritt

import { todayStr } from './leitner.js';

const DB_NAME = 'vokabeltrainer';
const DB_VERSION = 1;
const STORE_NAME = 'progress';
const LEARNING_DAYS_KEY = 'vokabeltrainer-lerntage';

let db = null;

export async function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const database = event.target.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'vokabel_id' });
      }
    };

    request.onsuccess = (event) => {
      db = event.target.result;
      resolve(db);
    };

    request.onerror = (event) => {
      reject(event.target.error);
    };
  });
}

export async function loadAllProgress() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      const map = new Map();
      for (const item of request.result) {
        map.set(item.vokabel_id, item);
      }
      resolve(map);
    };

    request.onerror = () => reject(request.error);
  });
}

export async function saveProgress(progressEntry) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(progressEntry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveBulkProgress(entries) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const entry of entries) {
      store.put(entry);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function initializeAllProgress(vocabList) {
  const today = todayStr();
  const entries = vocabList.map(v => ({
    vokabel_id: v.id,
    box: 1,
    letzte_wiederholung: today,
    naechste_wiederholung: today,
    richtig_gesamt: 0,
    falsch_gesamt: 0
  }));
  await saveBulkProgress(entries);
  const map = new Map();
  for (const entry of entries) {
    map.set(entry.vokabel_id, entry);
  }
  return map;
}

export async function resetProgress(vocabList, theme) {
  const today = todayStr();
  const toReset = theme
    ? vocabList.filter(v => v.thema === theme)
    : vocabList;

  const entries = toReset.map(v => ({
    vokabel_id: v.id,
    box: 1,
    letzte_wiederholung: today,
    naechste_wiederholung: today,
    richtig_gesamt: 0,
    falsch_gesamt: 0
  }));

  await saveBulkProgress(entries);
  return entries;
}

// --- Lerntage (für den Streak) ---

export function loadLearningDays() {
  try {
    return JSON.parse(localStorage.getItem(LEARNING_DAYS_KEY)) || [];
  } catch {
    return [];
  }
}

export function saveLearningDay() {
  const days = loadLearningDays();
  const today = todayStr();
  if (days.includes(today)) return;
  try {
    localStorage.setItem(LEARNING_DAYS_KEY, JSON.stringify([...days, today]));
  } catch {
    // Ohne localStorage zählt der Streak nur über die Vokabeln
  }
}

export function clearLearningDays() {
  try {
    localStorage.removeItem(LEARNING_DAYS_KEY);
  } catch {
    // nichts zu löschen
  }
}
