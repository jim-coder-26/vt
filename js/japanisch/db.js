// Speicher des Japanischkurses. Eigene Datenbank, damit der Englischkurs
// und sein Lernstand unberührt bleiben.

import { todayStr } from '../leitner.js';

const DB_NAME = 'vokabeltrainer-japanisch';
const DB_VERSION = 1;
const LESSONS = 'lektionen';
const PROGRESS = 'fortschritt';
const LEARNING_DAYS_KEY = 'vokabeltrainer-japanisch-lerntage';
const SETTINGS_KEY = 'vokabeltrainer-japanisch-einstellungen';

let db = null;

export function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(LESSONS, { keyPath: 'id' });
      request.result.createObjectStore(PROGRESS, { keyPath: 'id' });
    };
    request.onsuccess = () => {
      db = request.result;
      resolve();
    };
    request.onerror = () => reject(request.error);
  });
}

function getAll(storeName) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, 'readonly').objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Alles in einer Transaktion: Entweder wird alles gespeichert oder nichts
function write(storeName, action) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    action(tx.objectStore(storeName));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function loadLessons() {
  const lessons = await getAll(LESSONS);
  return lessons.sort((a, b) => a.reihenfolge - b.reihenfolge || a.titel.localeCompare(b.titel, 'de'));
}

// Gleiche Lektions-ID ersetzt den Inhalt, der Lernstand bleibt liegen
export function saveLessons(lessons) {
  return write(LESSONS, store => lessons.forEach(l => store.put(l)));
}

export async function loadProgress() {
  return new Map((await getAll(PROGRESS)).map(entry => [entry.id, entry]));
}

export function saveProgress(entry) {
  return write(PROGRESS, store => store.put(entry));
}

export function deleteProgress(ids) {
  return write(PROGRESS, store => ids.forEach(id => store.delete(id)));
}

// --- Lerntage und Einstellungen ---

function readLocal(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ohne localStorage gelten Einstellungen und Lerntage nur bis zum Schließen
  }
}

export const loadLearningDays = () => readLocal(LEARNING_DAYS_KEY, []);

export function saveLearningDay() {
  const days = loadLearningDays();
  const today = todayStr();
  if (!days.includes(today)) writeLocal(LEARNING_DAYS_KEY, [...days, today]);
}

export const loadSettings = () => ({
  lesson: '',
  direction: 'jp-de',
  showRomaji: false,
  ...readLocal(SETTINGS_KEY, {})
});

export const saveSettings = (settings) => writeLocal(SETTINGS_KEY, settings);
