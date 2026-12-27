// Aktives Üben: englische Übersetzung schreiben, bauen oder sprechen.
// Der Stand liegt als Feld "tippen" im Fortschrittseintrag der Vokabel und ist
// unabhängig von der Multiple-Choice-Box. So lassen sich auch gelernte Wörter üben.

import { BOX_INTERVALS, todayStr, addDays } from './leitner.js';

export const ROUND_SIZE = 20;

export function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const wordKey = (vocab) => `${vocab.deutsch}|${vocab.wortart}`;

// --- Auswahl der Wörter ---

function splitVocabulary(allVocab, progressMap, theme) {
  const today = todayStr();
  const due = [];
  const fresh = [];

  for (const vocab of allVocab) {
    if (theme && vocab.thema !== theme) continue;
    const typing = progressMap.get(vocab.id)?.tippen;
    if (!typing) {
      fresh.push(vocab);
    } else if (typing.box < 5 && typing.naechste <= today) {
      due.push(vocab);
    }
  }
  return { due, fresh };
}

export function getTypingCounts(allVocab, progressMap, theme) {
  const { due, fresh } = splitVocabulary(allVocab, progressMap, theme);
  return { due: due.length, fresh: fresh.length };
}

// Zuerst fällige Wiederholungen, dann neue Wörter (die am besten gelernten zuerst)
export function getTypingRound(allVocab, progressMap, theme) {
  const { due, fresh } = splitVocabulary(allVocab, progressMap, theme);
  const box = (vocab) => progressMap.get(vocab.id)?.box || 1;
  const candidates = [
    ...shuffle(due),
    ...shuffle(fresh).sort((a, b) => box(b) - box(a))
  ];

  // Manche Wörter stehen mehrfach in der Liste: pro Runde nur einmal abfragen
  const seen = new Set();
  const round = [];
  for (const vocab of candidates) {
    if (round.length >= ROUND_SIZE) break;
    if (seen.has(wordKey(vocab))) continue;
    seen.add(wordKey(vocab));
    round.push(vocab);
  }
  return shuffle(round);
}

// --- Prüfung der Eingabe ---

function normalize(text) {
  return text
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[-–]/g, ' ')
    .replace(/[.,!?;:"]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(to|the|an|a) (?=.)/, '');
}

export function editDistance(a, b) {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    previous = current;
  }
  return previous[b.length];
}

// Alle Übersetzungen, die die Liste für dasselbe deutsche Wort kennt
export function getAcceptedAnswers(vocab, allVocab) {
  const others = allVocab
    .filter(v => wordKey(v) === wordKey(vocab))
    .map(v => v.englisch);
  return [...new Set([vocab.englisch, ...others])];
}

// Ergebnis: 'correct', 'close' (vermutlich Tippfehler) oder 'wrong'
export function checkTypedAnswer(input, acceptedAnswers) {
  const typed = normalize(input);
  if (!typed) return 'wrong';

  const accepted = acceptedAnswers.map(normalize);
  if (accepted.includes(typed)) return 'correct';

  const isClose = accepted.some(answer => {
    const allowed = answer.length >= 8 ? 2 : answer.length >= 4 ? 1 : 0;
    return editDistance(typed, answer) <= allowed;
  });
  return isClose ? 'close' : 'wrong';
}

// --- Fortschritt ---

export function applyTypingResult(previous, isCorrect) {
  const today = todayStr();
  const old = previous || { box: 1, richtig: 0, falsch: 0 };
  const box = isCorrect ? Math.min(old.box + 1, 5) : 1;

  return {
    box,
    letzte: today,
    naechste: addDays(today, BOX_INTERVALS[box] ?? 36500),
    richtig: old.richtig + (isCorrect ? 1 : 0),
    falsch: old.falsch + (isCorrect ? 0 : 1)
  };
}

export function getTypingStatistics(progressMap) {
  const boxes = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let practiced = 0;
  let correct = 0;
  let wrong = 0;

  for (const { tippen } of progressMap.values()) {
    if (!tippen) continue;
    practiced++;
    boxes[tippen.box]++;
    correct += tippen.richtig;
    wrong += tippen.falsch;
  }

  const answers = correct + wrong;
  return {
    boxes,
    practiced,
    correct,
    wrong,
    rate: answers > 0 ? Math.round(correct / answers * 1000) / 10 : 0
  };
}
