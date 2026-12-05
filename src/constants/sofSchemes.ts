import type { SectionRule, SubjectCode } from '../types/olympiad';

export interface SubjectMeta {
  code: SubjectCode;
  name: string;
  fullName: string;
  emoji: string;
  ribbonClass: string;
  badgeClass: string;
  accentTextClass: string;
  softBgClass: string;
}

export const SUBJECTS: Record<SubjectCode, SubjectMeta> = {
  IMO: {
    code: 'IMO',
    name: 'Mathematics',
    fullName: 'International Mathematics Olympiad',
    emoji: '🧮',
    ribbonClass: 'from-indigo-500 to-violet-500',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    accentTextClass: 'text-indigo-700',
    softBgClass: 'bg-indigo-50',
  },
  NSO: {
    code: 'NSO',
    name: 'Science',
    fullName: 'National Science Olympiad',
    emoji: '🔬',
    ribbonClass: 'from-emerald-500 to-teal-500',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    accentTextClass: 'text-emerald-700',
    softBgClass: 'bg-emerald-50',
  },
  IEO: {
    code: 'IEO',
    name: 'English',
    fullName: 'International English Olympiad',
    emoji: '📖',
    ribbonClass: 'from-amber-500 to-orange-500',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    accentTextClass: 'text-amber-700',
    softBgClass: 'bg-amber-50',
  },
  IGKO: {
    code: 'IGKO',
    name: 'General Knowledge',
    fullName: 'International General Knowledge Olympiad',
    emoji: '🌍',
    ribbonClass: 'from-sky-500 to-cyan-500',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    accentTextClass: 'text-sky-700',
    softBgClass: 'bg-sky-50',
  },
  ICSO: {
    code: 'ICSO',
    name: 'Computer Science',
    fullName: 'International Computer Science Olympiad',
    emoji: '💻',
    ribbonClass: 'from-purple-500 to-pink-500',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
    accentTextClass: 'text-purple-700',
    softBgClass: 'bg-purple-50',
  },
  OTHER: {
    code: 'OTHER',
    name: 'Custom Olympiad',
    fullName: 'Custom Practice Olympiad',
    emoji: '🌟',
    ribbonClass: 'from-fuchsia-500 to-rose-500',
    badgeClass: 'bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200',
    accentTextClass: 'text-fuchsia-700',
    softBgClass: 'bg-fuchsia-50',
  },
};

export const SUBJECT_LIST: SubjectMeta[] = [
  SUBJECTS.IMO,
  SUBJECTS.NSO,
  SUBJECTS.IEO,
  SUBJECTS.IGKO,
  SUBJECTS.ICSO,
  SUBJECTS.OTHER,
];

/**
 * Official 2025/2026 SOF Olympiad marking schemes.
 * Zero negative marking across all SOF exams; Achievers Section is the official rank tie-breaker.
 */
export function getDefaultSofSections(
  subject: SubjectCode,
  questionCount: 35 | 50
): SectionRule[] {
  if (questionCount === 35) {
    return [
      { name: 'Core Section', startQ: 1, endQ: 30, marksPerQ: 1 },
      { name: 'Achievers Section', startQ: 31, endQ: 35, marksPerQ: 2, isAchievers: true },
    ];
  }

  switch (subject) {
    case 'IMO':
      return [
        { name: 'Logical Reasoning', startQ: 1, endQ: 15, marksPerQ: 1 },
        { name: 'Mathematical Reasoning', startQ: 16, endQ: 35, marksPerQ: 1 },
        { name: 'Everyday Mathematics', startQ: 36, endQ: 45, marksPerQ: 1 },
        { name: 'Achievers Section', startQ: 46, endQ: 50, marksPerQ: 3, isAchievers: true },
      ];
    case 'NSO':
      return [
        { name: 'Logical Reasoning', startQ: 1, endQ: 10, marksPerQ: 1 },
        { name: 'Science', startQ: 11, endQ: 45, marksPerQ: 1 },
        { name: 'Achievers Section', startQ: 46, endQ: 50, marksPerQ: 3, isAchievers: true },
      ];
    case 'IEO':
      return [
        { name: 'Word & Structure Knowledge', startQ: 1, endQ: 30, marksPerQ: 1 },
        { name: 'Reading', startQ: 31, endQ: 40, marksPerQ: 1 },
        { name: 'Spoken & Written Expression', startQ: 41, endQ: 45, marksPerQ: 1 },
        { name: 'Achievers Section', startQ: 46, endQ: 50, marksPerQ: 3, isAchievers: true },
      ];
    case 'IGKO':
      return [
        { name: 'General Awareness', startQ: 1, endQ: 30, marksPerQ: 1 },
        { name: 'Current Affairs', startQ: 31, endQ: 40, marksPerQ: 1 },
        { name: 'Life Skills', startQ: 41, endQ: 45, marksPerQ: 1 },
        { name: 'Achievers Section', startQ: 46, endQ: 50, marksPerQ: 3, isAchievers: true },
      ];
    case 'ICSO':
      return [
        { name: 'Logical Reasoning', startQ: 1, endQ: 10, marksPerQ: 1 },
        { name: 'Computers & IT', startQ: 11, endQ: 45, marksPerQ: 1 },
        { name: 'Achievers Section', startQ: 46, endQ: 50, marksPerQ: 3, isAchievers: true },
      ];
    default:
      return [
        { name: 'Main Section', startQ: 1, endQ: 45, marksPerQ: 1 },
        { name: 'Achievers Section', startQ: 46, endQ: 50, marksPerQ: 3, isAchievers: true },
      ];
  }
}

export function getMaxMarks(sections: SectionRule[]): number {
  return sections.reduce(
    (sum, s) => sum + (s.endQ - s.startQ + 1) * s.marksPerQ,
    0
  );
}

