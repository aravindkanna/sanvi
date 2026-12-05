export type SubjectCode = 'IMO' | 'NSO' | 'IEO' | 'IGKO' | 'ICSO' | 'OTHER';

export type OptionChoice = 'A' | 'B' | 'C' | 'D';

export type AnswerValue = OptionChoice | '';

export type UserRole = 'student' | 'admin';

export type EntryMethod = 'omr_camera' | 'omr_upload' | 'manual' | 'digital_sheet';

export interface SectionRule {
  name: string;
  startQ: number;
  endQ: number;
  marksPerQ: number;
  isAchievers?: boolean;
}

export interface PaperRecord {
  id: string;
  title: string;
  subject: SubjectCode;
  classLevel: number;
  year: string;
  level: 'Level 1' | 'Level 2' | 'Practice';
  questionCount: 35 | 50;
  durationMinutes: number;
  sections: SectionRule[];
  answerKey: Record<number, OptionChoice>;
  explanations: Record<number, string>;
  /** Static URL under /sanvi/starter/... OR undefined when PDF lives in IndexedDB */
  staticPdfUrl?: string;
  /** True when PDF binary is stored inside IndexedDB pdfBlobs store */
  hasLocalPdf?: boolean;
  sourceNote?: string;
  isStarter?: boolean;
  createdAt: string;
}

export interface SectionScore {
  name: string;
  startQ: number;
  endQ: number;
  marksPerQ: number;
  isAchievers?: boolean;
  correct: number;
  wrong: number;
  unattempted: number;
  totalQuestions: number;
  marksEarned: number;
  maxMarks: number;
}

export interface AttemptRecord {
  id: string;
  paperId: string;
  attemptNumber: number;
  answers: Record<number, AnswerValue>;
  score: number;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  unattemptedCount: number;
  sectionScores: SectionScore[];
  timeTakenSeconds: number;
  entryMethod: EntryMethod;
  createdAt: string;
}

export interface AppSettings {
  studentName: string;
  studentPinHash: string;
  adminPinHash: string;
  usingDefaultPins: boolean;
  preferredClass: number | 'ALL';
}

export interface Point2D {
  x: number;
  y: number;
}

export type OmrQuestionStatus = 'confident' | 'blank' | 'ambiguous' | 'multiple';

export interface OmrQuestionDetection {
  question: number;
  selected: AnswerValue;
  status: OmrQuestionStatus;
  scores: Record<OptionChoice, number>;
}

export interface OmrScanResult {
  corners: [Point2D, Point2D, Point2D, Point2D]; // TL, TR, BR, BL in source image px
  autoDetected: boolean;
  detections: OmrQuestionDetection[];
  warpedWidth: number;
  warpedHeight: number;
  warpedImageDataUrl?: string;
}

export interface BadgeInfo {
  id: string;
  name: string;
  emoji: string;
  description: string;
  unlocked: boolean;
}

export interface RankInfo {
  level: number;
  title: string;
  minXp: number;
  nextXp: number | null;
  emoji: string;
}

export interface GamificationSummary {
  totalXp: number;
  rank: RankInfo;
  progressPct: number;
  streakDays: number;
  totalAttempts: number;
  badges: BadgeInfo[];
}

export interface StudyPackPaperEntry {
  paper: PaperRecord;
  pdfBase64?: string;
}

export interface StudyPackBundle {
  version: 1;
  exportedAt: string;
  studentName: string;
  papers: StudyPackPaperEntry[];
  attempts: AttemptRecord[];
}
