// Sprechen statt Tippen: Spracherkennung des Browsers (Web Speech API).
// Auf dem iPhone fehlt sie je nach Version in Apps auf dem Home-Bildschirm oder
// meldet sich nicht zurück. Deshalb gibt es Zeitgrenzen, und die App weicht auf
// das Mikrofon der Handytastatur aus.

import { checkTypedAnswer } from './tippen.js';

const START_TIMEOUT_MS = 20000; // Zeit für die Frage nach der Mikrofon-Erlaubnis
const LISTEN_TIMEOUT_MS = 12000;

let active = null;

const getRecognition = () => window.SpeechRecognition || window.webkitSpeechRecognition;

export function isSpeechSupported() {
  return Boolean(getRecognition());
}

export function stopListening() {
  const current = active;
  active = null;
  if (!current) return;
  clearTimeout(current.timer);
  try {
    current.recognition.abort();
  } catch {
    // war schon beendet
  }
}

// Muss direkt aus einem Antippen heraus aufgerufen werden.
// onResult bekommt alle Vermutungen, onError einen Fehlercode.
export function startListening({ onStart, onResult, onError }) {
  stopListening();

  const recognition = new (getRecognition())();
  recognition.lang = 'en-US';
  recognition.interimResults = false;
  recognition.maxAlternatives = 5;

  const run = { recognition, timer: null };
  active = run;

  const finish = (callback, value) => {
    if (active !== run) return; // abgebrochen oder schon beantwortet
    stopListening();
    callback(value);
  };
  const setTimer = (ms) => {
    clearTimeout(run.timer);
    run.timer = setTimeout(() => finish(onError, 'timeout'), ms);
  };

  recognition.onstart = () => {
    if (active !== run) return;
    setTimer(LISTEN_TIMEOUT_MS);
    onStart();
  };
  recognition.onresult = (event) => {
    const result = event.results[event.results.length - 1];
    finish(onResult, Array.from(result, ({ transcript }) => transcript.trim()).filter(Boolean));
  };
  recognition.onerror = (event) => finish(onError, event.error);
  recognition.onend = () => finish(onError, 'no-speech');

  setTimer(START_TIMEOUT_MS);
  try {
    recognition.start();
  } catch {
    finish(onError, 'service-not-allowed');
  }
}

// --- Vergleich ---

// Gleich klingende Wörter kann die Erkennung ohne Satz nicht unterscheiden
const HOMOPHONES = [
  'allowed aloud', 'be bee', 'board bored', 'brake break', 'buy by bye', 'cash cache',
  'cell sell', 'check cheque', 'coarse course', 'cue queue', 'die dye', 'fair fare',
  'flour flower', 'guessed guest', 'higher hire', 'hole whole', 'hour our', 'know no',
  'loan lone', 'mail male', 'main mane', 'meat meet', 'missed mist', 'pair pear',
  'passed past', 'patience patients', 'peace piece', 'plain plane', 'pose poes',
  'principal principle', 'profit prophet', 'right write', 'root route', 'sail sale',
  'sauce source', 'sea see', 'son sun', 'stationary stationery', 'steal steel',
  'suite sweet', 'tacks tax', 'threw through', 'wait weight', 'way weigh', 'weak week',
  'wear where', 'weather whether', 'wood would'
].map(group => group.split(' '));

const canonical = new Map(HOMOPHONES.flatMap(group => group.map(word => [word, group[0]])));

const soundKey = (text) => text
  .toLowerCase()
  .replace(/[-–]/g, ' ')
  .replace(/[^a-z0-9 ]/g, '')
  .trim()
  .replace(/^(to|the|an|a) (?=.)/, '')
  .split(/\s+/)
  .map(word => canonical.get(word) || word)
  .join('');

export function checkSpokenAnswer(alternatives, acceptedAnswers) {
  const accepted = acceptedAnswers.map(soundKey);
  return alternatives.some(text =>
    checkTypedAnswer(text, acceptedAnswers) === 'correct' || accepted.includes(soundKey(text))
  );
}
