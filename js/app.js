// Vokabeltrainer PWA - Haupt-App

import { initDB, loadAllProgress, saveProgress, initializeAllProgress, resetProgress } from './db.js';
import {
  getDueVocabulary, getDueCount, processAnswer,
  getBoxDistribution, getLearnedCount, getStreak,
  getStatistics, getThemeStatistics, getDailyRecommendation,
  checkMilestone
} from './leitner.js';
import { generateQuestion } from './quiz.js';
import {
  renderMainMenu, renderThemeSelection, renderLearningScreen,
  renderFeedback, renderSessionComplete, renderProgressDashboard,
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
  const streak = getStreak(progressMap);
  const recommendation = getDailyRecommendation(dueCount);
  app.innerHTML = renderMainMenu(stats, dueCount, streak, recommendation);
}

function showThemeSelection() {
  const themes = [
    { label: 'Alle Themen', value: '', dueCount: getDueCount(allVocab, progressMap) },
    { label: 'Business', value: 'Business', dueCount: getDueCount(allVocab, progressMap, 'Business') },
    { label: 'Alltag', value: 'Alltag', dueCount: getDueCount(allVocab, progressMap, 'Alltag') },
    { label: 'Reisen', value: 'Reisen', dueCount: getDueCount(allVocab, progressMap, 'Reisen') }
  ];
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
  app.innerHTML = renderSessionComplete(session.stats.correct, session.stats.wrong);
}

function showProgressDashboard() {
  const stats = getStatistics(allVocab, progressMap);
  const boxDist = getBoxDistribution(progressMap);
  const streak = getStreak(progressMap);
  const themeStats = getThemeStatistics(allVocab, progressMap);
  app.innerHTML = renderProgressDashboard(stats, boxDist, streak, todayStats, themeStats);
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
  if (e.key === 'Enter') {
    const nextBtn = document.querySelector('[data-action="next-question"]');
    if (nextBtn) {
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
