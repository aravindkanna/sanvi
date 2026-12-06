import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  CloudStudentSession,
  CloudSubmission,
  OptionChoice,
  PaperRecord,
  ReleasedQuestionReview,
  StudentProfile,
} from '../types/olympiad';
import { auth, db, googleProvider } from './firebase';
import { gradeAttempt } from './grading';

const CLOUD_STUDENT_SESSION_KEY = 'sanvi_cloud_student_session_v1';

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function normalizeFamilyCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export async function computeAccessCodeHash(familyCode: string, pin: string): Promise<string> {
  return sha256Hex(`${normalizeFamilyCode(familyCode)}:${pin.trim()}`);
}

export function saveLocalCloudStudentSession(session: CloudStudentSession): void {
  localStorage.setItem(CLOUD_STUDENT_SESSION_KEY, JSON.stringify(session));
}

export function loadLocalCloudStudentSession(): CloudStudentSession | null {
  try {
    const raw = localStorage.getItem(CLOUD_STUDENT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CloudStudentSession;
    return parsed?.parentUid && parsed?.studentId ? parsed : null;
  } catch {
    return null;
  }
}

export function clearLocalCloudStudentSession(): void {
  localStorage.removeItem(CLOUD_STUDENT_SESSION_KEY);
}

/* ==================== AUTH ==================== */

export async function signInParentWithGoogle(): Promise<User | null> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    await ensureFamilyProfile(cred.user);
    return cred.user;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    // On mobile browsers where popups are blocked or unsupported, seamlessly fall back to redirect
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function finalizeParentRedirectSignIn(): Promise<void> {
  try {
    const res = await getRedirectResult(auth);
    if (res?.user && !res.user.isAnonymous) {
      await ensureFamilyProfile(res.user);
    }
  } catch {
    // ignore if no redirect pending
  }
}

export async function signInParentEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  await ensureFamilyProfile(cred.user);
  return cred.user;
}

export async function signUpParentEmail(email: string, password: string): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await ensureFamilyProfile(cred.user);
  return cred.user;
}

export async function signOutCloud(): Promise<void> {
  clearLocalCloudStudentSession();
  await signOut(auth);
}

async function ensureFamilyProfile(user: User): Promise<void> {
  const ref = doc(db, 'families', user.uid);
  await setDoc(
    ref,
    {
      parentUid: user.uid,
      displayName: user.displayName || user.email?.split('@')[0] || 'Parent',
      email: user.email || '',
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

/**
 * Kid zero-email sign-in:
 * 1. Signs in anonymously via Firebase Auth -> gets real uid.
 * 2. Computes SHA-256(code:pin) and fetches single doc studentAccess/{hash} (get only, list denied).
 * 3. Registers verified session at families/{parentUid}/studentSessions/{uid}.
 */
export async function signInStudentWithCode(
  familyCode: string,
  pin: string
): Promise<CloudStudentSession> {
  const normalized = normalizeFamilyCode(familyCode);
  if (!normalized || !/^\d{4,6}$/.test(pin.trim())) {
    throw new Error('Enter your Family Code and 4-digit Student PIN.');
  }

  const cred = await signInAnonymously(auth);
  const hash = await computeAccessCodeHash(normalized, pin);
  const accessSnap = await getDoc(doc(db, 'studentAccess', hash));

  if (!accessSnap.exists()) {
    await signOut(auth);
    throw new Error('Family Code or PIN did not match. Ask your parent to check!');
  }

  const data = accessSnap.data() as {
    parentUid: string;
    studentId: string;
    studentName: string;
    classLevel: number;
    accessCodeHash: string;
  };

  // Register cryptographically verified session under parent's family namespace
  await setDoc(doc(db, 'families', data.parentUid, 'studentSessions', cred.user.uid), {
    studentId: data.studentId,
    studentName: data.studentName,
    accessCodeHash: hash,
    joinedAt: new Date().toISOString(),
  });

  const session: CloudStudentSession = {
    parentUid: data.parentUid,
    studentId: data.studentId,
    studentName: data.studentName,
    classLevel: data.classLevel,
    accessCodeHash: hash,
  };
  saveLocalCloudStudentSession(session);
  return session;
}

/* ==================== PARENT SECRETS (GEMINI KEY) ==================== */

export async function getParentGeminiKey(parentUid: string): Promise<string> {
  const snap = await getDoc(doc(db, 'families', parentUid, 'private', 'secrets'));
  if (!snap.exists()) return '';
  return String(snap.data().geminiApiKey || '');
}

export async function saveParentGeminiKey(parentUid: string, geminiApiKey: string): Promise<void> {
  await setDoc(doc(db, 'families', parentUid, 'private', 'secrets'), {
    geminiApiKey: geminiApiKey.trim(),
    updatedAt: new Date().toISOString(),
  });
}

/* ==================== STUDENTS ==================== */

export async function createOrUpdateStudent(
  parentUid: string,
  params: { id?: string; name: string; classLevel: number; pin: string; previousHash?: string }
): Promise<StudentProfile> {
  const cleanName = params.name.trim() || 'Student';
  const slug = cleanName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'KID';
  const suffix = String(Math.floor(1000 + Math.random() * 9000));
  const accessCodeDisplay = `${slug}-${suffix}`;
  const accessCodeHash = await computeAccessCodeHash(accessCodeDisplay, params.pin);
  const studentId = params.id || `stu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const now = new Date().toISOString();

  if (params.previousHash && params.previousHash !== accessCodeHash) {
    await deleteDoc(doc(db, 'studentAccess', params.previousHash)).catch(() => {});
  }

  const student: StudentProfile = {
    id: studentId,
    name: cleanName,
    classLevel: params.classLevel,
    accessCodeDisplay,
    accessCodeHash,
    createdAt: now,
  };

  await setDoc(doc(db, 'families', parentUid, 'students', studentId), student);
  await setDoc(doc(db, 'studentAccess', accessCodeHash), {
    parentUid,
    studentId,
    studentName: cleanName,
    classLevel: params.classLevel,
    accessCodeHash,
    updatedAt: now,
  });

  return student;
}

export async function deleteStudentProfile(
  parentUid: string,
  student: StudentProfile
): Promise<void> {
  await deleteDoc(doc(db, 'families', parentUid, 'students', student.id));
  if (student.accessCodeHash) {
    await deleteDoc(doc(db, 'studentAccess', student.accessCodeHash)).catch(() => {});
  }
}

export function subscribeStudents(
  parentUid: string,
  onChange: (students: StudentProfile[]) => void
): Unsubscribe {
  return onSnapshot(collection(db, 'families', parentUid, 'students'), (snap) => {
    const list = snap.docs
      .map((d) => d.data() as StudentProfile)
      .sort((a, b) => a.name.localeCompare(b.name));
    onChange(list);
  });
}

/* ==================== CLOUD PAPERS (STRICT KEY ISOLATION) ==================== */

/**
 * Saves the student-visible paper WITHOUT answerKey or explanations,
 * and stores answerKey + explanations ONLY in families/{uid}/papers/{id}/private/answerKey.
 */
export async function saveCloudPaper(parentUid: string, paper: PaperRecord): Promise<void> {
  const now = new Date().toISOString();
  const keyCount = Object.keys(paper.answerKey || {}).length;

  const publicPaperDoc = {
    id: paper.id,
    title: paper.title,
    subject: paper.subject,
    classLevel: paper.classLevel,
    year: paper.year,
    level: paper.level,
    questionCount: paper.questionCount,
    durationMinutes: paper.durationMinutes,
    sections: paper.sections,
    questions: (paper.questions || []).map((q) => ({
      q: q.q,
      prompt: q.prompt,
      options: q.options,
      ...(q.diagramDataUrl ? { diagramDataUrl: q.diagramDataUrl } : {}),
    })),
    published: paper.published !== false,
    hasAnswerKey: keyCount > 0,
    answerKeyCount: keyCount,
    showScoreToStudent: Boolean(paper.showScoreToStudent),
    sourceNote: paper.sourceNote || '',
    createdAt: paper.createdAt || now,
    updatedAt: now,
  };

  await setDoc(doc(db, 'families', parentUid, 'papers', paper.id), publicPaperDoc);

  // Parent-only private subcollection (Firestore rules block all student reads!)
  await setDoc(doc(db, 'families', parentUid, 'papers', paper.id, 'private', 'answerKey'), {
    answerKey: paper.answerKey || {},
    explanations: paper.explanations || {},
    updatedAt: now,
  });
}

export async function getParentPaperPrivateKey(
  parentUid: string,
  paperId: string
): Promise<{ answerKey: Record<number, OptionChoice>; explanations: Record<number, string> }> {
  const snap = await getDoc(doc(db, 'families', parentUid, 'papers', paperId, 'private', 'answerKey'));
  if (!snap.exists()) return { answerKey: {}, explanations: {} };
  const data = snap.data();
  const answerKey: Record<number, OptionChoice> = {};
  const explanations: Record<number, string> = {};
  for (const [k, v] of Object.entries((data.answerKey || {}) as Record<string, OptionChoice>)) {
    answerKey[Number(k)] = v;
  }
  for (const [k, v] of Object.entries((data.explanations || {}) as Record<string, string>)) {
    explanations[Number(k)] = v;
  }
  return { answerKey, explanations };
}

export async function deleteCloudPaper(parentUid: string, paperId: string): Promise<void> {
  await deleteDoc(doc(db, 'families', parentUid, 'papers', paperId, 'private', 'answerKey')).catch(
    () => {}
  );
  await deleteDoc(doc(db, 'families', parentUid, 'papers', paperId));
}

export function subscribeParentPapers(
  parentUid: string,
  onChange: (papers: PaperRecord[]) => void
): Unsubscribe {
  return onSnapshot(collection(db, 'families', parentUid, 'papers'), (snap) => {
    const list: PaperRecord[] = snap.docs
      .map((d) => {
        const raw = d.data();
        return {
          ...(raw as Omit<PaperRecord, 'answerKey' | 'explanations'>),
          answerKey: {},
          explanations: {},
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    onChange(list);
  });
}

export function subscribeStudentPapers(
  parentUid: string,
  onChange: (papers: PaperRecord[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'families', parentUid, 'papers'),
    where('published', '==', true)
  );
  return onSnapshot(q, (snap) => {
    const list: PaperRecord[] = snap.docs
      .map((d) => {
        const raw = d.data();
        return {
          ...(raw as Omit<PaperRecord, 'answerKey' | 'explanations'>),
          answerKey: {},
          explanations: {},
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    onChange(list);
  });
}

/* ==================== SUBMISSIONS & TELEMETRY ==================== */

export async function submitStudentCloudAttempt(
  parentUid: string,
  submission: Omit<CloudSubmission, 'status'>
): Promise<void> {
  await setDoc(doc(db, 'families', parentUid, 'submissions', submission.id), {
    id: submission.id,
    paperId: submission.paperId,
    paperTitle: submission.paperTitle,
    subject: submission.subject,
    classLevel: submission.classLevel,
    studentId: submission.studentId,
    studentName: submission.studentName,
    answers: submission.answers,
    timeTakenSeconds: submission.timeTakenSeconds,
    entryMethod: submission.entryMethod,
    telemetry: submission.telemetry,
    status: 'pending_review',
    createdAt: submission.createdAt,
  });
}

/**
 * Parent-side authoritative grading: fetches private answerKey (only readable by parent)
 * and writes official weighted SOF scores onto the submission document.
 */
export async function gradePendingCloudSubmission(
  parentUid: string,
  submission: CloudSubmission,
  paper: PaperRecord
): Promise<CloudSubmission> {
  const priv = await getParentPaperPrivateKey(parentUid, paper.id);
  const fullPaper: PaperRecord = {
    ...paper,
    answerKey: priv.answerKey,
    explanations: priv.explanations,
  };

  const graded = gradeAttempt({
    paper: fullPaper,
    answers: submission.answers,
    timeTakenSeconds: submission.timeTakenSeconds,
    entryMethod: submission.entryMethod,
    attemptNumber: 1,
  });

  const gradedAt = new Date().toISOString();
  const patch = {
    status: 'graded' as const,
    score: graded.score,
    maxScore: graded.maxScore,
    correctCount: graded.correctCount,
    wrongCount: graded.wrongCount,
    unattemptedCount: graded.unattemptedCount,
    sectionScores: graded.sectionScores,
    gradedAt,
  };

  await updateDoc(doc(db, 'families', parentUid, 'submissions', submission.id), patch);
  return { ...submission, ...patch };
}

export async function toggleReleaseSubmissionToStudent(
  parentUid: string,
  submission: CloudSubmission,
  release: boolean
): Promise<void> {
  let releasedReview: Record<number, ReleasedQuestionReview> = {};
  if (release) {
    const priv = await getParentPaperPrivateKey(parentUid, submission.paperId);
    for (const [qStr, key] of Object.entries(priv.answerKey)) {
      const q = Number(qStr);
      releasedReview[q] = {
        key,
        ...(priv.explanations[q] ? { explanation: priv.explanations[q] } : {}),
      };
    }
  }

  await updateDoc(doc(db, 'families', parentUid, 'submissions', submission.id), {
    releasedToStudent: release,
    releasedReview: release ? releasedReview : {},
  });
}

export async function deleteCloudSubmission(
  parentUid: string,
  submissionId: string
): Promise<void> {
  await deleteDoc(doc(db, 'families', parentUid, 'submissions', submissionId));
}

export function subscribeParentSubmissions(
  parentUid: string,
  onChange: (subs: CloudSubmission[]) => void
): Unsubscribe {
  return onSnapshot(collection(db, 'families', parentUid, 'submissions'), (snap) => {
    const list = snap.docs
      .map((d) => d.data() as CloudSubmission)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    onChange(list);
  });
}

export function subscribeStudentSubmissions(
  parentUid: string,
  studentId: string,
  onChange: (subs: CloudSubmission[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'families', parentUid, 'submissions'),
    where('studentId', '==', studentId)
  );
  return onSnapshot(q, (snap) => {
    const list = snap.docs
      .map((d) => d.data() as CloudSubmission)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    onChange(list);
  });
}

