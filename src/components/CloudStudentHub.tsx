import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  HelpCircle,
  LogOut,
  Play,
  Rocket,
  Send,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';
import { getMaxMarks, SUBJECTS } from '../constants/sofSchemes';
import {
  subscribeStudentPapers,
  subscribeStudentSubmissions,
  submitStudentCloudAttempt,
} from '../lib/cloudStore';
import { formatDuration } from '../lib/grading';
import type {
  AnswerValue,
  CloudStudentSession,
  CloudSubmission,
  ExamTelemetry,
  PaperRecord,
  SubjectCode,
} from '../types/olympiad';
import { HowToUseModal } from './HowToUseModal';
import { InteractiveExamView } from './InteractiveExamView';
import { OllieOwl } from './OllieOwl';

interface CloudStudentHubProps {
  session: CloudStudentSession;
  onSignOut: () => void;
}

export const CloudStudentHub: React.FC<CloudStudentHubProps> = ({
  session,
  onSignOut,
}) => {
  const [papers, setPapers] = useState<PaperRecord[]>([]);
  const [submissions, setSubmissions] = useState<CloudSubmission[]>([]);
  const [briefingPaper, setBriefingPaper] = useState<PaperRecord | null>(null);
  const [activePaper, setActivePaper] = useState<PaperRecord | null>(null);
  const [justSubmitted, setJustSubmitted] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string>('');
  const [viewingReleased, setViewingReleased] = useState<CloudSubmission | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong' | 'correct'>('all');
  const [subjectFilter, setSubjectFilter] = useState<SubjectCode | 'ALL'>('ALL');
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const unsubPapers = subscribeStudentPapers(session.parentUid, setPapers);
    const unsubSubs = subscribeStudentSubmissions(
      session.parentUid,
      session.studentId,
      setSubmissions
    );
    return () => {
      unsubPapers();
      unsubSubs();
    };
  }, [session.parentUid, session.studentId]);

  const availableSubjects = useMemo(() => {
    const set = new Set<SubjectCode>(papers.map((p) => p.subject));
    return Array.from(set);
  }, [papers]);

  const filteredPapers = useMemo(() => {
    const list =
      subjectFilter === 'ALL'
        ? papers
        : papers.filter((p) => p.subject === subjectFilter);
    // Prioritize papers matching the student's class first
    return [...list].sort((a, b) => {
      const aMatch = a.classLevel === session.classLevel ? 0 : 1;
      const bMatch = b.classLevel === session.classLevel ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [papers, subjectFilter, session.classLevel]);

  // Real data-driven Explorer XP (never fake!)
  const totalXp = useMemo(() => {
    return submissions.reduce((sum, s) => {
      const base = 30;
      const bonus = s.releasedToStudent && s.correctCount ? s.correctCount * 2 : 0;
      return sum + base + bonus;
    }, 0);
  }, [submissions]);

  const handleSubmitExam = async (
    paper: PaperRecord,
    answers: Record<number, AnswerValue>,
    elapsedSeconds: number,
    telemetry: ExamTelemetry
  ): Promise<void> => {
    setSubmitError('');
    const subId = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    try {
      await submitStudentCloudAttempt(session.parentUid, {
        id: subId,
        paperId: paper.id,
        paperTitle: paper.title,
        subject: paper.subject,
        classLevel: paper.classLevel,
        studentId: session.studentId,
        studentName: session.studentName,
        answers,
        timeTakenSeconds: Math.max(0, Math.round(elapsedSeconds)),
        entryMethod: 'digital_exam',
        telemetry,
        createdAt: new Date().toISOString(),
      });
      setActivePaper(null);
      setJustSubmitted(paper.title);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not reach the server. Check your Wi-Fi and tap Submit again!';
      setSubmitError(msg);
      throw err;
    }
  };

  // Active Interactive Exam
  if (activePaper) {
    return (
      <InteractiveExamView
        paper={activePaper}
        studentName={session.studentName}
        submitError={submitError}
        onExit={() => {
          setSubmitError('');
          setActivePaper(null);
        }}
        onSubmit={(ans, elapsed, telemetry) =>
          handleSubmitExam(activePaper, ans, elapsed, telemetry)
        }
      />
    );
  }

  // Friendly Pre-Exam Briefing Screen (calm transition before timer starts!)
  if (briefingPaper) {
    const sub = SUBJECTS[briefingPaper.subject];
    const maxMarks = getMaxMarks(briefingPaper.sections);
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="w-full max-w-lg rounded-3xl bg-white border-2 border-indigo-100 shadow-xl overflow-hidden">
          <div className={`h-3 bg-gradient-to-r ${sub.ribbonClass}`} />
          <div className="p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-4">
              <div className="animate-float shrink-0">
                <OllieOwl mood="cheer" size={76} />
              </div>
              <div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${sub.badgeClass}`}
                >
                  {sub.emoji} Class {briefingPaper.classLevel} {briefingPaper.subject}
                </span>
                <h1 className="text-xl font-bold text-slate-900 mt-1">{briefingPaper.title}</h1>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-2xl bg-indigo-50 border border-indigo-100 p-3">
                <div className="font-mono-tabular text-lg font-bold text-indigo-800">
                  {briefingPaper.questions?.length || briefingPaper.questionCount}
                </div>
                <div className="text-[11px] font-bold text-slate-500">Questions</div>
              </div>
              <div className="rounded-2xl bg-amber-50 border border-amber-100 p-3">
                <div className="font-mono-tabular text-lg font-bold text-amber-800">
                  {briefingPaper.durationMinutes}m
                </div>
                <div className="text-[11px] font-bold text-slate-500">Time Limit</div>
              </div>
              <div className="rounded-2xl bg-emerald-50 border border-emerald-100 p-3">
                <div className="font-mono-tabular text-lg font-bold text-emerald-800">
                  {maxMarks}
                </div>
                <div className="text-[11px] font-bold text-slate-500">Max Marks</div>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs sm:text-sm text-slate-700">
              <div className="font-bold text-slate-900">Ollie&apos;s Quick Tips:</div>
              <ul className="space-y-1.5 list-disc pl-5">
                <li>
                  <strong>No negative marking!</strong> Give every question your best try.
                </li>
                <li>
                  Use <strong>Flag for Review</strong> to mark tricky puzzles and come back later.
                </li>
                <li>
                  Your answers save automatically even if you accidentally refresh the page.
                </li>
              </ul>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setBriefingPaper(null)}
                className="px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-xs sm:text-sm font-bold text-slate-700 cursor-pointer"
              >
                ← Back
              </button>
              <button
                type="button"
                onClick={() => {
                  const chosen = briefingPaper;
                  setBriefingPaper(null);
                  setActivePaper(chosen);
                }}
                className="btn-3d flex-1 inline-flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-sm sm:text-base font-bold hover:bg-indigo-700 cursor-pointer"
              >
                <Rocket className="w-4 h-4" />
                I&apos;m Ready — Start Quest!
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Released Scorecard View (only available after Parent clicks "Release to Student"!)
  if (viewingReleased) {
    const pct =
      viewingReleased.maxScore && viewingReleased.score !== undefined
        ? Math.round((viewingReleased.score / viewingReleased.maxScore) * 100)
        : 0;
    const review = viewingReleased.releasedReview || {};
    const allQNums = Object.keys(review)
      .map(Number)
      .sort((a, b) => a - b);

    const visibleQNums = allQNums.filter((q) => {
      const stu = viewingReleased.answers[q] || '';
      const ok = Boolean(stu && stu === review[q].key);
      if (reviewFilter === 'wrong') return !ok;
      if (reviewFilter === 'correct') return ok;
      return true;
    });

    return (
      <div className="min-h-screen py-6 px-4">
        <div className="max-w-4xl mx-auto space-y-5">
          <button
            type="button"
            onClick={() => {
              setViewingReleased(null);
              setReviewFilter('all');
            }}
            className="btn-3d px-4 py-2 rounded-2xl bg-white border-2 border-indigo-100 border-b-4 text-sm font-bold text-slate-700 cursor-pointer"
          >
            ← Back to My Quests
          </button>

          <div className="rounded-3xl bg-white border-2 border-indigo-100 p-6 flex flex-wrap items-center justify-between gap-4 shadow-md">
            <div className="flex items-center gap-4">
              <OllieOwl mood={pct >= 70 ? 'celebrate' : 'cheer'} size={86} />
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  {viewingReleased.paperTitle}
                </h1>
                <p className="text-sm text-slate-500">
                  Awesome effort, {session.studentName}! Time:{' '}
                  {formatDuration(viewingReleased.timeTakenSeconds)}
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-indigo-50 border-2 border-indigo-200 px-6 py-3 text-center">
              <div className="font-mono-tabular text-3xl font-bold text-indigo-900">
                {viewingReleased.score}/{viewingReleased.maxScore}
              </div>
              <div className="text-sm font-bold text-emerald-700">{pct}% Score</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['all', `All (${allQNums.length})`],
                ['wrong', 'Fix Mistakes'],
                ['correct', 'Correct ✓'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setReviewFilter(key)}
                className={`px-4 py-2 rounded-2xl text-xs font-bold border-2 cursor-pointer ${
                  reviewFilter === key
                    ? 'bg-indigo-600 border-indigo-700 text-white'
                    : 'bg-white border-indigo-100 text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visibleQNums.map((q) => {
              const stu = viewingReleased.answers[q] || '';
              const item = review[q];
              const ok = stu && stu === item.key;
              return (
                <div
                  key={q}
                  className={`rounded-2xl p-4 border-2 text-xs space-y-1.5 ${
                    ok
                      ? 'bg-emerald-50/60 border-emerald-200'
                      : 'bg-rose-50/60 border-rose-200'
                  }`}
                >
                  <div className="flex justify-between font-bold text-sm">
                    <span>Question {q}</span>
                    <span className="font-mono-tabular text-xs">
                      You: {stu || 'Skipped'} · Answer: {item.key}
                    </span>
                  </div>
                  {item.explanation && (
                    <p className="text-slate-700 leading-relaxed">{item.explanation}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-14">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b-2 border-indigo-100">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <OllieOwl mood="wave" size={44} />
            <div>
              <div className="font-display text-lg font-bold text-slate-900">
                Hi, {session.studentName}!
              </div>
              <div className="text-xs font-bold text-indigo-600">
                Class {session.classLevel} Explorer · {totalXp} XP
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="btn-3d inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-amber-50 border-2 border-amber-200 border-b-4 text-xs font-bold text-amber-900 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              How to Play
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="btn-3d inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border-2 border-slate-200 border-b-4 text-xs font-bold text-slate-600 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Switch User
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-6 space-y-6">
        {/* Joyful Progress Strip */}
        <div className="rounded-3xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white p-5 flex flex-wrap items-center justify-between gap-4 shadow-md">
          <div className="space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider text-indigo-200">
              Olympiad Adventure
            </div>
            <h1 className="text-xl sm:text-2xl font-bold">
              Pick a Quest &amp; Beat Your Best Score!
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white/15 px-4 py-2 text-center">
              <div className="font-mono-tabular text-lg font-bold flex items-center justify-center gap-1">
                <Star className="w-4 h-4 text-amber-300 fill-amber-300" />
                {totalXp} XP
              </div>
              <div className="text-[11px] text-indigo-100">Explorer XP</div>
            </div>
            <div className="rounded-2xl bg-white/15 px-4 py-2 text-center">
              <div className="font-mono-tabular text-lg font-bold">{submissions.length}</div>
              <div className="text-[11px] text-indigo-100">Tests Done</div>
            </div>
          </div>
        </div>

        {justSubmitted && (
          <div className="rounded-3xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white p-6 flex flex-wrap items-center justify-between gap-4 shadow-md">
            <div className="flex items-center gap-4">
              <OllieOwl mood="celebrate" size={76} />
              <div>
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <Send className="w-5 h-5" />
                  Way to Go, {session.studentName}!
                </h2>
                <p className="text-sm text-emerald-50">
                  Your answers for <strong>{justSubmitted}</strong> were sent to your parent! Ask
                  them to release your scorecard when you&apos;re ready to check it together.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setJustSubmitted(null)}
              className="px-4 py-2 rounded-xl bg-white text-emerald-800 text-xs font-bold cursor-pointer"
            >
              Awesome!
            </button>
          </div>
        )}

        {/* Assigned Quests */}
        <section className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-600" />
              My Practice Quests ({filteredPapers.length})
            </h2>

            {availableSubjects.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSubjectFilter('ALL')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    subjectFilter === 'ALL'
                      ? 'bg-indigo-600 border-indigo-700 text-white'
                      : 'bg-white border-indigo-100 text-slate-600'
                  }`}
                >
                  All
                </button>
                {availableSubjects.map((code) => {
                  const meta = SUBJECTS[code];
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setSubjectFilter(code)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        subjectFilter === code
                          ? 'bg-indigo-600 border-indigo-700 text-white'
                          : 'bg-white border-indigo-100 text-slate-600'
                      }`}
                    >
                      {meta.emoji} {code}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {filteredPapers.length === 0 ? (
            <div className="rounded-3xl bg-white border-2 border-indigo-100 p-10 text-center space-y-2">
              <div className="flex justify-center">
                <OllieOwl mood="think" size={80} />
              </div>
              <p className="text-base font-bold text-slate-800">No tests assigned yet!</p>
              <p className="text-xs text-slate-500">
                Ask your parent to click &ldquo;Load 4 Starter Mocks&rdquo; or upload a workbook
                paper in their Parent Dashboard.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredPapers.map((p) => {
                const sub = SUBJECTS[p.subject];
                const maxMarks = getMaxMarks(p.sections);
                const hasQs = Boolean(p.questions && p.questions.length > 0);
                const attemptCount = submissions.filter((s) => s.paperId === p.id).length;
                const matchesClass = p.classLevel === session.classLevel;

                return (
                  <article
                    key={p.id}
                    className="rounded-3xl bg-white border-2 border-indigo-100 overflow-hidden shadow-sm flex flex-col justify-between"
                  >
                    <div>
                      <div className={`h-2.5 bg-gradient-to-r ${sub.ribbonClass}`} />
                      <div className="p-5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-xs font-bold border ${sub.badgeClass}`}
                          >
                            {sub.emoji} Class {p.classLevel} {p.subject}
                          </span>
                          {matchesClass && (
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                              ★ For Your Class
                            </span>
                          )}
                        </div>
                        <h3 className="text-lg font-bold text-slate-900">{p.title}</h3>
                        <p className="text-xs font-bold text-slate-500">
                          {p.questions?.length || p.questionCount} Questions · {maxMarks} Marks · ⏱{' '}
                          {p.durationMinutes} min
                          {attemptCount > 0 ? ` · Tried ${attemptCount}×` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="px-5 pb-5">
                      <button
                        type="button"
                        disabled={!hasQs}
                        onClick={() => setBriefingPaper(p)}
                        className="btn-3d w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-sm font-bold hover:bg-indigo-700 cursor-pointer disabled:opacity-45"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        {hasQs
                          ? attemptCount > 0
                            ? 'Retake & Beat My Score!'
                            : 'Start Quest'
                          : 'Ask Parent to Refresh Paper'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* My Submissions Status */}
        {submissions.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              My Completed Tests ({submissions.length})
            </h2>
            <div className="space-y-2.5">
              {submissions.map((sub) => (
                <div
                  key={sub.id}
                  className="rounded-2xl bg-white border-2 border-indigo-100 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900">{sub.paperTitle}</div>
                    <div className="text-xs text-slate-500 flex items-center gap-2">
                      <span>{new Date(sub.createdAt).toLocaleDateString()}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {formatDuration(sub.timeTakenSeconds)}
                      </span>
                    </div>
                  </div>
                  {sub.releasedToStudent && sub.score !== undefined ? (
                    <button
                      type="button"
                      onClick={() => setViewingReleased(sub)}
                      className="btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 border-b-4 border-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Score: {sub.score}/{sub.maxScore} — Review →
                    </button>
                  ) : (
                    <span className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                      📬 Sent to Parent for Review
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <HowToUseModal
        open={showGuide}
        defaultAudience="student"
        onClose={() => setShowGuide(false)}
      />
    </div>
  );
};
