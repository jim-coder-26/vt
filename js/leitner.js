// Leitner Spaced Repetition System (5 Boxen)

export const BOX_INTERVALS = {
  1: 1,    // täglich
  2: 2,    // alle 2 Tage
  3: 7,    // wöchentlich
  4: 30,   // monatlich
  5: null  // gelernt
};

const DAILY_GOAL = 20;

const MILESTONES = [10, 25, 50, 100, 250, 500, 750, 1000, 1250, 1500];

const MILESTONE_MESSAGES = {
  10: 'Toller Start! Die ersten 10 Vokabeln sitzen!',
  25: 'Weiter so! 25 Vokabeln gemeistert!',
  50: 'Halbzeit der ersten 100 – du machst das super!',
  100: 'Wow, 100 Vokabeln gelernt! Das ist beeindruckend!',
  250: '250 geschafft! Du bist auf dem besten Weg!',
  500: 'Ein Drittel aller Vokabeln gelernt! Fantastisch!',
  750: 'Die Hälfte ist geschafft! Bleib dran!',
  1000: '1000 Vokabeln! Du bist ein Lern-Profi!',
  1250: 'Fast geschafft! Nur noch 250 Vokabeln!',
  1500: 'ALLE 1500 Vokabeln gelernt! Herzlichen Glückwunsch!'
};

// Datum als JJJJ-MM-TT in Ortszeit (toISOString würde nach UTC umrechnen)
function formatDate(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function todayStr() {
  return formatDate(new Date());
}

export function addDays(dateStr, days) {
  const [year, month, day] = dateStr.split('-').map(Number);
  return formatDate(new Date(year, month - 1, day + days));
}

export function getDueVocabulary(allVocab, progressMap, theme) {
  const today = todayStr();
  const due = [];

  for (const vocab of allVocab) {
    if (theme && vocab.thema !== theme) continue;

    const progress = progressMap.get(vocab.id);
    if (!progress) continue;
    if (progress.box === 5) continue;
    if (progress.naechste_wiederholung <= today) {
      due.push(vocab);
    }
  }

  return due;
}

export function getDueCount(allVocab, progressMap, theme) {
  return getDueVocabulary(allVocab, progressMap, theme).length;
}

export function processAnswer(vocabId, isCorrect, progressMap) {
  const progress = progressMap.get(vocabId);
  if (!progress) return null;

  const today = todayStr();

  if (isCorrect) {
    progress.richtig_gesamt += 1;
    progress.box = Math.min(progress.box + 1, 5);
  } else {
    progress.falsch_gesamt += 1;
    progress.box = 1;
  }

  progress.letzte_wiederholung = today;

  const interval = BOX_INTERVALS[progress.box];
  if (interval === null) {
    // Box 5: weit in die Zukunft
    progress.naechste_wiederholung = addDays(today, 36500);
  } else {
    progress.naechste_wiederholung = addDays(today, interval);
  }

  return progress;
}

export function getBoxDistribution(progressMap) {
  const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const p of progressMap.values()) {
    dist[p.box] = (dist[p.box] || 0) + 1;
  }
  return dist;
}

export function getLearnedCount(progressMap) {
  let count = 0;
  for (const p of progressMap.values()) {
    if (p.box === 5) count++;
  }
  return count;
}

// learningDays: gespeicherte Lerntage. Die Vokabeln allein reichen nicht, weil
// letzte_wiederholung bei jeder neuen Antwort überschrieben wird.
export function getStreak(progressMap, learningDays = []) {
  const lernDaten = new Set(learningDays);
  for (const p of progressMap.values()) {
    if (p.richtig_gesamt > 0 || p.falsch_gesamt > 0) {
      lernDaten.add(p.letzte_wiederholung);
    }
  }

  if (lernDaten.size === 0) return 0;

  const sorted = [...lernDaten].sort().reverse();
  const today = todayStr();

  if (sorted[0] !== today) return 0;

  let streak = 1;
  let expected = addDays(today, -1);

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === expected) {
      streak++;
      expected = addDays(expected, -1);
    } else {
      break;
    }
  }

  return streak;
}

export function getStatistics(allVocab, progressMap) {
  const total = allVocab.length;
  let gelernt = 0;
  let totalRichtig = 0;
  let totalFalsch = 0;

  for (const p of progressMap.values()) {
    if (p.box === 5) gelernt++;
    totalRichtig += p.richtig_gesamt;
    totalFalsch += p.falsch_gesamt;
  }

  const totalAntworten = totalRichtig + totalFalsch;
  const erfolgsquote = totalAntworten > 0
    ? Math.round(totalRichtig / totalAntworten * 1000) / 10
    : 0;

  return {
    total,
    gelernt,
    prozentGelernt: total > 0 ? Math.round(gelernt / total * 1000) / 10 : 0,
    erfolgsquote,
    totalRichtig,
    totalFalsch
  };
}

export function getThemeStatistics(allVocab, progressMap) {
  const themes = { Business: [], Alltag: [], Reisen: [] };

  for (const vocab of allVocab) {
    if (themes[vocab.thema]) {
      themes[vocab.thema].push(vocab.id);
    }
  }

  const result = {};
  for (const [theme, ids] of Object.entries(themes)) {
    const boxVerteilung = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let totalRichtig = 0;
    let totalFalsch = 0;

    for (const id of ids) {
      const p = progressMap.get(id);
      if (p) {
        boxVerteilung[p.box]++;
        totalRichtig += p.richtig_gesamt;
        totalFalsch += p.falsch_gesamt;
      }
    }

    const totalAntworten = totalRichtig + totalFalsch;

    result[theme] = {
      total: ids.length,
      gelernt: boxVerteilung[5],
      prozentGelernt: ids.length > 0
        ? Math.round(boxVerteilung[5] / ids.length * 1000) / 10
        : 0,
      erfolgsquote: totalAntworten > 0
        ? Math.round(totalRichtig / totalAntworten * 1000) / 10
        : 0,
      boxVerteilung,
      totalRichtig,
      totalFalsch
    };
  }

  return result;
}

export function getDailyRecommendation(dueCount) {
  if (dueCount === 0) {
    return { goal: DAILY_GOAL, dueToday: 0, recommendation: 'Alle Vokabeln für heute erledigt! Komm morgen wieder.' };
  } else if (dueCount <= DAILY_GOAL) {
    return { goal: DAILY_GOAL, dueToday: dueCount, recommendation: `Heute stehen ${dueCount} Vokabeln an – gut machbar!` };
  } else if (dueCount <= DAILY_GOAL * 2) {
    return { goal: DAILY_GOAL, dueToday: dueCount, recommendation: `${dueCount} Vokabeln fällig. Empfehlung: mindestens ${DAILY_GOAL} lernen.` };
  } else {
    return { goal: DAILY_GOAL, dueToday: dueCount, recommendation: `${dueCount} Vokabeln fällig. Starte mit ${DAILY_GOAL} und mach später weiter.` };
  }
}

export function checkMilestone(previousLearned, currentLearned) {
  for (const milestone of MILESTONES) {
    if (previousLearned < milestone && currentLearned >= milestone) {
      return MILESTONE_MESSAGES[milestone] || `${milestone} Vokabeln gelernt!`;
    }
  }
  return null;
}
