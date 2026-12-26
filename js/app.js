// Vokabeltrainer PWA - Haupt-App

import {
  initDB, loadAllProgress, saveProgress, initializeAllProgress, resetProgress,
  loadLearningDays, saveLearningDay, clearLearningDays
} from './db.js';
import {
  getDueVocabulary, getDueCount, processAnswer,
  getBoxDistribution, getLearnedCount, getStreak,
  getStatistics, getThemeStatistics, getDailyRecommendation,
  checkMilestone
} from './leitner.js';
import { generateQuestion } from './quiz.js';
import {
  getTypingCounts, getTypingRound, getAcceptedAnswers,
  checkTypedAnswer, applyTypingResult, getTypingStatistics
} from './tippen.js';
import {
  renderMainMenu, renderThemeSelection, renderLearningScreen,
  renderFeedback, renderTypingScreen, renderTypingFeedback,
  renderSessionComplete, renderProgressDashboard,
  renderResetDialog, renderConfirmDialog, renderLoading
} from './ui.js';

// App State
let allVocab = [];
let progressMap = new Map();
let session = null;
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

    if (progressMap.size === 0) {
      progressMap = await initializeAllProgress(allVocab);
    }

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

// --- Screen Navigation ---

function showMainMenu() {
  session = null;
  const stats = getStatistics(allVocab, progressMap);
  const dueCount = getDueCount(allVocab, progressMap);
  const streak = getStreak(progressMap, loadLearningDays());
  const recommendation = getDailyRecommendation(dueCount);
  if (stats.gelernt === stats.total) {
    recommendation.recommendation = 'Alle Vokabeln gelernt! Übe sie jetzt aktiv mit Eintippen.';
  }
  const typingCounts = getTypingCounts(allVocab, progressMap);
  app.innerHTML = renderMainMenu(stats, dueCount, streak, recommendation, typingCounts);
}

function showThemeSelection() {
  const themes = ['', 'Business', 'Alltag', 'Reisen'].map(value => ({
    label: value || 'Alle Themen',
    value,
    dueCount: getDueCount(allVocab, progressMap, value),
    typing: getTypingCounts(allVocab, progressMap, value)
  }));
  app.innerHTML = renderThemeSelection(themes);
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

function startTyping(theme) {
  const queue = getTypingRound(allVocab, progressMap, theme);

  if (queue.length === 0) {
    showNoVocabMessage();
    return;
  }

  session = {
    mode: 'typing',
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

  if (session.mode === 'typing') {
    session.typing = { answered: false, retried: false, previous: null };
    showTypingInput();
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

// --- Eintippen ---

function showTypingInput(retryInput = null) {
  app.innerHTML = renderTypingScreen(
    session.queue[session.currentIndex],
    session.currentIndex,
    session.queue.length,
    retryInput
  );
  const field = document.querySelector('.typing-input');
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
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
    showTypingInput(input);
    return;
  }

  typing.answered = true;
  const isCorrect = result === 'correct';
  const progress = progressMap.get(vocab.id);
  typing.previous = progress.tippen;
  progress.tippen = applyTypingResult(typing.previous, isCorrect);

  const key = isCorrect ? 'correct' : 'wrong';
  session.stats[key]++;
  todayStats[key]++;

  app.innerHTML = renderTypingFeedback(isCorrect, input, accepted, vocab);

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
  if (!session) {
    showMainMenu();
    return;
  }
  const canRepeatTyping = session.mode === 'typing'
    && getTypingRound(allVocab, progressMap, session.theme).length > 0;
  app.innerHTML = renderSessionComplete(session.stats.correct, session.stats.wrong, canRepeatTyping);
}

function showProgressDashboard() {
  const stats = getStatistics(allVocab, progressMap);
  const boxDist = getBoxDistribution(progressMap);
  const streak = getStreak(progressMap, loadLearningDays());
  const themeStats = getThemeStatistics(allVocab, progressMap);
  const typingStats = getTypingStatistics(progressMap);
  app.innerHTML = renderProgressDashboard(stats, boxDist, streak, todayStats, themeStats, typingStats);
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
    case 'start-typing':
      startTyping('');
      break;
    case 'start-theme-typing': {
      const checked = document.querySelector('input[name="theme"]:checked');
      startTyping(checked ? checked.value : '');
      break;
    }
    case 'repeat-typing':
      startTyping(session ? session.theme : '');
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
