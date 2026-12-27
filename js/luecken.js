// Lückensätze: Übungssätze mit einer Lücke aus data/luecken.json.
// Die Sätze sind unabhängig von der Vokabelliste und haben einen eigenen Stand.
// Zuerst wählt man aus vier Wörtern, ab Box 3 baut man die Antwort aus Bausteinen.

import { todayStr } from './leitner.js';
import { shuffle } from './tippen.js';

export const GAP_ROUND_SIZE = 10;
const BUILD_FROM_BOX = 3;

function splitSentences(sentences, progress, theme) {
  const today = todayStr();
  const due = [];
  const fresh = [];
  for (const sentence of sentences) {
    if (theme && sentence.thema !== theme) continue;
    const entry = progress.get(sentence.id);
    if (!entry) fresh.push(sentence);
    else if (entry.box < 5 && entry.naechste <= today) due.push(sentence);
  }
  return { due, fresh };
}

export function getGapCounts(sentences, progress, theme) {
  const { due, fresh } = splitSentences(sentences, progress, theme);
  return { due: due.length, fresh: fresh.length };
}

export function getGapRound(sentences, progress, theme) {
  const { due, fresh } = splitSentences(sentences, progress, theme);
  return shuffle([...shuffle(due), ...shuffle(fresh)].slice(0, GAP_ROUND_SIZE));
}

// "We need to [postpone] the meeting." wird in Anfang, Antwort und Ende zerlegt
export function parseSentence({ satz }) {
  const [, before, answer, after] = satz.match(/^(.*)\[(.+)\](.*)$/);
  return { before, answer, after };
}

export function isBuildStage(entry) {
  return (entry?.box || 1) >= BUILD_FROM_BOX;
}

export function getGapOptions(sentence) {
  return shuffle([parseSentence(sentence).answer, ...sentence.falsch]);
}

export function getGapStatistics(sentences, progress) {
  const boxes = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let practiced = 0;
  let correct = 0;
  let wrong = 0;
  for (const { id } of sentences) {
    const entry = progress.get(id);
    if (!entry) continue;
    practiced++;
    boxes[entry.box]++;
    correct += entry.richtig;
    wrong += entry.falsch;
  }
  const answers = correct + wrong;
  return {
    boxes,
    practiced,
    correct,
    wrong,
    total: sentences.length,
    rate: answers > 0 ? Math.round(correct / answers * 1000) / 10 : 0
  };
}
