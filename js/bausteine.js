// Silben-Bausteine: ein englisches Wort wird in Teile zerlegt, die man in der
// richtigen Reihenfolge antippt. Die Trennung steht in data/silben.json. Wörter,
// die dort fehlen, trennt splitByRule (für die Übung genau genug).

import { shuffle } from './tippen.js';

const MAX_SYLLABLES = 7;
const MIN_TILES = 6;
const VOWELS = 'aeiouy';
// Diese Buchstabenfolgen beginnen eine Silbe und werden nicht getrennt
const ONSETS = new Set([
  'bl', 'br', 'ch', 'cl', 'cr', 'dr', 'fl', 'fr', 'gl', 'gr', 'ph', 'pl', 'pr',
  'qu', 'sh', 'sl', 'sm', 'sn', 'sp', 'st', 'sw', 'th', 'tr', 'tw', 'wh', 'wr'
]);

export function splitByRule(word) {
  const lower = word.toLowerCase();
  const isVowel = (i) => VOWELS.includes(lower[i]) && !(lower[i] === 'u' && lower[i - 1] === 'q');

  // Vokalgruppen suchen
  const groups = [];
  for (let i = 0; i < lower.length; i++) {
    if (!isVowel(i) || (i === 0 && lower[i] === 'y')) continue;
    const last = groups[groups.length - 1];
    if (last && last.end === i - 1) last.end = i;
    else groups.push({ start: i, end: i });
  }

  // Stummes e zählt nicht: am Wortende (aber -le nach Konsonant: ta-ble), in -ed und -es
  const last = groups[groups.length - 1];
  const silentE = groups.length > 1 && last.start === last.end
    && /(e|[^aeioutd]ed|[^aeiouscgxzh]es)$/.test(lower) && !/[^aeiouy]le$/.test(lower);
  if (silentE) groups.pop();

  const cuts = [];
  for (let g = 1; g < groups.length; g++) {
    const from = groups[g - 1].end + 1;
    const to = groups[g].start;
    const consonants = lower.slice(from, to);
    let onset = consonants.length > 1 ? 1 : consonants.length;
    if (ONSETS.has(consonants.slice(-2))) onset = 2;
    if (/[^aeiouy]le$/.test(lower) && g === groups.length - 1) onset = 2;
    cuts.push(to - onset);
  }

  return [0, ...cuts].map((cut, i) => word.slice(cut, cuts[i] ?? word.length));
}

const splitWords = (text) => text.split(/[\s,-]+/).filter(Boolean);

function splitWord(word, syllables) {
  const known = syllables[word.toLowerCase()];
  if (!known) return splitByRule(word);

  // Groß- und Kleinschreibung des Wortes behalten
  let position = 0;
  return known.split('·').map(part => {
    position += part.length;
    return word.slice(position - part.length, position);
  });
}

// "to" und Artikel werden vorgegeben, abgefragt wird nur der Rest
function splitAnswer(answer, syllables) {
  const [, prefix, rest] = answer.match(/^((?:to|the|an|a) (?=.))?(.*)$/i);
  const words = splitWords(rest);
  let parts = words.flatMap(word => splitWord(word, syllables));
  let kind = 'silben';

  if (parts.length > MAX_SYLLABLES) {
    parts = words;
    kind = 'woerter';
  } else if (parts.length === 1) {
    parts = [...parts[0]];
    kind = 'buchstaben';
  }
  return { prefix: (prefix || '').trim(), parts, kind, wordCount: words.length };
}

function pickDistractors(parts, kind, pool) {
  const used = new Set(parts.map(part => part.toLowerCase()));
  const count = kind === 'buchstaben' ? 2 : Math.min(4, Math.max(2, MIN_TILES - parts.length));

  if (kind === 'buchstaben') {
    return shuffle([...'aeiourstnlmpcd'].filter(letter => !used.has(letter))).slice(0, count);
  }

  // Ähnliche Bausteine sind die besseren Ablenker
  const similarity = (candidate) => Math.max(...parts.map(part => {
    const a = part.toLowerCase();
    return (candidate[0] === a[0] ? 2 : 0)
      + (candidate.slice(-2) === a.slice(-2) ? 2 : 0)
      + (Math.abs(candidate.length - a.length) <= 1 ? 1 : 0);
  }));
  const ranked = shuffle([...new Set(pool)].filter(c => c.length > 1 && !used.has(c)))
    .map(text => ({ text, score: similarity(text) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, count * 4);
  return shuffle(ranked).slice(0, count).map(({ text }) => text);
}

// Bausteine aller Wörter, aus denen die falschen gewählt werden
export function buildPools(answers, syllables) {
  const words = answers.flatMap(answer => splitWords(answer.toLowerCase()));
  return {
    silben: [...new Set(words.flatMap(word => splitWord(word, syllables)))],
    woerter: [...new Set(words)]
  };
}

export function createPuzzle(answer, syllables, pools) {
  const { prefix, parts, kind, wordCount } = splitAnswer(answer, syllables);
  const distractors = pickDistractors(parts, kind, pools[kind] || []);

  let tiles;
  do {
    tiles = shuffle([...parts, ...distractors]);
  } while (tiles.slice(0, parts.length).join('') === parts.join(''));

  return { answer, prefix, parts, kind, wordCount, tiles, chosen: [] };
}

const compact = (text) => text.toLowerCase().replace(/^(to|the|an|a) (?=.)/, '').replace(/[^a-z0-9]/g, '');

export function getBuiltText(puzzle) {
  return puzzle.chosen.map(index => puzzle.tiles[index]).join(puzzle.kind === 'woerter' ? ' ' : '');
}

// Ergebnis: 'correct', 'close' (richtige Bausteine, falsche Reihenfolge) oder 'wrong'
export function checkPuzzle(puzzle, acceptedAnswers = [puzzle.answer]) {
  const chosenTiles = puzzle.chosen.map(index => puzzle.tiles[index]);
  const accepted = [...acceptedAnswers.map(compact), compact(puzzle.parts.join(''))];
  if (accepted.includes(compact(chosenTiles.join('')))) return 'correct';

  const sorted = (list) => [...list].sort().join('|').toLowerCase();
  return sorted(chosenTiles) === sorted(puzzle.parts) ? 'close' : 'wrong';
}
