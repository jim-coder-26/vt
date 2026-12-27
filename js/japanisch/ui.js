// Screens des Japanischkurses. Alle Texte aus Importdateien werden maskiert.

import { escapeHtml } from '../ui.js';
import { PHASE_INTERVALS } from './phasen.js';

const PHASE_COLORS = {
  1: '#FF6B6B', 2: '#FFA500', 3: '#FFD700', 4: '#C5E86C', 5: '#90EE90', 6: '#4CAF50'
};

const phaseLabel = (phase) => {
  const days = PHASE_INTERVALS[phase];
  return `Phase ${phase} (${days === 0 ? 'heute' : days === 1 ? '1 Tag' : `${days} Tage`})`;
};

function renderJapanese(vocab, { showKana, showRomaji }) {
  return `
    <div class="jp-word" lang="ja">${escapeHtml(vocab.kanji || vocab.kana)}</div>
    ${vocab.kanji && showKana ? `<div class="jp-kana" lang="ja">${escapeHtml(vocab.kana)}</div>` : ''}
    ${showRomaji ? `<div class="jp-romaji">${escapeHtml(vocab.umschrift)}</div>` : ''}
  `;
}

function renderGerman(vocab) {
  return `
    <div class="question-word">${escapeHtml(vocab.deutsch)}</div>
    ${vocab.hinweis ? `<div class="card-hint">${escapeHtml(vocab.hinweis)}</div>` : ''}
  `;
}

function renderProgressBar(current, total) {
  return `
    <div class="progress-section">
      <div class="progress-text">${current + 1} / ${total}</div>
      <div class="progress-bar">
        <div class="progress-fill" style="width: ${Math.round(current / total * 100)}%"></div>
      </div>
    </div>
  `;
}

function renderSelect(name, label, options, selected) {
  return `
    <label class="setting">${label}
      <select data-setting="${name}">
        ${options.map(([value, text]) => `
          <option value="${escapeHtml(value)}" ${value === selected ? 'selected' : ''}>${escapeHtml(text)}</option>
        `).join('')}
      </select>
    </label>
  `;
}

function renderFileButton(label, className) {
  return `
    <label>
      <input class="file-input" type="file" data-import>
      <span class="btn ${className}">${label}</span>
    </label>
  `;
}

export function renderWelcome(needsInstall, error) {
  return `
    <div class="screen">
      <h1 class="app-title">Vokabeltrainer</h1>
      <div class="subtitle">Deutsch – Japanisch</div>
      ${needsInstall ? `
        <div class="notice">
          <strong>Zuerst zum Home-Bildschirm hinzufügen:</strong>
          Tippe in Safari auf „Teilen“ und dann auf „Zum Home-Bildschirm“. Öffne die App
          von dort und importiere erst dann. Safari und die App auf dem Home-Bildschirm
          haben getrennte Speicher.
        </div>` : ''}
      <p class="info-text">Noch sind keine Vokabeln da. Speichere die Importdatei auf dem
        Gerät und wähle sie hier aus.</p>
      ${error ? `<div class="notice error" role="alert">${escapeHtml(error)}</div>` : ''}
      ${renderFileButton('Lektionen importieren', needsInstall ? 'btn-secondary' : 'btn-primary btn-large')}
    </div>
  `;
}

export function renderMainMenu({ lessons, settings, cards, typing, learned, total, streak }) {
  const row = (label, value) => `
    <div class="stat-row"><span>${label}</span><span class="stat-value">${value}</span></div>
  `;
  return `
    <div class="screen main-menu">
      <h1 class="app-title">Vokabeltrainer</h1>
      <div class="subtitle">Deutsch – Japanisch</div>

      <div class="settings">
        ${renderSelect('lesson', 'Lektion', [['', 'Alle Lektionen'], ...lessons.map(l => [l.id, l.titel])], settings.lesson)}
        ${renderSelect('direction', 'Kartenrichtung', [
          ['jp-de', 'Japanisch → Deutsch'], ['de-jp', 'Deutsch → Japanisch']
        ], settings.direction)}
      </div>

      <div class="stats-card">
        ${row('Karteikarten', `${cards.due} fällig, ${cards.fresh} neu`)}
        ${row('Tippen', `${typing.due} fällig, ${typing.fresh} neu`)}
        ${row('Karten in Phase 6', `${learned}/${total}`)}
        ${row('Streak', `${streak} ${streak === 1 ? 'Tag' : 'Tage'}`)}
      </div>

      <div class="menu-buttons">
        <button class="btn btn-primary btn-large" data-action="start-cards">Karteikarten</button>
        <button class="btn btn-primary btn-large" data-action="start-typing">Tippen</button>
        <button class="btn btn-secondary" data-action="show-progress">Fortschritt anzeigen</button>
        <button class="btn btn-secondary" data-action="show-lessons">Vokabeln und Import</button>
      </div>
    </div>
  `;
}

export function renderNothingDue(exerciseName) {
  return `
    <div class="screen no-vocab">
      <h2>Keine Vokabeln fällig</h2>
      <p>${exerciseName}: Für diese Auswahl ist heute alles erledigt.</p>
      <button class="btn btn-primary" data-action="back-to-menu">Zum Hauptmenü</button>
    </div>
  `;
}

export function renderCard(vocab, current, total, { revealed, settings }) {
  const japaneseFirst = settings.direction === 'jp-de';
  const japanese = renderJapanese(vocab, { showKana: revealed || !japaneseFirst || settings.showRomaji, showRomaji: settings.showRomaji });
  const german = renderGerman(vocab);
  const [front, back] = japaneseFirst ? [japanese, german] : [german, japanese];

  return `
    <div class="screen learning-screen">
      ${renderProgressBar(current, total)}

      <div class="question-card">
        ${front}
        ${revealed ? `<div class="card-answer">${back}</div>` : ''}
      </div>

      ${revealed ? `
        <div class="btn-pair">
          <button class="btn btn-danger" data-action="card-wrong">Nicht gewusst</button>
          <button class="btn btn-primary" data-action="card-correct">Gewusst</button>
        </div>
      ` : '<button class="btn btn-primary btn-large" data-action="reveal">Aufdecken</button>'}

      ${japaneseFirst || revealed ? `
        <button class="btn btn-secondary" data-action="toggle-romaji">
          Umschrift ${settings.showRomaji ? 'ausblenden' : 'einblenden'}
        </button>` : ''}
      <button class="btn btn-text" data-action="end-session">Session beenden</button>
    </div>
  `;
}

const RETRY_HINTS = {
  vowel: 'Fast richtig! Achte auf kurze und lange Vokale.',
  close: 'Fast richtig! Prüfe die Schreibweise.'
};

export function renderTyping(vocab, current, total, retry = null) {
  return `
    <div class="screen learning-screen">
      ${renderProgressBar(current, total)}

      <div class="question-card">
        ${renderGerman(vocab)}
        ${vocab.gruppe ? `<div class="question-meta">${escapeHtml(vocab.gruppe)}</div>` : ''}
      </div>

      <form class="typing-form" data-form="typing">
        ${retry ? `<div class="typing-hint" role="status">${RETRY_HINTS[retry.result]}</div>` : ''}
        <input class="typing-input" name="answer" type="text"
          aria-label="Japanische Übersetzung" placeholder="Kana oder Umschrift"
          value="${retry ? escapeHtml(retry.input) : ''}"
          autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done">
        <button type="submit" class="btn btn-primary btn-large">Prüfen</button>
        <button type="button" class="btn btn-secondary" data-action="typing-unknown">Weiß ich nicht</button>
      </form>

      <button class="btn btn-text" data-action="end-session">Session beenden</button>
    </div>
  `;
}

export function renderTypingFeedback(isCorrect, input, vocab) {
  return `
    <div class="screen feedback-screen">
      <div class="feedback-badge ${isCorrect ? 'correct' : 'wrong'}">
        <span class="feedback-icon">${isCorrect ? '✓' : '✗'}</span>
        <span class="feedback-text">${isCorrect ? 'Richtig!' : 'Noch nicht'}</span>
      </div>

      ${!isCorrect && input ? `
        <div class="correct-answer-display">
          <span class="answer-label">Deine Antwort:</span>
          <span class="typed-answer">${escapeHtml(input)}</span>
        </div>` : ''}

      <div class="question-card">
        ${renderJapanese(vocab, { showKana: true, showRomaji: true })}
        <div class="card-answer">${renderGerman(vocab)}</div>
      </div>

      <button class="btn btn-primary btn-large" data-action="next-question">Weiter</button>
      ${!isCorrect && input ? '<button class="btn btn-secondary" data-action="typing-override">Meine Antwort stimmt auch</button>' : ''}
    </div>
  `;
}

export function renderProgress(title, exercises) {
  const sections = exercises.map(({ name, stats }) => {
    const max = Math.max(...Object.values(stats.phases), 1);
    return `
      <div class="dashboard-section">
        <h3>${name}</h3>
        <div class="box-distribution">
          ${Object.entries(stats.phases).map(([phase, count]) => `
            <div class="box-row">
              <span class="box-label">${phaseLabel(phase)}</span>
              <div class="box-bar-bg">
                <div class="box-bar-fill" style="width: ${Math.round(count / max * 100)}%; background: ${PHASE_COLORS[phase]}"></div>
              </div>
              <span class="box-count">${count}</span>
            </div>
          `).join('')}
          <div class="theme-detail">Geübt: ${stats.practiced}/${stats.total} | Erfolgsquote: ${stats.rate}%</div>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="screen progress-dashboard">
      <h2>Lernfortschritt</h2>
      <div class="info-text">${escapeHtml(title)}</div>
      ${sections}
      <button class="btn btn-primary" data-action="back-to-menu">Zurück zum Hauptmenü</button>
      <button class="btn btn-danger-outline" data-action="reset">Fortschritt zurücksetzen</button>
    </div>
  `;
}

export function renderLessons(lessons, { summary, error } = {}) {
  const lists = lessons.map(lesson => {
    let group = '';
    const rows = lesson.vokabeln.map(vocab => {
      const heading = vocab.gruppe && vocab.gruppe !== group
        ? `<h4 class="word-group">${escapeHtml(vocab.gruppe)}</h4>` : '';
      group = vocab.gruppe;
      return `${heading}
        <div class="word-row">
          <div>
            <span lang="ja">${escapeHtml(vocab.kanji || vocab.kana)}</span>
            ${vocab.kanji ? `<small lang="ja">${escapeHtml(vocab.kana)}</small>` : ''}
            <small>${escapeHtml(vocab.umschrift)}</small>
          </div>
          <div>${escapeHtml(vocab.deutsch)}${vocab.hinweis ? `<small>${escapeHtml(vocab.hinweis)}</small>` : ''}</div>
        </div>`;
    }).join('');
    return `
      <details class="word-list">
        <summary>${escapeHtml(lesson.titel)} (${lesson.vokabeln.length})</summary>
        ${rows}
      </details>
    `;
  }).join('');

  return `
    <div class="screen progress-dashboard">
      <h2>Vokabeln und Import</h2>
      ${summary ? `
        <div class="notice success" role="status">
          Import fertig: ${summary.added} neu, ${summary.changed} geändert, ${summary.unchanged} unverändert.
          Dein Lernstand bleibt erhalten.
        </div>` : ''}
      ${error ? `<div class="notice error" role="alert">${escapeHtml(error)}</div>` : ''}
      ${lists}
      ${renderFileButton('Lektionen importieren', 'btn-secondary')}
      <button class="btn btn-primary" data-action="back-to-menu">Zurück zum Hauptmenü</button>
    </div>
  `;
}
