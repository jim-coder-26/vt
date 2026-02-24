// UI-Rendering - Alle Screens des Vokabeltrainers

const BOX_LABELS = {
  1: 'Box 1 (täglich)',
  2: 'Box 2 (2 Tage)',
  3: 'Box 3 (wöchentlich)',
  4: 'Box 4 (monatlich)',
  5: 'Box 5 (gelernt)'
};

const BOX_COLORS = {
  1: '#FF6B6B',
  2: '#FFA500',
  3: '#FFD700',
  4: '#90EE90',
  5: '#4CAF50'
};

const THEME_COLORS = {
  Business: '#2196F3',
  Alltag: '#FF9800',
  Reisen: '#4CAF50'
};

export function renderMainMenu(stats, dueCount, streak, recommendation) {
  return `
    <div class="screen main-menu">
      <h1 class="app-title">Vokabeltrainer B2</h1>
      <div class="subtitle">Deutsch – Englisch</div>

      <div class="stats-card">
        <div class="stat-row">
          <span>Heute fällig</span>
          <span class="stat-value accent">${dueCount}</span>
        </div>
        <div class="stat-row">
          <span>Lernziel</span>
          <span class="stat-value">${recommendation.goal}/Tag</span>
        </div>
        <div class="stat-row">
          <span>Gelernt</span>
          <span class="stat-value">${stats.gelernt}/${stats.total} (${stats.prozentGelernt}%)</span>
        </div>
        <div class="stat-row">
          <span>Streak</span>
          <span class="stat-value">${streak} ${streak === 1 ? 'Tag' : 'Tage'}</span>
        </div>
        <div class="recommendation">${recommendation.recommendation}</div>
      </div>

      <div class="menu-buttons">
        <button class="btn btn-primary btn-large" data-action="start-learning">Lernen starten</button>
        <button class="btn btn-secondary" data-action="show-themes">Thema wählen</button>
        <button class="btn btn-secondary" data-action="show-progress">Fortschritt anzeigen</button>
        <button class="btn btn-danger-outline" data-action="show-reset">Fortschritt zurücksetzen</button>
      </div>
    </div>
  `;
}

export function renderThemeSelection(themes) {
  const themeRows = themes.map(t => `
    <label class="theme-option">
      <input type="radio" name="theme" value="${t.value}" ${t.value === '' ? 'checked' : ''}>
      <div class="theme-card">
        <span class="theme-name">${t.label}</span>
        <span class="theme-due">${t.dueCount} fällig</span>
      </div>
    </label>
  `).join('');

  return `
    <div class="screen theme-selection">
      <h2>Thema wählen</h2>
      <div class="theme-list">
        ${themeRows}
      </div>
      <div class="button-row">
        <button class="btn btn-primary" data-action="start-theme-learning">Lernen starten</button>
        <button class="btn btn-secondary" data-action="back-to-menu">Zurück</button>
      </div>
    </div>
  `;
}

export function renderLearningScreen(vocab, questionData, current, total) {
  const progressPercent = total > 0 ? Math.round(current / total * 100) : 0;

  const answerButtons = questionData.answers.map((answer, i) => `
    <button class="btn btn-answer" data-action="answer" data-index="${i}">
      ${i + 1}. ${answer}
    </button>
  `).join('');

  return `
    <div class="screen learning-screen">
      <div class="progress-section">
        <div class="progress-text">${current + 1} / ${total}</div>
        <div class="progress-bar">
          <div class="progress-fill" style="width: ${progressPercent}%"></div>
        </div>
      </div>

      <div class="question-card">
        <div class="question-word">${questionData.question}</div>
        <div class="question-meta">${vocab.wortart}</div>
      </div>

      <div class="answers">
        ${answerButtons}
      </div>

      <button class="btn btn-text" data-action="end-session">Session beenden</button>
    </div>
  `;
}

export function renderFeedback(isCorrect, correctAnswer, selectedIndex, vocab, milestoneMsg) {
  const feedbackClass = isCorrect ? 'correct' : 'wrong';
  const feedbackIcon = isCorrect ? '✓' : '✗';
  const feedbackText = isCorrect ? 'Richtig!' : 'Falsch';

  const milestoneHtml = milestoneMsg ? `
    <div class="milestone-card">
      <div class="milestone-title">MEILENSTEIN ERREICHT!</div>
      <div class="milestone-text">${milestoneMsg}</div>
    </div>
  ` : '';

  return `
    <div class="screen feedback-screen">
      <div class="feedback-badge ${feedbackClass}">
        <span class="feedback-icon">${feedbackIcon}</span>
        <span class="feedback-text">${feedbackText}</span>
      </div>

      <div class="correct-answer-display">
        <span class="answer-label">Richtige Antwort:</span>
        <span class="answer-word">${correctAnswer}</span>
      </div>

      <div class="example-card">
        <div class="example-de">${vocab.beispielsatz_de}</div>
        <div class="example-en">${vocab.beispielsatz_en}</div>
      </div>

      ${milestoneHtml}

      <button class="btn btn-primary btn-large" data-action="next-question">Weiter</button>
    </div>
  `;
}

export function renderSessionComplete(correct, wrong) {
  const total = correct + wrong;
  const percentage = total > 0 ? Math.round(correct / total * 1000) / 10 : 0;

  let performanceClass = '';
  let performanceText = '';
  if (percentage >= 80) {
    performanceClass = 'excellent';
    performanceText = 'Ausgezeichnet!';
  } else if (percentage >= 60) {
    performanceClass = 'good';
    performanceText = 'Gut gemacht!';
  } else {
    performanceClass = 'keep-going';
    performanceText = 'Weiter üben!';
  }

  return `
    <div class="screen session-complete">
      <h2>Session abgeschlossen!</h2>

      <div class="result-card ${performanceClass}">
        <div class="result-percentage">${percentage}%</div>
        <div class="result-label">${performanceText}</div>
      </div>

      <div class="stats-card">
        <div class="stat-row">
          <span>Richtig</span>
          <span class="stat-value correct-text">${correct}</span>
        </div>
        <div class="stat-row">
          <span>Falsch</span>
          <span class="stat-value wrong-text">${wrong}</span>
        </div>
        <div class="stat-row">
          <span>Gesamt</span>
          <span class="stat-value">${total}</span>
        </div>
      </div>

      <button class="btn btn-primary btn-large" data-action="back-to-menu">Zum Hauptmenü</button>
    </div>
  `;
}

export function renderProgressDashboard(stats, boxDist, streak, todayStats, themeStats) {
  const maxBox = Math.max(...Object.values(boxDist), 1);

  const boxBars = [1, 2, 3, 4, 5].map(box => {
    const count = boxDist[box] || 0;
    const pct = Math.round(count / maxBox * 100);
    return `
      <div class="box-row">
        <span class="box-label">${BOX_LABELS[box]}</span>
        <div class="box-bar-bg">
          <div class="box-bar-fill" style="width: ${pct}%; background: ${BOX_COLORS[box]}"></div>
        </div>
        <span class="box-count">${count}</span>
      </div>
    `;
  }).join('');

  const todayTotal = todayStats.correct + todayStats.wrong;
  const todayRate = todayTotal > 0
    ? Math.round(todayStats.correct / todayTotal * 1000) / 10
    : 0;

  const themeSections = Object.entries(themeStats).map(([theme, ts]) => `
    <div class="theme-stats-section">
      <h4 style="color: ${THEME_COLORS[theme] || '#fff'}">${theme}</h4>
      <div class="theme-detail">Gelernt: ${ts.gelernt}/${ts.total} (${ts.prozentGelernt}%)</div>
      <div class="theme-detail">Erfolgsquote: ${ts.erfolgsquote}%</div>
      <div class="theme-detail">Richtig: ${ts.totalRichtig} | Falsch: ${ts.totalFalsch}</div>
      <div class="theme-boxes">
        ${[1,2,3,4,5].map(b => `<span class="mini-box" style="background:${BOX_COLORS[b]}">B${b}: ${ts.boxVerteilung[b]}</span>`).join('')}
      </div>
    </div>
  `).join('');

  return `
    <div class="screen progress-dashboard">
      <h2>Lernfortschritt</h2>

      <div class="dashboard-section">
        <h3>Box-Verteilung</h3>
        <div class="box-distribution">
          ${boxBars}
        </div>
      </div>

      <div class="dashboard-section">
        <h3>Heutige Leistung</h3>
        <div class="stats-card">
          <div class="stat-row">
            <span>Richtig heute</span>
            <span class="stat-value correct-text">${todayStats.correct}</span>
          </div>
          <div class="stat-row">
            <span>Falsch heute</span>
            <span class="stat-value wrong-text">${todayStats.wrong}</span>
          </div>
          <div class="stat-row">
            <span>Beantwortet</span>
            <span class="stat-value">${todayTotal}</span>
          </div>
          <div class="stat-row">
            <span>Erfolgsquote</span>
            <span class="stat-value">${todayRate}%</span>
          </div>
        </div>
      </div>

      <div class="dashboard-section">
        <h3>Gesamtstatistik</h3>
        <div class="stats-card">
          <div class="stat-row">
            <span>Gelernt</span>
            <span class="stat-value">${stats.gelernt}/${stats.total} (${stats.prozentGelernt}%)</span>
          </div>
          <div class="stat-row">
            <span>Erfolgsquote</span>
            <span class="stat-value">${stats.erfolgsquote}%</span>
          </div>
          <div class="stat-row">
            <span>Richtig gesamt</span>
            <span class="stat-value">${stats.totalRichtig}</span>
          </div>
          <div class="stat-row">
            <span>Falsch gesamt</span>
            <span class="stat-value">${stats.totalFalsch}</span>
          </div>
          <div class="stat-row">
            <span>Streak</span>
            <span class="stat-value">${streak} ${streak === 1 ? 'Tag' : 'Tage'}</span>
          </div>
        </div>
      </div>

      <div class="dashboard-section">
        <h3>Nach Themen</h3>
        ${themeSections}
      </div>

      <button class="btn btn-primary" data-action="back-to-menu">Zurück zum Hauptmenü</button>
    </div>
  `;
}

export function renderResetDialog() {
  return `
    <div class="screen reset-dialog">
      <h2>Fortschritt zurücksetzen</h2>
      <p class="warning-text">Achtung: Diese Aktion kann nicht rückgängig gemacht werden!</p>

      <div class="reset-buttons">
        <button class="btn btn-warning" data-action="reset-theme" data-theme="Business">Business zurücksetzen</button>
        <button class="btn btn-warning" data-action="reset-theme" data-theme="Alltag">Alltag zurücksetzen</button>
        <button class="btn btn-warning" data-action="reset-theme" data-theme="Reisen">Reisen zurücksetzen</button>
        <button class="btn btn-danger" data-action="reset-all">ALLES zurücksetzen</button>
      </div>

      <button class="btn btn-secondary" data-action="back-to-menu">Zurück zum Hauptmenü</button>
    </div>
  `;
}

export function renderConfirmDialog(message, confirmAction, cancelAction) {
  return `
    <div class="confirm-overlay" data-action="confirm-cancel">
      <div class="confirm-dialog">
        <p>${message}</p>
        <div class="confirm-buttons">
          <button class="btn btn-danger" data-action="${confirmAction}">Ja, zurücksetzen</button>
          <button class="btn btn-secondary" data-action="${cancelAction}">Abbrechen</button>
        </div>
      </div>
    </div>
  `;
}

export function renderLoading() {
  return `
    <div class="screen loading-screen">
      <div class="spinner"></div>
      <p>Vokabeln werden geladen...</p>
    </div>
  `;
}
