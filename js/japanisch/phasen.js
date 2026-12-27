// Lernen in sechs Phasen. Karteikarten und Tippen haben je einen eigenen Stand,
// weil Wiedererkennen und selbst Schreiben unterschiedlich schwer sind.

import { todayStr, addDays } from '../leitner.js';
import { shuffle } from '../tippen.js';

export const LAST_PHASE = 6;
export const ROUND_SIZE = 20;

// Tage bis zur nächsten Wiederholung, sobald ein Wort in der Phase ankommt.
// Phase 1 bleibt am selben Tag fällig, bis das Wort einmal gewusst wurde.
export const PHASE_INTERVALS = { 1: 0, 2: 1, 3: 3, 4: 9, 5: 29, 6: 90 };

function splitVocabulary(vocabList, progressMap, exercise) {
  const today = todayStr();
  const due = [];
  const fresh = [];

  for (const vocab of vocabList) {
    const state = progressMap.get(vocab.id)?.[exercise];
    if (!state) {
      fresh.push(vocab);
    } else if (state.naechste <= today) {
      due.push(vocab);
    }
  }
  return { due, fresh };
}

export function getCounts(vocabList, progressMap, exercise) {
  const { due, fresh } = splitVocabulary(vocabList, progressMap, exercise);
  return { due: due.length, fresh: fresh.length };
}

// Zuerst fällige Wiederholungen, dann neue Wörter in der Reihenfolge der Lektion
export function getRound(vocabList, progressMap, exercise) {
  const { due, fresh } = splitVocabulary(vocabList, progressMap, exercise);
  return shuffle([...shuffle(due), ...fresh].slice(0, ROUND_SIZE));
}

export function applyResult(previous, isCorrect) {
  const today = todayStr();
  const old = previous || { phase: 1, richtig: 0, falsch: 0 };
  const phase = isCorrect ? Math.min(old.phase + 1, LAST_PHASE) : 1;

  return {
    phase,
    letzte: today,
    naechste: addDays(today, PHASE_INTERVALS[phase]),
    richtig: old.richtig + (isCorrect ? 1 : 0),
    falsch: old.falsch + (isCorrect ? 0 : 1)
  };
}

export function getStatistics(vocabList, progressMap, exercise) {
  const phases = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  let practiced = 0;
  let correct = 0;
  let wrong = 0;

  for (const vocab of vocabList) {
    const state = progressMap.get(vocab.id)?.[exercise];
    if (!state) continue;
    practiced++;
    phases[state.phase]++;
    correct += state.richtig;
    wrong += state.falsch;
  }

  const answers = correct + wrong;
  return {
    phases,
    practiced,
    learned: phases[LAST_PHASE],
    total: vocabList.length,
    rate: answers > 0 ? Math.round(correct / answers * 1000) / 10 : 0
  };
}
