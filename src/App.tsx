import React, { useCallback, useEffect, useState } from 'react';
import { Dashboard } from './components/Dashboard';
import { ExamRoom } from './components/ExamRoom';
import { OllieOwl } from './components/OllieOwl';
import { ParentPortal } from './components/ParentPortal';
import { PinGate } from './components/PinGate';
import { PrintableOmr } from './components/PrintableOmr';
import { ResultReport } from './components/ResultReport';
import { clearSession, loadSession, saveSession } from './lib/auth';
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
import { gradeAttempt } from './lib/grading';
import type {
  AnswerValue,
  AppSettings,
  AttemptRecord,
  EntryMethod,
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
  const [role, setRole] = useState<UserRole | null>(null);
  const [papers, setPapers] = useState<PaperRecord[]>([]);
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [view, setView] = useState<ViewState>({ kind: 'dashboard' });

  const refreshData = useCallback(async () => {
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
    (async () => {
      await ensureStarterPapersSeeded();
      await refreshData();
      if (active) {
        setRole(loadSession());
        setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshData]);

  const handleUnlock = (unlockedRole: UserRole) => {
    saveSession(unlockedRole);
    setRole(unlockedRole);
    setView({ kind: 'dashboard' });
  };

  const handleLogout = () => {
    clearSession();
    setRole(null);
    setView({ kind: 'dashboard' });
  };

  const handleCompleteAttempt = async (
    paper: PaperRecord,
    answers: Record<number, AnswerValue>,
    elapsedSeconds: number,
    entryMethod: EntryMethod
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
    await saveAttempt(graded);
    await refreshData();
    setView({ kind: 'result', paperId: paper.id, attemptId: graded.id });
  };

  const handleDeleteAttempt = async (attemptId: string) => {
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

  if (!role) {
    return <PinGate settings={settings} onUnlock={handleUnlock} />;
  }

  if (view.kind === 'parent' && role === 'admin') {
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
          await refreshData();
        }}
        onDeletePaper={async (paperId) => {
          await deletePaper(paperId);
          await refreshData();
        }}
        onRefreshAll={refreshData}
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
          onCompleteAttempt={(ans, elapsed, method) => {
            void handleCompleteAttempt(paper, ans, elapsed, method);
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
          role={role}
          onBack={() => setView({ kind: 'dashboard' })}
          onSelectAttempt={(att) =>
            setView({ kind: 'result', paperId: paper.id, attemptId: att.id })
          }
          onRetake={() => setView({ kind: 'exam', paperId: paper.id })}
          onDeleteAttempt={(id) => void handleDeleteAttempt(id)}
        />
      );
    }
  }

  return (
    <Dashboard
      settings={settings}
      role={role}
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
      onLogout={handleLogout}
    />
  );
};

export default App;
