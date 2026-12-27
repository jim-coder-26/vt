// Japanische Schreibweisen: Varianten auflösen, Kana umschreiben, Eingaben prüfen.
//
// Schreibweise in den Vokabeln (Felder kanji, kana, umschrift):
//   よん／し         mehrere richtige Antworten
//   おやすみ（なさい）  der Teil in Klammern darf fehlen
//   〜さん           Platzhalter, muss nicht getippt werden

import { editDistance } from '../tippen.js';

const ROWS = {
  '': 'あいうえお', k: 'かきくけこ', g: 'がぎぐげご', s: 'さしすせそ', z: 'ざじずぜぞ',
  t: 'たちつてと', d: 'だぢづでど', n: 'なにぬねの', h: 'はひふへほ', b: 'ばびぶべぼ',
  p: 'ぱぴぷぺぽ', m: 'まみむめも', r: 'らりるれろ'
};

const KANA = {
  や: 'ya', ゆ: 'yu', よ: 'yo', わ: 'wa', を: 'wo', ん: 'n', ゔ: 'vu',
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo', てぃ: 'ti', でぃ: 'di',
  うぃ: 'wi', うぇ: 'we', うぉ: 'wo', しぇ: 'she', じぇ: 'je', ちぇ: 'che'
};
for (const [consonant, row] of Object.entries(ROWS)) {
  [...row].forEach((kana, i) => { KANA[kana] = consonant + 'aiueo'[i]; });
}
Object.assign(KANA, { し: 'shi', じ: 'ji', ち: 'chi', ぢ: 'ji', つ: 'tsu', づ: 'zu', ふ: 'fu' });
for (const kana of 'きぎしじちぢにひびぴみり') {
  const stem = KANA[kana].slice(0, -1);
  const glide = /(sh|ch|j)$/.test(stem) ? '' : 'y';
  for (const [small, vowel] of [['ゃ', 'a'], ['ゅ', 'u'], ['ょ', 'o']]) {
    KANA[kana + small] = stem + glide + vowel;
  }
}

const VOWEL_KANA = { a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お' };

function stripMarks(text) {
  return text.normalize('NFKC').toLowerCase().replace(/[\s。、.,!?~〜・…'’‘`"「」]/g, '');
}

// Katakana als Hiragana, Längungsstrich als Vokal: コーヒー wird こおひい
function normalizeKana(text) {
  const hiragana = stripMarks(text)
    .replace(/[ァ-ヴ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  let result = '';
  for (const char of hiragana) {
    if (char === 'ー' && result) {
      result += VOWEL_KANA[kanaToRomaji(result).slice(-1)] || '';
    } else {
      result += char;
    }
  }
  return result;
}

function kanaToRomaji(hiragana) {
  let result = '';
  let doubled = false;
  for (let i = 0; i < hiragana.length; i++) {
    if (hiragana[i] === 'っ') {
      doubled = true;
      continue;
    }
    const pair = KANA[hiragana.slice(i, i + 2)];
    const syllable = pair || KANA[hiragana[i]] || hiragana[i];
    if (pair && hiragana[i + 1]) i++;
    result += (doubled ? syllable[0] : '') + syllable;
    doubled = false;
  }
  return result;
}

// Gängige Umschriften auf eine Form bringen: kōkō, koukou und kookoo sind gleich,
// ebenso si/shi, tu/tsu oder kombanwa/konbanwa
function normalizeRomaji(text) {
  return stripMarks(text)
    .normalize('NFD')
    .replace(/([aeiou])[\u0304\u0302]/g, '$1$1')
    .replace(/[^a-z]/g, '')
    .replace(/sy/g, 'sh')
    .replace(/ty/g, 'ch')
    .replace(/[zj]y/g, 'j')
    .replace(/si/g, 'shi')
    .replace(/ti/g, 'chi')
    .replace(/tu/g, 'tsu')
    .replace(/zi/g, 'ji')
    .replace(/(^|[^sc])hu/g, '$1fu')
    .replace(/tch/g, 'cch')
    .replace(/m(?=[bp])/g, 'n')
    .replace(/nn(?![aiueoy])/g, 'n')
    .replace(/ou/g, 'oo')
    .replace(/ei/g, 'ee');
}

// "おやすみ（なさい）" ergibt beide Fassungen, "よん／し" beide Wörter
export function expandVariants(text) {
  const variants = [];
  for (const part of (text || '').normalize('NFKC').split('/')) {
    variants.push(part.replace(/[()]/g, ''), part.replace(/\([^)]*\)/g, ''));
  }
  return [...new Set(variants.map(v => v.trim()).filter(Boolean))];
}

function acceptedForms(vocab) {
  const kana = expandVariants(vocab.kana).map(normalizeKana);
  return {
    japanese: new Set([...kana, ...expandVariants(vocab.kanji).map(normalizeKana)]),
    romaji: new Set([
      ...expandVariants(vocab.umschrift).map(normalizeRomaji),
      ...kana.map(k => normalizeRomaji(kanaToRomaji(k)))
    ])
  };
}

const isLatin = (text) => /^[\u0000-\u024f\u0300-\u036f’‘]*$/.test(text.normalize('NFKC'));
const shortenVowels = (romaji) => romaji.replace(/([aeiou])\1+/g, '$1');
const sameMeaning = (a, b) => a.deutsch === b.deutsch && (a.hinweis || '') === (b.hinweis || '');

// Ergebnis: 'correct', 'vowel' (nur Vokallänge falsch), 'close' (vermutlich
// Tippfehler) oder 'wrong'
export function checkJapanese(input, vocab, allVocab) {
  const form = isLatin(input) ? 'romaji' : 'japanese';
  // Ein Bindestrich kann trennen (soo-desu) oder einen Vokal längen (ko-hi-)
  const typed = form === 'romaji'
    ? [input, input.replace(/([aiueo])[-ー]/gi, '$1$1')].map(normalizeRomaji)
    : [normalizeKana(input)];
  if (!typed[0]) return 'wrong';

  const matches = (v) => typed.some(t => acceptedForms(v)[form].has(t));
  if (matches(vocab)) return 'correct';

  // Ein anderes Wort aus der Liste ist kein Tippfehler, außer es bedeutet dasselbe
  const other = allVocab.filter(v => v !== vocab && matches(v));
  if (other.length > 0) return other.some(v => sameMeaning(v, vocab)) ? 'correct' : 'wrong';

  const accepted = [...acceptedForms(vocab)[form]];
  if (form === 'romaji' && accepted.some(a => shortenVowels(a) === shortenVowels(typed[0]))) {
    return 'vowel';
  }
  const isClose = accepted.some(answer => {
    const allowed = answer.length >= 9 ? 2 : answer.length >= 4 ? 1 : 0;
    return editDistance(typed[0], answer) <= allowed;
  });
  return isClose ? 'close' : 'wrong';
}
