// UI-Rendering für Silben-Bausteine, Sprechen und Lückensätze

import { escapeHtml, renderSessionProgress } from './ui.js';

const METHODS = {
  bausteine: 'Bausteine',
  sprechen: 'Sprechen',
  eintippen: 'Eintippen'
};

const TILE_LABELS = {
  silben: 'Silben',
  woerter: 'Wörter',
  buchstaben: 'Buchstaben'
};

export function renderPracticeButtons(withGaps) {
  return `
    <div class="practice-grid">
      <button class="btn btn-secondary" data-action="start-practice" data-method="bausteine">Silben-Bausteine</button>
      <button class="btn btn-secondary" data-action="start-practice" data-method="sprechen">Sprechen</button>
      <button class="btn btn-secondary" data-action="start-practice" data-method="eintippen">Eintippen</button>
      ${withGaps ? '<button class="btn btn-secondary" data-action="show-gaps">Lückensätze</button>' : ''}
    </div>
  `;
}

// Vokabel mit umschaltbarer Antwortart; content ist der Eingabebereich
export function renderPracticeScreen(vocab, current, total, method, content) {
  const tabs = Object.entries(METHODS).map(([key, label]) => `
    <button class="method-tab" data-action="switch-method" data-method="${key}"
      aria-pressed="${key === method}">${label}</button>
  `).join('');

  return `
    <div class="screen learning-screen">
      ${renderSessionProgress(current, total)}

      <div class="question-card">
        <div class="question-word">${vocab.deutsch}</div>
        <div class="question-meta">${vocab.wortart}</div>
        <div class="question-example">${vocab.beispielsatz_de}</div>
      </div>

      <div class="method-tabs" role="group" aria-label="Antwortart">${tabs}</div>

      <div class="practice-input" data-practice-input>${content}</div>

      <button class="btn btn-text" data-action="end-session">Session beenden</button>
    </div>
  `;
}

export function renderPuzzle(puzzle, hint = '', unknownAction = 'typing-unknown') {
  const chosen = puzzle.chosen.map((tile, position) => `
    <button class="tile tile-chosen" data-action="remove-tile" data-position="${position}"
      aria-label="${escapeHtml(puzzle.tiles[tile])} entfernen">${escapeHtml(puzzle.tiles[tile])}</button>
  `).join('');

  const tiles = puzzle.tiles.map((text, index) => `
    <button class="tile" data-action="add-tile" data-index="${index}"
      ${puzzle.chosen.includes(index) ? 'disabled' : ''}>${escapeHtml(text)}</button>
  `).join('');

  const words = puzzle.wordCount > 1 ? `, ${puzzle.wordCount} Wörter` : '';
  const placeholder = `<span class="tiles-placeholder">${TILE_LABELS[puzzle.kind]} antippen${words}</span>`;

  return `
    ${hint ? `<div class="typing-hint" role="status">${hint}</div>` : ''}
    <div class="tiles-answer">
      ${puzzle.prefix ? `<span class="tiles-prefix">${escapeHtml(puzzle.prefix)}</span>` : ''}
      ${chosen || placeholder}
    </div>
    <div class="tiles">${tiles}</div>
    <button class="btn btn-primary btn-large" data-action="check-puzzle"
      ${puzzle.chosen.length ? '' : 'disabled'}>Prüfen</button>
    <button class="btn btn-secondary" data-action="${unknownAction}">Weiß ich nicht</button>
  `;
}

// state: 'idle', 'starting' oder 'listening'
export function renderSpeaking(state, message = '', heard = '') {
  const labels = {
    idle: heard ? 'Nochmal sprechen' : 'Sprechen',
    starting: 'Mikrofon startet …',
    listening: 'Ich höre zu …'
  };

  return `
    <div class="speak-status" role="status">
      ${heard ? `<div>Verstanden: <strong>${escapeHtml(heard)}</strong></div>` : ''}
      <div>${message || 'Tippe auf den Knopf und sag das englische Wort.'}</div>
    </div>
    <button class="btn btn-primary btn-large btn-speak ${state === 'listening' ? 'listening' : ''}"
      data-action="speak" ${state === 'idle' ? '' : 'disabled'}>${labels[state]}</button>
    <button class="btn btn-secondary" data-action="speak-reveal">${heard ? 'Auflösen' : 'Weiß ich nicht'}</button>
    <button class="btn btn-text" data-action="speak-keyboard">Klappt nicht? Mit der Handytastatur diktieren</button>
    <p class="speak-note">Zur Erkennung kann dein Browser die Aufnahme an seinen Anbieter schicken, etwa Google oder Apple.</p>
  `;
}

// --- Lückensätze ---

export function renderGapSelection(themes) {
  const rows = themes.map(({ value, label, counts }) => `
    <button class="btn btn-secondary gap-theme" data-action="start-gaps" data-theme="${value}">
      <span>${label}</span>
      <span class="theme-due">${counts.due} fällig, ${counts.fresh} neu</span>
    </button>
  `).join('');

  return `
    <div class="screen">
      <h2>Lückensätze</h2>
      <p class="gap-intro">Setze das passende Wort ein. Sätze, die schon sitzen, baust du später selbst aus Bausteinen.</p>
      <div class="button-row">${rows}</div>
      <button class="btn btn-text" data-action="back-to-menu">Zurück</button>
    </div>
  `;
}

export function renderGapScreen(sentence, parts, current, total, content) {
  return `
    <div class="screen learning-screen">
      ${renderSessionProgress(current, total)}

      <div class="question-card">
        <div class="gap-sentence" lang="en">${escapeHtml(parts.before)}<span class="gap" role="img" aria-label="Lücke"></span>${escapeHtml(parts.after)}</div>
        <div class="question-example">${escapeHtml(sentence.deutsch)}</div>
      </div>

      <div class="practice-input" data-practice-input>${content}</div>

      <button class="btn btn-text" data-action="end-session">Session beenden</button>
    </div>
  `;
}

export function renderGapOptions(options) {
  return options.map((option, i) => `
    <button class="btn btn-answer" data-action="gap-answer" data-index="${i}">${i + 1}. ${escapeHtml(option)}</button>
  `).join('');
}

export function renderGapFeedback(isCorrect, input, sentence, parts) {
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
        <div class="gap-sentence" lang="en">${escapeHtml(parts.before)}<strong class="gap-solution">${escapeHtml(parts.answer)}</strong>${escapeHtml(parts.after)}</div>
        <div class="question-example">${escapeHtml(sentence.deutsch)}</div>
      </div>

      <div class="example-card">${escapeHtml(sentence.hinweis)}</div>

      <button class="btn btn-primary btn-large" data-action="next-question">Weiter</button>
    </div>
  `;
}
