import type {
  AttemptRecord,
  BadgeInfo,
  GamificationSummary,
  PaperRecord,
  RankInfo,
} from '../types/olympiad';
import { formatDuration } from './grading';

export const RANKS: RankInfo[] = [
  { level: 1, title: 'Curious Cadet', minXp: 0, nextXp: 150, emoji: '🌱' },
  { level: 2, title: 'Puzzle Pilot', minXp: 150, nextXp: 380, emoji: '🚀' },
  { level: 3, title: 'Star Navigator', minXp: 380, nextXp: 700, emoji: '🌟' },
  { level: 4, title: 'Galaxy Solver', minXp: 700, nextXp: 1150, emoji: '🪐' },
  { level: 5, title: 'Olympiad Champion', minXp: 1150, nextXp: 1750, emoji: '🏆' },
  { level: 6, title: 'Grandmaster Legend', minXp: 1750, nextXp: null, emoji: '👑' },
];

export function computeAttemptXp(attempt: AttemptRecord): number {
  return 30 + attempt.score * 2;
}

function computeStreakDays(attempts: AttemptRecord[]): number {
  if (attempts.length === 0) return 0;
  const dayKeys = Array.from(
    new Set(
      attempts.map((a) => {
        const d = new Date(a.createdAt);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
      })
    )
  ).sort((a, b) => (a > b ? -1 : 1));

  const today = new Date();
  const toKey = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;

  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (dayKeys[0] !== toKey(today) && dayKeys[0] !== toKey(yesterday)) {
    return 0;
  }

  let streak = 1;
  let cursor = new Date(dayKeys[0] + 'T12:00:00');
  for (let i = 1; i < dayKeys.length; i++) {
    cursor.setDate(cursor.getDate() - 1);
    if (dayKeys[i] === toKey(cursor)) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

export function computeGamification(
  attempts: AttemptRecord[],
  papers: PaperRecord[]
): GamificationSummary {
  const totalXp = attempts.reduce((sum, a) => sum + computeAttemptXp(a), 0);

  let rank = RANKS[0];
  for (const r of RANKS) {
    if (totalXp >= r.minXp) rank = r;
  }

  const progressPct =
    rank.nextXp === null
      ? 100
      : Math.min(
          100,
          Math.round(((totalXp - rank.minXp) / (rank.nextXp - rank.minXp)) * 100)
        );

  const paperMap = new Map(papers.map((p) => [p.id, p]));
  const subjectsAttempted = new Set<string>();
  const bestByPaper = new Map<string, number>();
  let beatPriorScore = false;
  let goldZone = false;
  let achieversAce = false;
  let speedStar = false;

  const chronological = [...attempts].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );

  for (const att of chronological) {
    const paper = paperMap.get(att.paperId);
    if (paper) subjectsAttempted.add(paper.subject);

    const pct = att.maxScore > 0 ? (att.score / att.maxScore) * 100 : 0;
    if (pct >= 80) goldZone = true;

    const ach = att.sectionScores.find((s) => s.isAchievers);
    if (ach && ach.maxMarks > 0 && (ach.marksEarned / ach.maxMarks) * 100 >= 80) {
      achieversAce = true;
    }

    if (att.timeTakenSeconds > 0 && att.timeTakenSeconds < 45 * 60 && att.correctCount + att.wrongCount >= 20) {
      speedStar = true;
    }

    const prevBest = bestByPaper.get(att.paperId);
    if (prevBest !== undefined && att.score > prevBest) {
      beatPriorScore = true;
    }
    if (prevBest === undefined || att.score > prevBest) {
      bestByPaper.set(att.paperId, att.score);
    }
  }

  const badges: BadgeInfo[] = [
    {
      id: 'first-launch',
      name: 'First Launch',
      emoji: '🚀',
      description: 'Complete your first Olympiad mock test',
      unlocked: attempts.length >= 1,
    },
    {
      id: 'hat-trick',
      name: 'Hat-Trick Hero',
      emoji: '🎯',
      description: 'Complete 3 or more timed practice tests',
      unlocked: attempts.length >= 3,
    },
    {
      id: 'gold-zone',
      name: 'Gold Zone 80%+',
      emoji: '🥇',
      description: 'Score 80% or higher on any Olympiad paper',
      unlocked: goldZone,
    },
    {
      id: 'achievers-ace',
      name: 'Achievers Ace',
      emoji: '⚡',
      description: 'Score 80%+ in the high-value Achievers Section',
      unlocked: achieversAce,
    },
    {
      id: 'level-up',
      name: 'Level-Up Retake',
      emoji: '📈',
      description: 'Beat your previous best score on a retake',
      unlocked: beatPriorScore,
    },
    {
      id: 'speed-star',
      name: 'Speed Star',
      emoji: '⏱️',
      description: 'Finish an exam in under 45 minutes',
      unlocked: speedStar,
    },
    {
      id: 'all-rounder',
      name: 'All-Rounder',
      emoji: '🌈',
      description: 'Practice across 2 or more Olympiad subjects',
      unlocked: subjectsAttempted.size >= 2,
    },
  ];

  return {
    totalXp,
    rank,
    progressPct,
    streakDays: computeStreakDays(attempts),
    totalAttempts: attempts.length,
    badges,
  };
}

export function buildParentShareSummary(
  studentName: string,
  paper: PaperRecord,
  attempt: AttemptRecord
): string {
  const pct = attempt.maxScore > 0 ? Math.round((attempt.score / attempt.maxScore) * 100) : 0;
  const ach = attempt.sectionScores.find((s) => s.isAchievers);
  const achLine = ach
    ? `⚡ Achievers (Tie-Breaker): ${ach.marksEarned}/${ach.maxMarks} marks`
    : '';

  return [
    `🦉 Olympiad Prep Studio Report — ${studentName}`,
    `📄 ${paper.title} (Class ${paper.classLevel} ${paper.subject})`,
    `🏆 Score: ${attempt.score}/${attempt.maxScore} (${pct}%) — Attempt #${attempt.attemptNumber}`,
    `✅ Correct: ${attempt.correctCount} | ❌ Wrong: ${attempt.wrongCount} | ⏭️ Skipped: ${attempt.unattemptedCount}`,
    achLine,
    `⏱️ Time Taken: ${formatDuration(attempt.timeTakenSeconds)}`,
  ]
    .filter(Boolean)
    .join('\n');
}

