export type SubjectCode = 'IMO' | 'NSO' | 'IEO' | 'IGKO' | 'ICSO' | 'OTHER';

export type OptionChoice = 'A' | 'B' | 'C' | 'D';

export type AnswerValue = OptionChoice | '';

export type UserRole = 'student' | 'admin';

export type AuthMode = 'local' | 'cloud_parent' | 'cloud_student';

export type EntryMethod =
  | 'digital_exam'
  | 'omr_camera'
  | 'omr_upload'
  | 'manual'
  | 'digital_sheet';

export interface SectionRule {
  name: string;
  startQ: number;
  endQ: number;
  marksPerQ: number;
  isAchievers?: boolean;
}

export interface StructuredQuestion {
  q: number;
  prompt: string;
  options: [string, string, string, string];
  diagramDataUrl?: string;
}

export interface AnswerChangeEvent {
  q: number;
  from: AnswerValue;
  to: AnswerValue;
  atSecond: number;
}

export interface ExamTelemetry {
  /** Order in which the student first visited each question (e.g. [1, 2, 3, 5, 4...]) */
  questionOrder: number[];
  /** Full chronological sequence of question visits */
  visitSequence: number[];
  /** Cumulative milliseconds spent actively viewing each question */
  timePerQuestionMs: Record<number, number>;
  /** Number of times the student opened each question */
  visitCounts: Record<number, number>;
  /** Every time the student changed an answer after picking one */
  answerChanges: AnswerChangeEvent[];
  startedAt: string;
  submittedAt: string;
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
  /** Empty in cloud student sessions (answer keys live in parent-only private subcollection) */
  answerKey: Record<number, OptionChoice>;
  explanations: Record<number, string>;
  /** Structured interactive questions (from starter bank or Gemini book-photo extraction) */
  questions?: StructuredQuestion[];
  /** Static URL under /sanvi/starter/... OR undefined when PDF lives in IndexedDB */
  staticPdfUrl?: string;
  /** True when PDF binary is stored inside IndexedDB pdfBlobs store */
  hasLocalPdf?: boolean;
  /** Cloud family metadata */
  published?: boolean;
  hasAnswerKey?: boolean;
  answerKeyCount?: number;
  showScoreToStudent?: boolean;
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
  telemetry?: ExamTelemetry;
  createdAt: string;
}

export interface StudentProfile {
  id: string;
  name: string;
  classLevel: number;
  accessCodeDisplay: string;
  accessCodeHash: string;
  createdAt: string;
}

export interface CloudStudentSession {
  parentUid: string;
  studentId: string;
  studentName: string;
  classLevel: number;
  accessCodeHash: string;
}

export interface ReleasedQuestionReview {
  key: OptionChoice;
  explanation?: string;
}

export interface CloudSubmission {
  id: string;
  paperId: string;
  paperTitle: string;
  subject: SubjectCode;
  classLevel: number;
  studentId: string;
  studentName: string;
  answers: Record<number, AnswerValue>;
  timeTakenSeconds: number;
  entryMethod: EntryMethod;
  telemetry: ExamTelemetry;
  status: 'pending_review' | 'graded';
  score?: number;
  maxScore?: number;
  correctCount?: number;
  wrongCount?: number;
  unattemptedCount?: number;
  sectionScores?: SectionScore[];
  gradedAt?: string;
  releasedToStudent?: boolean;
  releasedReview?: Record<number, ReleasedQuestionReview>;
  createdAt: string;
}

export interface AppSettings {
  studentName: string;
  studentPinHash: string;
  adminPinHash: string;
  usingDefaultPins: boolean;
  preferredClass: number | 'ALL';
  localGeminiApiKey?: string;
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
