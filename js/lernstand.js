// Gleicht den gespeicherten Lernstand mit der Vokabelliste ab.
// Zusammengelegte Doppeleinträge nennen im Feld "ersetzt" ihre entfernten ids.
// Der bessere Stand wird genau einmal übernommen und unter "uebernommen" vermerkt,
// sonst käme er nach einer falschen Antwort beim nächsten Start zurück.

const better = (a, b) => ((b?.box || 0) > (a?.box || 0) ? b : a);

function mergeReplaced(vocab, entry, stored) {
  const done = entry.uebernommen || [];
  const open = (vocab.ersetzt || []).filter(id => !done.includes(id));
  if (open.length === 0) return entry;

  const old = open.map(id => stored.get(id)).filter(Boolean);
  const merged = { ...old.reduce(better, entry), vokabel_id: vocab.id };
  const typing = old.map(({ tippen }) => tippen).reduce(better, entry.tippen);
  if (typing) merged.tippen = typing;
  merged.uebernommen = [...done, ...open];
  return merged;
}

// stored: alle gespeicherten Einträge. Ergebnis: der Stand der heutigen Liste und
// die Einträge, die neu gespeichert werden müssen. Einträge entfernter Wörter
// bleiben im Browser erhalten, zählen aber nicht mehr mit.
export function reconcileProgress(allVocab, stored, createEntry) {
  const progress = new Map();
  const changed = [];
  for (const vocab of allVocab) {
    const existing = stored.get(vocab.id);
    const entry = mergeReplaced(vocab, existing || { ...createEntry(vocab), uebernommen: [] }, stored);
    progress.set(vocab.id, entry);
    if (entry !== existing) changed.push(entry);
  }
  return { progress, changed };
}
