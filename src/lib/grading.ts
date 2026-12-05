import type {
  AnswerValue,
  AttemptRecord,
  EntryMethod,
  PaperRecord,
  SectionScore,
} from '../types/olympiad';

export function gradeAttempt(params: {
  paper: PaperRecord;
  answers: Record<number, AnswerValue>;
  timeTakenSeconds: number;
  entryMethod: EntryMethod;
  attemptNumber: number;
}): AttemptRecord {
  const { paper, answers, timeTakenSeconds, entryMethod, attemptNumber } = params;

  let score = 0;
  let maxScore = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unattemptedCount = 0;

  const sectionScores: SectionScore[] = paper.sections.map((sec) => {
    let correct = 0;
    let wrong = 0;
    let unattempted = 0;
    const totalQuestions = sec.endQ - sec.startQ + 1;
    const maxMarks = totalQuestions * sec.marksPerQ;

    for (let q = sec.startQ; q <= sec.endQ; q++) {
      const studentAns = answers[q] || '';
      const keyAns = paper.answerKey[q];
      if (!studentAns) {
        unattempted++;
      } else if (keyAns && studentAns === keyAns) {
        correct++;
      } else {
        wrong++;
      }
    }

    const marksEarned = correct * sec.marksPerQ;
    score += marksEarned;
    maxScore += maxMarks;
    correctCount += correct;
    wrongCount += wrong;
    unattemptedCount += unattempted;

    return {
      name: sec.name,
      startQ: sec.startQ,
      endQ: sec.endQ,
      marksPerQ: sec.marksPerQ,
      ...(sec.isAchievers ? { isAchievers: true } : {}),
      correct,
      wrong,
      unattempted,
      totalQuestions,
      marksEarned,
      maxMarks,
    };
  });

  return {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    paperId: paper.id,
    attemptNumber,
    answers,
    score,
    maxScore,
    correctCount,
    wrongCount,
    unattemptedCount,
    sectionScores,
    timeTakenSeconds,
    entryMethod,
    createdAt: new Date().toISOString(),
  };
}

export function formatDuration(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

