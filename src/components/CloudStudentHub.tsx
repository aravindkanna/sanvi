import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  LogOut,
  Play,
  Send,
  Sparkles,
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
} from '../types/olympiad';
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
  const [activePaper, setActivePaper] = useState<PaperRecord | null>(null);
  const [justSubmitted, setJustSubmitted] = useState<string | null>(null);
  const [viewingReleased, setViewingReleased] = useState<CloudSubmission | null>(null);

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

  const handleSubmitExam = async (
    paper: PaperRecord,
    answers: Record<number, AnswerValue>,
    elapsedSeconds: number,
    telemetry: ExamTelemetry
  ) => {
    const subId = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await submitStudentCloudAttempt(session.parentUid, {
      id: subId,
      paperId: paper.id,
      paperTitle: paper.title,
      subject: paper.subject,
      classLevel: paper.classLevel,
      studentId: session.studentId,
      studentName: session.studentName,
      answers,
      timeTakenSeconds: elapsedSeconds,
      entryMethod: 'digital_exam',
      telemetry,
      createdAt: new Date().toISOString(),
    });
    setActivePaper(null);
    setJustSubmitted(paper.title);
  };

  if (activePaper) {
    return (
      <InteractiveExamView
        paper={activePaper}
        studentName={session.studentName}
        onExit={() => setActivePaper(null)}
        onSubmit={(ans, elapsed, telemetry) => {
          void handleSubmitExam(activePaper, ans, elapsed, telemetry);
        }}
      />
    );
  }

  // Released Scorecard View (only available after Parent clicks "Release to Student"!)
  if (viewingReleased) {
    const pct =
      viewingReleased.maxScore && viewingReleased.score !== undefined
        ? Math.round((viewingReleased.score / viewingReleased.maxScore) * 100)
        : 0;
    const review = viewingReleased.releasedReview || {};
    const qNums = Object.keys(review)
      .map(Number)
      .sort((a, b) => a - b);

    return (
      <div className="min-h-screen py-6 px-4">
        <div className="max-w-4xl mx-auto space-y-5">
          <button
            type="button"
            onClick={() => setViewingReleased(null)}
            className="btn-3d px-4 py-2 rounded-2xl bg-white border-2 border-indigo-100 border-b-4 text-sm font-bold text-slate-700 cursor-pointer"
          >
            ← Back to My Quests
          </button>

          <div className="rounded-3xl bg-white border-2 border-indigo-100 p-6 flex flex-wrap items-center justify-between gap-4 shadow-md">
            <div className="flex items-center gap-4">
              <OllieOwl mood={pct >= 70 ? 'celebrate' : 'cheer'} size={86} />
              <div>
                <h1 className="text-2xl font-bold text-slate-900">
                  {viewingReleased.paperTitle}
                </h1>
                <p className="text-sm text-slate-500">
                  Great job, {session.studentName}! Time: {formatDuration(viewingReleased.timeTakenSeconds)}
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {qNums.map((q) => {
              const stu = viewingReleased.answers[q] || '';
              const item = review[q];
              const ok = stu && stu === item.key;
              return (
                <div
                  key={q}
                  className={`rounded-2xl p-3.5 border-2 text-xs space-y-1 ${
                    ok
                      ? 'bg-emerald-50/60 border-emerald-200'
                      : 'bg-rose-50/60 border-rose-200'
                  }`}
                >
                  <div className="flex justify-between font-bold">
                    <span>Q{q}</span>
                    <span className="font-mono-tabular">
                      You: {stu || '—'} · Answer: {item.key}
                    </span>
                  </div>
                  {item.explanation && <p className="text-slate-600">{item.explanation}</p>}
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
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <OllieOwl mood="wave" size={44} />
            <div>
              <div className="font-display text-lg font-bold text-slate-900">
                {session.studentName}&apos;s Exam Hall
              </div>
              <div className="text-xs font-bold text-indigo-600">
                Class {session.classLevel} · Connected to Parent Dashboard
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="btn-3d inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border-2 border-slate-200 border-b-4 text-xs font-bold text-slate-600 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Switch Account
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-6 space-y-6">
        {justSubmitted && (
          <div className="rounded-3xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white p-6 flex flex-wrap items-center justify-between gap-4 shadow-md">
            <div className="flex items-center gap-4">
              <OllieOwl mood="celebrate" size={76} />
              <div>
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <Send className="w-5 h-5" />
                  Awesome Job, {session.studentName}!
                </h2>
                <p className="text-sm text-emerald-50">
                  Your answers for <strong>{justSubmitted}</strong> have been sent to your parent&apos;s dashboard!
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setJustSubmitted(null)}
              className="px-4 py-2 rounded-xl bg-white text-emerald-800 text-xs font-bold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Assigned Quests */}
        <section className="space-y-3">
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-600" />
            My Assigned Olympiad Quests ({papers.length})
          </h2>

          {papers.length === 0 ? (
            <div className="rounded-3xl bg-white border-2 border-indigo-100 p-10 text-center space-y-2">
              <div className="flex justify-center">
                <OllieOwl mood="think" size={80} />
              </div>
              <p className="text-base font-bold text-slate-800">
                No papers assigned yet!
              </p>
              <p className="text-xs text-slate-500">
                Ask your parent to publish starter mocks or scan a workbook paper in the Parent Command Center.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {papers.map((p) => {
                const sub = SUBJECTS[p.subject];
                const maxMarks = getMaxMarks(p.sections);
                const hasQs = Boolean(p.questions && p.questions.length > 0);
                return (
                  <article
                    key={p.id}
                    className="rounded-3xl bg-white border-2 border-indigo-100 overflow-hidden shadow-sm flex flex-col justify-between"
                  >
                    <div>
                      <div className={`h-2.5 bg-gradient-to-r ${sub.ribbonClass}`} />
                      <div className="p-5 space-y-2">
                        <span
                          className={`inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-xs font-bold border ${sub.badgeClass}`}
                        >
                          {sub.emoji} Class {p.classLevel} {p.subject}
                        </span>
                        <h3 className="text-lg font-bold text-slate-900">{p.title}</h3>
                        <p className="text-xs font-bold text-slate-500">
                          {p.questions?.length || p.questionCount} Questions · {maxMarks} Marks · ⏱{' '}
                          {p.durationMinutes} min
                        </p>
                      </div>
                    </div>

                    <div className="px-5 pb-5">
                      <button
                        type="button"
                        disabled={!hasQs}
                        onClick={() => setActivePaper(p)}
                        className="btn-3d w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-sm font-bold hover:bg-indigo-700 cursor-pointer disabled:opacity-45"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        {hasQs ? 'Start Interactive Exam' : 'Waiting for Questions…'}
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
              My Submitted Tests ({submissions.length})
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
    </div>
  );
};
