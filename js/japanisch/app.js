// Japanischkurs - Ablauf und Ereignisse

import { getStreak } from '../leitner.js';
import { renderConfirmDialog, renderLoading, renderSessionComplete, escapeHtml } from '../ui.js';
import {
  initDB, loadLessons, saveLessons, loadProgress, saveProgress, deleteProgress,
  loadLearningDays, saveLearningDay, loadSettings, saveSettings
} from './db.js';
import { parseImport, summarizeImport } from './import.js';
import { getCounts, getRound, applyResult, getStatistics } from './phasen.js';
import { checkJapanese } from './schrift.js';
import {
  renderWelcome, renderMainMenu, renderNothingDue, renderCard, renderTyping,
  renderTypingFeedback, renderProgress, renderLessons
} from './ui.js';

const EXERCISES = { karten: 'Karteikarten', tippen: 'Tippen' };

let lessons = [];
let progressMap = new Map();
let settings = loadSettings();
let session = null;

const app = document.getElementById('app');

async function init() {
  app.innerHTML = renderLoading();
  try {
    await initDB();
    lessons = await loadLessons();
    progressMap = await loadProgress();
    showMainMenu();
  } catch (err) {
    app.innerHTML = `
      <div class="screen error-screen">
        <h2>Fehler beim Laden</h2>
        <p>${escapeHtml(String(err?.message || err))}</p>
        <button class="btn btn-primary" onclick="location.reload()">Neu laden</button>
      </div>
    `;
  }
}

// --- Auswahl ---

const allVocab = () => lessons.flatMap(l => l.vokabeln);
const selectedLesson = () => lessons.find(l => l.id === settings.lesson);
const selectedVocab = () => selectedLesson()?.vokabeln || allVocab();
const selectionTitle = () => selectedLesson()?.titel || 'Alle Lektionen';

function changeSetting(name, value) {
  settings = { ...settings, [name]: value };
  saveSettings(settings);
}

// --- Menü, Fortschritt, Vokabeln ---

// navigator.standalone gibt es nur auf iPhone und iPad; false bedeutet: in Safari geöffnet
const needsInstall = () => navigator.standalone === false;

function showMainMenu() {
  session = null;
  if (lessons.length === 0) {
    app.innerHTML = renderWelcome(needsInstall());
    return;
  }
  const vocab = selectedVocab();
  const cardStats = getStatistics(vocab, progressMap, 'karten');
  app.innerHTML = renderMainMenu({
    lessons,
    settings,
    cards: getCounts(vocab, progressMap, 'karten'),
    typing: getCounts(vocab, progressMap, 'tippen'),
    learned: cardStats.learned,
    total: cardStats.total,
    streak: getStreak(new Map(), loadLearningDays())
  });
}

function showProgress() {
  const vocab = selectedVocab();
  app.innerHTML = renderProgress(selectionTitle(), Object.entries(EXERCISES).map(([key, name]) => ({
    name,
    stats: getStatistics(vocab, progressMap, key)
  })));
}

function showResetConfirm() {
  const message = `Fortschritt für „${escapeHtml(selectionTitle())}“ wirklich zurücksetzen?<br><br>`
    + 'Karteikarten und Tippen beginnen dann von vorn. Die Vokabeln bleiben erhalten.';
  app.insertAdjacentHTML('beforeend', renderConfirmDialog(message, 'confirm-reset', 'cancel-reset'));
}

async function executeReset() {
  const ids = selectedVocab().map(v => v.id);
  await deleteProgress(ids);
  ids.forEach(id => progressMap.delete(id));
  showMainMenu();
}

async function importFile(file) {
  try {
    const imported = parseImport(await file.text());
    const summary = summarizeImport(imported, allVocab());
    await saveLessons(imported);
    lessons = await loadLessons();
    // Bittet den Browser, die Daten nicht von sich aus zu löschen
    navigator.storage?.persist?.().catch(() => {});
    app.innerHTML = renderLessons(lessons, { summary });
  } catch (err) {
    const error = err?.message || 'Der Import hat nicht geklappt.';
    app.innerHTML = lessons.length === 0
      ? renderWelcome(needsInstall(), error)
      : renderLessons(lessons, { error });
  }
  window.scrollTo(0, 0);
}

// --- Üben ---

function startSession(exercise) {
  const queue = getRound(selectedVocab(), progressMap, exercise);
  if (queue.length === 0) {
    session = null;
    app.innerHTML = renderNothingDue(EXERCISES[exercise]);
    return;
  }
  session = { exercise, queue, currentIndex: 0, stats: { correct: 0, wrong: 0 } };
  showQuestion();
}

const currentVocab = () => session.queue[session.currentIndex];

function showQuestion() {
  session.answered = false;
  session.revealed = false;
  session.retried = false;
  if (session.exercise === 'karten') showCard();
  else showTypingInput();
}

function showCard() {
  app.innerHTML = renderCard(currentVocab(), session.currentIndex, session.queue.length, {
    revealed: session.revealed,
    settings
  });
}

function showTypingInput(retry = null) {
  app.innerHTML = renderTyping(currentVocab(), session.currentIndex, session.queue.length, retry);
  const field = app.querySelector('.typing-input');
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
}

async function recordResult(isCorrect) {
  const { id } = currentVocab();
  const { exercise } = session;
  const entry = progressMap.get(id) || { id };
  session.answered = true;
  session.previous = entry[exercise];
  session.stats[isCorrect ? 'correct' : 'wrong']++;

  const updated = { ...entry, [exercise]: applyResult(entry[exercise], isCorrect) };
  progressMap.set(id, updated);
  saveLearningDay();
  await saveProgress(updated);
}

async function answerCard(isCorrect) {
  if (!session?.revealed || session.answered) return;
  const saved = recordResult(isCorrect);
  nextQuestion();
  await saved;
}

async function answerTyping(input) {
  if (session?.exercise !== 'tippen' || session.answered) return;
  const vocab = currentVocab();
  const result = checkJapanese(input, vocab, allVocab());

  // Bei einem Tippfehler gibt es einen zweiten Versuch
  if ((result === 'close' || result === 'vowel') && !session.retried) {
    session.retried = true;
    showTypingInput({ input, result });
    return;
  }

  const isCorrect = result === 'correct';
  const saved = recordResult(isCorrect);
  app.innerHTML = renderTypingFeedback(isCorrect, input, vocab);
  await saved;
}

// Falsch gewertete Antwort nachträglich als richtig zählen
async function overrideTyping() {
  if (session?.exercise !== 'tippen' || !session.answered) return;
  const { id } = currentVocab();
  const updated = { ...progressMap.get(id), tippen: applyResult(session.previous, true) };
  progressMap.set(id, updated);
  session.stats.wrong--;
  session.stats.correct++;
  nextQuestion();
  await saveProgress(updated);
}

function nextQuestion() {
  if (!session?.answered) return;
  session.currentIndex++;
  if (session.currentIndex < session.queue.length) showQuestion();
  else showSessionComplete();
}

function showSessionComplete() {
  const { correct, wrong } = session.stats;
  if (correct + wrong === 0) {
    showMainMenu();
    return;
  }
  const canRepeat = getRound(selectedVocab(), progressMap, session.exercise).length > 0;
  app.innerHTML = renderSessionComplete(correct, wrong, canRepeat);
}

// --- Ereignisse ---

const ACTIONS = {
  'start-cards': () => startSession('karten'),
  'start-typing': () => startSession('tippen'),
  'repeat-typing': () => startSession(session.exercise), // Knopf "Noch eine Runde"
  'reveal': () => {
    session.revealed = true;
    showCard();
  },
  'toggle-romaji': () => {
    changeSetting('showRomaji', !settings.showRomaji);
    showCard();
  },
  'card-correct': () => answerCard(true),
  'card-wrong': () => answerCard(false),
  'typing-unknown': () => answerTyping(''),
  'typing-override': overrideTyping,
  'next-question': nextQuestion,
  'end-session': showSessionComplete,
  'show-progress': showProgress,
  'show-lessons': () => { app.innerHTML = renderLessons(lessons); },
  'reset': showResetConfirm,
  'confirm-reset': executeReset,
  'cancel-reset': () => app.querySelector('.confirm-overlay')?.remove(),
  'back-to-menu': showMainMenu
};

app.addEventListener('click', (e) => {
  const action = e.target.closest('[data-action]')?.dataset.action;
  ACTIONS[action]?.();
});

app.addEventListener('change', (e) => {
  if (e.target.matches('[data-import]') && e.target.files[0]) {
    importFile(e.target.files[0]);
  } else if (e.target.dataset.setting) {
    changeSetting(e.target.dataset.setting, e.target.value);
    showMainMenu();
  }
});

app.addEventListener('submit', (e) => {
  if (e.target.dataset.form !== 'typing') return;
  e.preventDefault();
  const input = e.target.elements.answer.value.trim();
  if (input) answerTyping(input);
});

// Enter deckt auf oder geht weiter. Während der Kana-Umwandlung gehört Enter zur Tastatur.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.repeat || e.isComposing || e.target.closest('button, input, select, summary')) return;
  const button = app.querySelector('[data-action="reveal"], [data-action="next-question"]');
  if (button) {
    e.preventDefault();
    button.click();
  }
});

init();
