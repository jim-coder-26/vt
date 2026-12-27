// Lektionen aus einer Importdatei lesen und prüfen
//
// {
//   "format": "vokabeltrainer-japanisch",
//   "version": 1,
//   "lektionen": [{
//     "id": "lektion-3", "titel": "Lektion 3", "reihenfolge": 50,
//     "vokabeln": [{
//       "id": "01", "kanji": "映画", "kana": "えいが", "umschrift": "eega",
//       "deutsch": "Film", "hinweis": "", "gruppe": "Unterhaltung"
//     }]
//   }]
// }
//
// kanji, hinweis und gruppe sind optional. Der Lernstand hängt an den beiden IDs:
// Sie müssen gleich bleiben, wenn eine Lektion korrigiert und neu importiert wird.

const FORMAT = 'vokabeltrainer-japanisch';
const VERSION = 1;

const isText = (value) => typeof value === 'string' && value.trim() !== '';

export function parseImport(text) {
  let data;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('Das ist keine gültige Importdatei. Bitte wähle die Datei mit der Endung .json.');
  }

  if (data?.format !== FORMAT || !Array.isArray(data.lektionen) || data.lektionen.length === 0) {
    throw new Error('Die Datei enthält keine Lektionen für den Japanischkurs.');
  }
  if (data.version !== VERSION) {
    throw new Error('Die Datei passt nicht zu dieser Version der App. Lade die App neu und versuche es noch einmal.');
  }

  const lessons = data.lektionen.map(parseLesson);
  if (new Set(lessons.map(l => l.id)).size !== lessons.length) {
    throw new Error('Eine Lektion kommt in der Datei doppelt vor.');
  }
  return lessons;
}

function parseLesson(lesson) {
  if (!isText(lesson?.id) || !isText(lesson.titel) || !Array.isArray(lesson.vokabeln)) {
    throw new Error('In der Datei ist eine Lektion unvollständig.');
  }

  const ids = new Set();
  const vokabeln = lesson.vokabeln.map((v, i) => {
    const valid = isText(v?.id) && isText(v.kana) && isText(v.umschrift) && isText(v.deutsch)
      && [v.kanji, v.hinweis, v.gruppe].every(x => x === undefined || typeof x === 'string');
    if (!valid || ids.has(v.id)) {
      throw new Error(`„${lesson.titel}“: Eintrag ${i + 1} ist unvollständig oder doppelt.`);
    }
    ids.add(v.id);
    return {
      id: `${lesson.id}/${v.id}`,
      kanji: v.kanji || '',
      kana: v.kana,
      umschrift: v.umschrift,
      deutsch: v.deutsch,
      hinweis: v.hinweis || '',
      gruppe: v.gruppe || ''
    };
  });

  return {
    id: lesson.id,
    titel: lesson.titel,
    reihenfolge: Number(lesson.reihenfolge) || 0,
    vokabeln
  };
}

// Was ändert sich gegenüber den vorhandenen Lektionen?
export function summarizeImport(lessons, existingVocab) {
  const known = new Map(existingVocab.map(v => [v.id, JSON.stringify(v)]));
  const summary = { lessons: lessons.length, added: 0, changed: 0, unchanged: 0 };
  for (const vocab of lessons.flatMap(l => l.vokabeln)) {
    if (!known.has(vocab.id)) summary.added++;
    else if (known.get(vocab.id) !== JSON.stringify(vocab)) summary.changed++;
    else summary.unchanged++;
  }
  return summary;
}
