// Multiple-Choice-Generator mit intelligenter Distraktoren-Auswahl

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function generateQuestion(correctVocab, allVocab) {
  const distractors = generateDistractors(correctVocab, allVocab, 3);

  const allAnswers = shuffle([correctVocab.englisch, ...distractors]);
  const correctIndex = allAnswers.indexOf(correctVocab.englisch);

  return {
    question: correctVocab.deutsch,
    answers: allAnswers,
    correctIndex
  };
}

function generateDistractors(correctVocab, allVocab, count) {
  // Alles ausschließen, was für dieses deutsche Wort ebenfalls richtig wäre
  const correctAnswers = new Set(
    allVocab.filter(v => v.deutsch === correctVocab.deutsch).map(v => v.englisch)
  );
  const available = allVocab.filter(v => !correctAnswers.has(v.englisch));

  // Priorität 1: Gleiches Thema + gleiche Wortart
  const sameThemeWortart = available.filter(
    v => v.thema === correctVocab.thema && v.wortart === correctVocab.wortart
  );

  // Priorität 2: Gleiches Thema (ohne bereits in Prio 1)
  const sameThemeIds = new Set(sameThemeWortart.map(v => v.id));
  const sameTheme = available.filter(
    v => v.thema === correctVocab.thema && !sameThemeIds.has(v.id)
  );

  // Priorität 3: Gleiche Wortart (anderes Thema)
  const sameWortart = available.filter(
    v => v.wortart === correctVocab.wortart && v.thema !== correctVocab.thema
  );

  // Priorität 4: Rest
  const usedIds = new Set([
    ...sameThemeWortart.map(v => v.id),
    ...sameTheme.map(v => v.id),
    ...sameWortart.map(v => v.id)
  ]);
  const rest = available.filter(v => !usedIds.has(v.id));

  const pools = [sameThemeWortart, sameTheme, sameWortart, rest];
  const selected = [];

  for (const pool of pools) {
    if (selected.length >= count) break;
    for (const { englisch } of shuffle(pool)) {
      if (selected.length >= count) break;
      if (!selected.includes(englisch)) selected.push(englisch);
    }
  }

  return selected;
}
