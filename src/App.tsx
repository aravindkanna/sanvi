import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { CloudAuthGate } from './components/CloudAuthGate';
import { CloudParentDashboard } from './components/CloudParentDashboard';
import { CloudStudentHub } from './components/CloudStudentHub';
import { Dashboard } from './components/Dashboard';
import { ExamRoom } from './components/ExamRoom';
import { OllieOwl } from './components/OllieOwl';
import { ParentPortal } from './components/ParentPortal';
import { PrintableOmr } from './components/PrintableOmr';
import { ResultReport } from './components/ResultReport';
import { clearSession, loadSession, saveSession } from './lib/auth';
import {
  finalizeParentRedirectSignIn,
  loadLocalCloudStudentSession,
  signOutCloud,
} from './lib/cloudStore';
import {
  deleteAttempt,
  deletePaper,
  ensureStarterPapersSeeded,
  getSettings,
  listAttempts,
  listPapers,
  saveAttempt,
  savePaper,
  saveSettings,
} from './lib/db';
import { auth } from './lib/firebase';
import { gradeAttempt } from './lib/grading';
import type {
  AnswerValue,
  AppSettings,
  AttemptRecord,
  CloudStudentSession,
  EntryMethod,
  ExamTelemetry,
  PaperRecord,
  UserRole,
} from './types/olympiad';

type ViewState =
  | { kind: 'dashboard' }
  | { kind: 'exam'; paperId: string }
  | { kind: 'print_omr'; paperId: string; returnTo: 'dashboard' | 'exam' }
  | { kind: 'result'; paperId: string; attemptId: string }
  | { kind: 'parent' };

export const App: React.FC = () => {
  const [booting, setBooting] = useState(true);
  const [settings, setSettings] = useState<AppSettings | null>(null);

  // Cloud auth state (Firebase Auth)
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudStudentSession, setCloudStudentSession] =
    useState<CloudStudentSession | null>(null);

  // Local offline fallback state
  const [localRole, setLocalRole] = useState<UserRole | null>(null);
  const [papers, setPapers] = useState<PaperRecord[]>([]);
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [view, setView] = useState<ViewState>({ kind: 'dashboard' });

  const refreshLocalData = useCallback(async () => {
    const [nextSettings, nextPapers, nextAttempts] = await Promise.all([
      getSettings(),
      listPapers(),
      listAttempts(),
    ]);
    setSettings(nextSettings);
    setPapers(nextPapers);
    setAttempts(nextAttempts);
  }, []);

  useEffect(() => {
    let active = true;
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      if (!active) return;
      setFirebaseUser(fbUser);
      if (fbUser && fbUser.isAnonymous) {
        setCloudStudentSession(loadLocalCloudStudentSession());
      } else {
        setCloudStudentSession(null);
      }
    });

    (async () => {
      await finalizeParentRedirectSignIn();
      await ensureStarterPapersSeeded();
      await refreshLocalData();
      if (active) {
        setLocalRole(loadSession());
        setBooting(false);
      }
    })();

    return () => {
      active = false;
      unsubAuth();
    };
  }, [refreshLocalData]);

  const handleLocalUnlock = (unlockedRole: UserRole) => {
    saveSession(unlockedRole);
    setLocalRole(unlockedRole);
    setView({ kind: 'dashboard' });
  };

  const handleLocalLogout = () => {
    clearSession();
    setLocalRole(null);
    setView({ kind: 'dashboard' });
  };

  const handleCloudSignOut = async () => {
    await signOutCloud();
    setFirebaseUser(null);
    setCloudStudentSession(null);
  };

  const handleCompleteLocalAttempt = async (
    paper: PaperRecord,
    answers: Record<number, AnswerValue>,
    elapsedSeconds: number,
    entryMethod: EntryMethod,
    telemetry?: ExamTelemetry
  ) => {
    const prior = attempts.filter((a) => a.paperId === paper.id);
    const nextAttemptNum =
      prior.reduce((max, a) => Math.max(max, a.attemptNumber), 0) + 1;

    const graded = gradeAttempt({
      paper,
      answers,
      timeTakenSeconds: elapsedSeconds,
      entryMethod,
      attemptNumber: nextAttemptNum,
    });
    if (telemetry) graded.telemetry = telemetry;
    await saveAttempt(graded);
    await refreshLocalData();
    setView({ kind: 'result', paperId: paper.id, attemptId: graded.id });
  };

  const handleDeleteLocalAttempt = async (attemptId: string) => {
    await deleteAttempt(attemptId);
    const updated = await listAttempts();
    setAttempts(updated);
    if (view.kind === 'result' && view.attemptId === attemptId) {
      const sibling = updated.find((a) => a.paperId === view.paperId);
      if (sibling) {
        setView({ kind: 'result', paperId: view.paperId, attemptId: sibling.id });
      } else {
        setView({ kind: 'dashboard' });
      }
    }
  };

  if (booting || !settings) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6">
        <div className="animate-float">
          <OllieOwl mood="wave" size={88} />
        </div>
        <p className="font-display text-lg font-bold text-indigo-700">
          Preparing Olympiad Prep Studio…
        </p>
      </div>
    );
  }

  // 1. Cloud Parent Session (Google or Email/Password Firebase Auth)
  if (firebaseUser && !firebaseUser.isAnonymous) {
    return (
      <CloudParentDashboard
        user={firebaseUser}
        onSignOut={() => void handleCloudSignOut()}
      />
    );
  }

  // 2. Cloud Student Session (Anonymous Firebase Auth + verified Family Code/PIN)
  if (firebaseUser && firebaseUser.isAnonymous && cloudStudentSession) {
    return (
      <CloudStudentHub
        session={cloudStudentSession}
        onSignOut={() => void handleCloudSignOut()}
      />
    );
  }

  // 3. No active Cloud or Local session -> CloudAuthGate (Student Code / Parent Google / Offline PIN)
  if (!localRole) {
    return (
      <CloudAuthGate
        settings={settings}
        onLocalUnlock={handleLocalUnlock}
        onCloudParentUnlock={() => {
          // onAuthStateChanged updates firebaseUser automatically
        }}
        onCloudStudentUnlock={(sess) => setCloudStudentSession(sess)}
      />
    );
  }

  // 4. Local Offline Mode views
  if (view.kind === 'parent' && localRole === 'admin') {
    return (
      <ParentPortal
        settings={settings}
        papers={papers}
        onBack={() => setView({ kind: 'dashboard' })}
        onSaveSettings={async (next) => {
          await saveSettings(next);
          setSettings(next);
        }}
        onSavePaper={async (paper, pdfBytes) => {
          await savePaper(paper, pdfBytes);
          await refreshLocalData();
        }}
        onDeletePaper={async (paperId) => {
          await deletePaper(paperId);
          await refreshLocalData();
        }}
        onRefreshAll={refreshLocalData}
      />
    );
  }

  if (view.kind === 'print_omr') {
    const paper = papers.find((p) => p.id === view.paperId);
    if (paper) {
      return (
        <PrintableOmr
          paper={paper}
          studentName={settings.studentName}
          onBack={() =>
            setView(
              view.returnTo === 'exam'
                ? { kind: 'exam', paperId: paper.id }
                : { kind: 'dashboard' }
            )
          }
        />
      );
    }
  }

  if (view.kind === 'exam') {
    const paper = papers.find((p) => p.id === view.paperId);
    if (paper) {
      return (
        <ExamRoom
          paper={paper}
          studentName={settings.studentName}
          onExit={() => setView({ kind: 'dashboard' })}
          onPrintOmr={() =>
            setView({ kind: 'print_omr', paperId: paper.id, returnTo: 'exam' })
          }
          onCompleteAttempt={(ans, elapsed, method, telemetry) => {
            void handleCompleteLocalAttempt(paper, ans, elapsed, method, telemetry);
          }}
        />
      );
    }
  }

  if (view.kind === 'result') {
    const paper = papers.find((p) => p.id === view.paperId);
    const attempt = attempts.find((a) => a.id === view.attemptId);
    if (paper && attempt) {
      return (
        <ResultReport
          paper={paper}
          attempt={attempt}
          paperAttempts={attempts.filter((a) => a.paperId === paper.id)}
          studentName={settings.studentName}
          role={localRole}
          onBack={() => setView({ kind: 'dashboard' })}
          onSelectAttempt={(att) =>
            setView({ kind: 'result', paperId: paper.id, attemptId: att.id })
          }
          onRetake={() => setView({ kind: 'exam', paperId: paper.id })}
          onDeleteAttempt={(id) => void handleDeleteLocalAttempt(id)}
        />
      );
    }
  }

  return (
    <Dashboard
      settings={settings}
      role={localRole}
      papers={papers}
      attempts={attempts}
      onStartPaper={(paper) => setView({ kind: 'exam', paperId: paper.id })}
      onPrintOmr={(paper) =>
        setView({ kind: 'print_omr', paperId: paper.id, returnTo: 'dashboard' })
      }
      onOpenLastResult={(paper, attempt) =>
        setView({ kind: 'result', paperId: paper.id, attemptId: attempt.id })
      }
      onOpenParentPortal={() => setView({ kind: 'parent' })}
      onLogout={handleLocalLogout}
    />
  );
};

export default App;
