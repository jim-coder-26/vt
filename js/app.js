// Vokabeltrainer PWA - Haupt-App

import {
  initDB, loadAllProgress, saveProgress, saveBulkProgress,
  createProgressEntry, resetProgress,
  loadLearningDays, saveLearningDay, clearLearningDays
} from './db.js';
import {
  getDueVocabulary, getDueCount, processAnswer,
  getBoxDistribution, getLearnedCount, getStreak,
  getStatistics, getThemeStatistics, getDailyRecommendation,
  checkMilestone
} from './leitner.js';
import { reconcileProgress } from './lernstand.js';
import { generateQuestion } from './quiz.js';
import {
  getTypingCounts, getTypingRound, getAcceptedAnswers,
  checkTypedAnswer, applyTypingResult, getTypingStatistics
} from './tippen.js';
import { buildPools, createPuzzle, checkPuzzle, getBuiltText } from './bausteine.js';
import {
  isSpeechSupported, startListening, stopListening, checkSpokenAnswer
} from './sprechen.js';
import {
  getGapCounts, getGapRound, getGapOptions, getGapStatistics, parseSentence, isBuildStage
} from './luecken.js';
import { loadGapProgress, saveGapProgress, deleteGapProgress } from './db-luecken.js';
import {
  renderPracticeButtons, renderPracticeScreen, renderPuzzle, renderSpeaking,
  renderGapSelection, renderGapScreen, renderGapOptions, renderGapFeedback
} from './ui-ueben.js';
import {
  renderMainMenu, renderThemeSelection, renderLearningScreen,
  renderFeedback, renderTypingForm, renderTypingFeedback,
  renderSessionComplete, renderProgressDashboard,
  renderResetDialog, renderConfirmDialog, renderLoading
} from './ui.js';

// App State
let allVocab = [];
let progressMap = new Map();
let session = null;
let syllables = {};
let tilePools = { silben: [], woerter: [] };
let gapSentences = [];
let gapProgress = new Map();
let useDictation = !isSpeechSupported(); // Handytastatur statt Spracherkennung
let todayStats = { correct: 0, wrong: 0 };
let pendingResetTheme = null;

const app = document.getElementById('app');

// --- Initialisierung ---

async function init() {
  app.innerHTML = renderLoading();

  try {
    await initDB();

    const response = await fetch('data/vokabeln.json');
    allVocab = await response.json();

    progressMap = await loadAllProgress();

    const { progress, changed } = reconcileProgress(allVocab, progressMap, createProgressEntry);
    progressMap = progress;
    if (changed.length > 0) await saveBulkProgress(changed);

    await loadPracticeData();

    showMainMenu();
  } catch (err) {
    app.innerHTML = `
      <div class="screen error-screen">
        <h2>Fehler beim Laden</h2>
        <p>${err.message}</p>
        <button class="btn btn-primary" onclick="location.reload()">Neu laden</button>
      </div>
    `;
  }
}

// Fehlt hier etwas, laufen die übrigen Übungen trotzdem
async function loadPracticeData() {
  const loadJson = async (url, fallback) => {
    try {
      const response = await fetch(url);
      return response.ok ? await response.json() : fallback;
    } catch {
      return fallback;
    }
  };
  [syllables, gapSentences] = await Promise.all([
    loadJson('data/silben.json', {}),
    loadJson('data/luecken.json', [])
  ]);
  tilePools = buildPools(allVocab.map(v => v.englisch), syllables);
  try {
    gapProgress = await loadGapProgress();
  } catch {
    gapSentences = []; // ohne Speicher keine Lückensätze
  }
}

// --- Screen Navigation ---

function showMainMenu() {
  stopListening();
  session = null;
  const stats = getStatistics(allVocab, progressMap);
  const dueCount = getDueCount(allVocab, progressMap);
  const streak = getStreak(progressMap, loadLearningDays());
  const recommendation = getDailyRecommendation(dueCount);
  if (stats.gelernt === stats.total) {
    recommendation.recommendation = 'Alle Vokabeln gelernt! Übe sie jetzt aktiv.';
  }
  const typingCounts = getTypingCounts(allVocab, progressMap);
  app.innerHTML = renderMainMenu(stats, dueCount, streak, recommendation, typingCounts,
    renderPracticeButtons(gapSentences.length > 0));
}

function showThemeSelection() {
  const themes = ['', 'Business', 'Alltag', 'Reisen'].map(value => ({
    label: value || 'Alle Themen',
    value,
    dueCount: getDueCount(allVocab, progressMap, value),
    typing: getTypingCounts(allVocab, progressMap, value)
  }));
  app.innerHTML = renderThemeSelection(themes, renderPracticeButtons(false));
}

function startLearning(theme) {
  const themeOrNull = theme || null;
  const dueVocab = getDueVocabulary(allVocab, progressMap, themeOrNull);

  if (dueVocab.length === 0) {
    showNoVocabMessage();
    return;
  }

  // Shuffle due vocabulary
  for (let i = dueVocab.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [dueVocab[i], dueVocab[j]] = [dueVocab[j], dueVocab[i]];
  }

  session = {
    queue: dueVocab,
    currentIndex: 0,
    stats: { correct: 0, wrong: 0 },
    currentQuestion: null
  };

  showQuestion();
}

function startPractice(theme, method) {
  const queue = getTypingRound(allVocab, progressMap, theme);

  if (queue.length === 0) {
    showNoVocabMessage();
    return;
  }

  session = {
    mode: 'practice',
    method,
    theme,
    queue,
    currentIndex: 0,
    stats: { correct: 0, wrong: 0 },
    typing: null
  };

  showQuestion();
}

function showNoVocabMessage() {
  app.innerHTML = `
    <div class="screen no-vocab">
      <div class="no-vocab-icon">🎉</div>
      <h2>Keine Vokabeln fällig</h2>
      <p>Herzlichen Glückwunsch! Alle Vokabeln sind heute gelernt.</p>
      <p>Komm morgen wieder zurück!</p>
      <button class="btn btn-primary" data-action="back-to-menu">Zum Hauptmenü</button>
    </div>
  `;
}

function showQuestion() {
  if (!session || session.currentIndex >= session.queue.length) {
    showSessionComplete();
    return;
  }

  const vocab = session.queue[session.currentIndex];

  if (session.mode === 'practice') {
    session.typing = { answered: false, retried: false, previous: null, heard: '' };
    session.puzzle = null;
    showPracticeInput();
    return;
  }
  if (session.mode === 'gaps') {
    showGapQuestion();
    return;
  }

  const questionData = generateQuestion(vocab, allVocab);
  session.currentQuestion = questionData;

  app.innerHTML = renderLearningScreen(
    vocab,
    questionData,
    session.currentIndex,
    session.queue.length
  );
}

async function handleAnswer(selectedIndex) {
  if (!session || !session.currentQuestion) return;

  const vocab = session.queue[session.currentIndex];
  const isCorrect = selectedIndex === session.currentQuestion.correctIndex;
  const correctAnswer = session.currentQuestion.answers[session.currentQuestion.correctIndex];

  // Update stats
  if (isCorrect) {
    session.stats.correct++;
    todayStats.correct++;
  } else {
    session.stats.wrong++;
    todayStats.wrong++;
  }

  // Milestone check
  const previousLearned = getLearnedCount(progressMap);

  // Process in Leitner system
  const updated = processAnswer(vocab.id, isCorrect, progressMap);
  if (updated) {
    await saveProgress(updated);
    saveLearningDay();
  }

  // Check milestone
  const currentLearned = getLearnedCount(progressMap);
  const milestoneMsg = checkMilestone(previousLearned, currentLearned);

  app.innerHTML = renderFeedback(
    isCorrect,
    correctAnswer,
    selectedIndex,
    vocab,
    milestoneMsg
  );
}

// --- Aktiv üben (Bausteine, Sprechen, Eintippen) ---

function showPracticeInput(retryInput = null) {
  const vocab = session.queue[session.currentIndex];
  let content;

  if (session.method === 'bausteine') {
    session.puzzle = session.puzzle || createPuzzle(vocab.englisch, syllables, tilePools);
    content = renderPuzzle(session.puzzle);
  } else if (session.method === 'sprechen' && !useDictation) {
    content = renderSpeaking('idle');
  } else {
    const note = session.method === 'sprechen'
      ? 'Tippe auf das Mikrofon deiner Handytastatur und sag das Wort. Die Tastatur muss auf Englisch stehen.'
      : '';
    content = renderTypingForm(retryInput, note);
  }

  app.innerHTML = renderPracticeScreen(
    vocab, session.currentIndex, session.queue.length, session.method, content
  );

  const field = document.querySelector('.typing-input');
  if (field) {
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }
}

function switchMethod(method) {
  if (!session || !session.typing || session.typing.answered) return;
  stopListening();
  useDictation = !isSpeechSupported(); // Spracherkennung nach einem Fehler neu versuchen
  session.method = method;
  showPracticeInput();
}

// Nur den Eingabebereich neu zeichnen, damit der Bildschirm ruhig bleibt
function updatePracticeInput(html) {
  const area = document.querySelector('[data-practice-input]');
  if (area) area.innerHTML = html;
}

function updatePuzzle(hint) {
  updatePracticeInput(renderPuzzle(
    session.puzzle, hint, session.mode === 'gaps' ? 'gap-unknown' : 'typing-unknown'
  ));
}

function changeTiles(change) {
  if (!session || !session.puzzle) return;
  change(session.puzzle.chosen);
  updatePuzzle();
}

function checkTiles() {
  if (!session || !session.puzzle) return;
  const { puzzle } = session;
  const isGap = session.mode === 'gaps';
  const accepted = isGap
    ? [puzzle.answer]
    : getAcceptedAnswers(session.queue[session.currentIndex], allVocab);
  const result = checkPuzzle(puzzle, accepted);

  // Richtige Bausteine in falscher Reihenfolge: ein zweiter Versuch
  if (result === 'close' && !puzzle.retried) {
    puzzle.retried = true;
    updatePuzzle('Fast! Die Bausteine stimmen, nur die Reihenfolge noch nicht.');
    return;
  }

  const built = getBuiltText(puzzle);
  if (isGap) finishGapAnswer(result === 'correct', built);
  else finishPracticeAnswer(result === 'correct', built, false);
}

// --- Sprechen ---

const SPEECH_MESSAGES = {
  'no-speech': 'Ich habe nichts gehört. Versuch es noch einmal.',
  network: 'Die Spracherkennung braucht Internet. Du kannst auch auf Bausteine wechseln.'
};

function speak() {
  if (!session || !session.typing || session.typing.answered) return;
  const { typing } = session;
  const vocab = session.queue[session.currentIndex];
  updatePracticeInput(renderSpeaking('starting'));

  startListening({
    onStart: () => updatePracticeInput(renderSpeaking('listening', 'Sprich jetzt.')),
    onResult: (alternatives) => {
      if (checkSpokenAnswer(alternatives, getAcceptedAnswers(vocab, allVocab))) {
        finishPracticeAnswer(true, alternatives[0]);
        return;
      }
      // Die Erkennung kann sich irren, deshalb zählt das noch nicht als falsch
      typing.heard = alternatives[0] || '';
      updatePracticeInput(renderSpeaking(
        'idle', typing.heard ? 'Das passt noch nicht.' : SPEECH_MESSAGES['no-speech'], typing.heard
      ));
    },
    onError: (code) => {
      if (code === 'aborted') {
        updatePracticeInput(renderSpeaking('idle'));
      } else if (SPEECH_MESSAGES[code]) {
        updatePracticeInput(renderSpeaking('idle', SPEECH_MESSAGES[code]));
      } else {
        // Mikrofon gesperrt oder Erkennung nicht verfügbar
        dictateWithKeyboard();
      }
    }
  });
}

function dictateWithKeyboard() {
  stopListening();
  useDictation = true;
  showPracticeInput();
}

async function handleTypedAnswer(input) {
  if (!session || !session.typing || session.typing.answered) return;

  const { typing } = session;
  const vocab = session.queue[session.currentIndex];
  const accepted = getAcceptedAnswers(vocab, allVocab);
  const result = checkTypedAnswer(input, accepted);

  // Bei einem Tippfehler gibt es einen zweiten Versuch
  if (result === 'close' && !typing.retried) {
    typing.retried = true;
    showPracticeInput(input);
    return;
  }

  await finishPracticeAnswer(result === 'correct', input);
}

async function finishPracticeAnswer(isCorrect, input, canOverride = true) {
  const { typing } = session;
  if (typing.answered) return;
  stopListening();
  typing.answered = true;

  const vocab = session.queue[session.currentIndex];
  const accepted = getAcceptedAnswers(vocab, allVocab);
  const progress = progressMap.get(vocab.id);
  typing.previous = progress.tippen;
  progress.tippen = applyTypingResult(typing.previous, isCorrect);

  const key = isCorrect ? 'correct' : 'wrong';
  session.stats[key]++;
  todayStats[key]++;

  app.innerHTML = renderTypingFeedback(isCorrect, input, accepted, vocab, canOverride);

  await saveProgress(progress);
  saveLearningDay();
}

// Falsch gewertete Antwort nachträglich als richtig zählen
async function overrideTypedAnswer() {
  if (!session || !session.typing || !session.typing.answered) return;

  const progress = progressMap.get(session.queue[session.currentIndex].id);
  progress.tippen = applyTypingResult(session.typing.previous, true);

  for (const stats of [session.stats, todayStats]) {
    stats.wrong--;
    stats.correct++;
  }

  nextQuestion();
  await saveProgress(progress);
}

// --- Lückensätze ---

function showGapSelection() {
  const themes = [['Business', 'Beruf'], ['Reisen', 'Reisen'], ['', 'Gemischt']];
  app.innerHTML = renderGapSelection(themes.map(([value, label]) => ({
    value, label, counts: getGapCounts(gapSentences, gapProgress, value)
  })));
}

function startGaps(theme) {
  const queue = getGapRound(gapSentences, gapProgress, theme);
  if (queue.length === 0) {
    showNoVocabMessage();
    return;
  }
  session = { mode: 'gaps', theme, queue, currentIndex: 0, stats: { correct: 0, wrong: 0 } };
  showQuestion();
}

function showGapQuestion() {
  const sentence = session.queue[session.currentIndex];
  const parts = parseSentence(sentence);
  session.gapAnswered = false;
  session.puzzle = null;
  session.options = null;

  let content;
  if (isBuildStage(gapProgress.get(sentence.id))) {
    session.puzzle = createPuzzle(parts.answer, syllables, tilePools);
    content = renderPuzzle(session.puzzle, '', 'gap-unknown');
  } else {
    session.options = getGapOptions(sentence);
    content = renderGapOptions(session.options);
  }
  app.innerHTML = renderGapScreen(
    sentence, parts, session.currentIndex, session.queue.length, content
  );
}

async function finishGapAnswer(isCorrect, input) {
  if (!session || session.mode !== 'gaps' || session.gapAnswered) return;
  session.gapAnswered = true;

  const sentence = session.queue[session.currentIndex];
  const entry = { id: sentence.id, ...applyTypingResult(gapProgress.get(sentence.id), isCorrect) };
  gapProgress.set(sentence.id, entry);

  const key = isCorrect ? 'correct' : 'wrong';
  session.stats[key]++;
  todayStats[key]++;

  app.innerHTML = renderGapFeedback(isCorrect, input, sentence, parseSentence(sentence));

  await saveGapProgress(entry);
  saveLearningDay();
}

function handleGapOption(index) {
  if (!session || !session.options) return;
  const chosen = session.options[index];
  const { answer } = parseSentence(session.queue[session.currentIndex]);
  finishGapAnswer(chosen === answer, chosen);
}

// --- Ablauf ---

function nextQuestion() {
  if (!session) return;
  session.currentIndex++;
  if (session.currentIndex < session.queue.length) {
    showQuestion();
  } else {
    showSessionComplete();
  }
}

function showSessionComplete() {
  stopListening();
  if (!session) {
    showMainMenu();
    return;
  }
  const canRepeat =
    (session.mode === 'practice' && getTypingRound(allVocab, progressMap, session.theme).length > 0)
    || (session.mode === 'gaps' && getGapRound(gapSentences, gapProgress, session.theme).length > 0);
  app.innerHTML = renderSessionComplete(session.stats.correct, session.stats.wrong, canRepeat);
}

function showProgressDashboard() {
  const stats = getStatistics(allVocab, progressMap);
  const boxDist = getBoxDistribution(progressMap);
  const streak = getStreak(progressMap, loadLearningDays());
  const themeStats = getThemeStatistics(allVocab, progressMap);
  const typingStats = getTypingStatistics(progressMap);
  const gapStats = getGapStatistics(gapSentences, gapProgress);
  app.innerHTML = renderProgressDashboard(
    stats, boxDist, streak, todayStats, themeStats, typingStats, gapStats
  );
}

function showResetDialog() {
  app.innerHTML = renderResetDialog();
}

function showResetConfirm(theme) {
  pendingResetTheme = theme;
  const themeText = theme || 'den GESAMTEN Fortschritt';
  const msg = `Möchtest du wirklich ${themeText} zurücksetzen?<br><br>Alle Lernfortschritte gehen verloren!`;
  app.innerHTML += renderConfirmDialog(msg, 'confirm-reset', 'cancel-reset');
}

async function executeReset() {
  const resetEntries = await resetProgress(allVocab, pendingResetTheme);

  // Update local progressMap
  for (const entry of resetEntries) {
    progressMap.set(entry.vokabel_id, entry);
  }

  const gapIds = gapSentences
    .filter(({ thema }) => !pendingResetTheme || thema === pendingResetTheme)
    .map(({ id }) => id);
  await deleteGapProgress(gapIds);
  for (const id of gapIds) gapProgress.delete(id);

  if (!pendingResetTheme) clearLearningDays();

  pendingResetTheme = null;
  showMainMenu();
}

// --- Event Delegation ---

app.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;

  const action = btn.dataset.action;

  switch (action) {
    case 'start-learning':
      startLearning('');
      break;
    case 'show-themes':
      showThemeSelection();
      break;
    case 'start-theme-learning': {
      const checked = document.querySelector('input[name="theme"]:checked');
      const theme = checked ? checked.value : '';
      startLearning(theme);
      break;
    }
    case 'start-practice': {
      // Auf der Themenseite gilt das gewählte Thema, im Hauptmenü alle
      const checked = document.querySelector('input[name="theme"]:checked');
      startPractice(checked ? checked.value : '', btn.dataset.method);
      break;
    }
    case 'repeat-typing':
      if (session && session.mode === 'gaps') startGaps(session.theme);
      else if (session) startPractice(session.theme, session.method);
      break;
    case 'switch-method':
      switchMethod(btn.dataset.method);
      break;
    case 'add-tile':
      changeTiles(chosen => chosen.push(parseInt(btn.dataset.index)));
      break;
    case 'remove-tile':
      changeTiles(chosen => chosen.splice(parseInt(btn.dataset.position), 1));
      break;
    case 'check-puzzle':
      checkTiles();
      break;
    case 'speak':
      speak();
      break;
    case 'speak-reveal':
      finishPracticeAnswer(false, session.typing.heard);
      break;
    case 'speak-keyboard':
      dictateWithKeyboard();
      break;
    case 'show-gaps':
      showGapSelection();
      break;
    case 'start-gaps':
      startGaps(btn.dataset.theme);
      break;
    case 'gap-answer':
      handleGapOption(parseInt(btn.dataset.index));
      break;
    case 'gap-unknown':
      finishGapAnswer(false, '');
      break;
    case 'typing-unknown':
      handleTypedAnswer('');
      break;
    case 'typing-override':
      overrideTypedAnswer();
      break;
    case 'answer':
      handleAnswer(parseInt(btn.dataset.index));
      break;
    case 'next-question':
      nextQuestion();
      break;
    case 'end-session':
      showSessionComplete();
      break;
    case 'show-progress':
      showProgressDashboard();
      break;
    case 'show-reset':
      showResetDialog();
      break;
    case 'reset-theme':
      showResetConfirm(btn.dataset.theme);
      break;
    case 'reset-all':
      showResetConfirm(null);
      break;
    case 'confirm-reset':
      executeReset();
      break;
    case 'cancel-reset': {
      const overlay = document.querySelector('.confirm-overlay');
      if (overlay) overlay.remove();
      break;
    }
    case 'back-to-menu':
      showMainMenu();
      break;
  }
});

app.addEventListener('submit', (e) => {
  if (e.target.dataset.form !== 'typing') return;
  e.preventDefault();
  const input = e.target.elements.answer.value.trim();
  if (input) handleTypedAnswer(input);
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  // Learning screen: 1-4 for answers
  if (session && session.currentQuestion) {
    const answerBtns = document.querySelectorAll('[data-action="answer"]');
    if (answerBtns.length > 0) {
      const num = parseInt(e.key);
      if (num >= 1 && num <= 4) {
        handleAnswer(num - 1);
        return;
      }
    }
  }

  // Lückensätze: 1-4
  if (session && session.options && !session.gapAnswered && /^[1-4]$/.test(e.key)) {
    handleGapOption(parseInt(e.key) - 1);
    return;
  }

  // Enter for "Weiter"
  // (gedrückt gehaltene Taste ignorieren; fokussierte Buttons reagieren selbst)
  if (e.key === 'Enter' && !e.repeat && !e.target.closest('button')) {
    const nextBtn = document.querySelector('[data-action="next-question"]');
    if (nextBtn) {
      e.preventDefault(); // sonst löst Enter auch das neue Eingabefeld aus
      nextQuestion();
      return;
    }
  }

  // Escape for end session
  if (e.key === 'Escape' && session) {
    showSessionComplete();
  }
});

// --- Start ---
init();
