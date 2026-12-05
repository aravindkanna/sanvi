import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  History,
  ListOrdered,
  Repeat2,
  X,
  XCircle,
} from 'lucide-react';
import { formatDuration } from '../lib/grading';
import type { CloudSubmission, OptionChoice } from '../types/olympiad';

interface TelemetryAnalyticsModalProps {
  open: boolean;
  submission: CloudSubmission | null;
  answerKey: Record<number, OptionChoice>;
  explanations: Record<number, string>;
  onClose: () => void;
  onToggleRelease: (release: boolean) => Promise<void>;
}

export const TelemetryAnalyticsModal: React.FC<TelemetryAnalyticsModalProps> = ({
  open,
  submission,
  answerKey,
  explanations,
  onClose,
  onToggleRelease,
}) => {
  const [sortBySlowest, setSortBySlowest] = useState(false);
  const [releasing, setReleasing] = useState(false);

  const timeEntries = useMemo(() => {
    if (!submission) return [];
    const msMap = submission.telemetry?.timePerQuestionMs || {};
    const qNums = Array.from(
      new Set([
        ...Object.keys(msMap).map(Number),
        ...Object.keys(submission.answers || {}).map(Number),
        ...Object.keys(answerKey).map(Number),
      ])
    )
      .filter((n) => n >= 1)
      .sort((a, b) => a - b);

    const rows = qNums.map((q) => {
      const ms = msMap[q] || 0;
      const secs = Math.round(ms / 1000);
      const stu = submission.answers[q] || '';
      const key = answerKey[q];
      const correct = Boolean(stu && key && stu === key);
      const skipped = !stu;
      const visits = submission.telemetry?.visitCounts?.[q] || 0;
      return { q, secs, stu, key, correct, skipped, visits };
    });

    if (sortBySlowest) {
      return [...rows].sort((a, b) => b.secs - a.secs);
    }
    return rows;
  }, [submission, answerKey, sortBySlowest]);

  if (!open || !submission) return null;

  const pct =
    submission.maxScore && submission.maxScore > 0 && submission.score !== undefined
      ? Math.round((submission.score / submission.maxScore) * 100)
      : 0;

  const maxSecs = Math.max(10, ...timeEntries.map((r) => r.secs));
  const avgSecs =
    timeEntries.length > 0
      ? Math.round(timeEntries.reduce((s, r) => s + r.secs, 0) / timeEntries.length)
      : 0;

  const slowTraps = timeEntries.filter((r) => r.secs >= Math.max(90, avgSecs * 1.8));
  const changes = submission.telemetry?.answerChanges || [];
  const rightToWrong = changes.filter(
    (c) => c.from && answerKey[c.q] && c.from === answerKey[c.q] && c.to !== answerKey[c.q]
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-5xl max-h-[94vh] rounded-3xl bg-white border-2 border-indigo-100 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-indigo-600 to-violet-600 text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-indigo-100">
              Parent Exam Telemetry &amp; Analytics
            </div>
            <h2 className="text-xl font-bold">
              {submission.studentName} — {submission.paperTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={releasing}
              onClick={async () => {
                setReleasing(true);
                try {
                  await onToggleRelease(!submission.releasedToStudent);
                } finally {
                  setReleasing(false);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                submission.releasedToStudent
                  ? 'bg-emerald-400 text-emerald-950'
                  : 'bg-white text-indigo-700'
              }`}
            >
              {submission.releasedToStudent ? (
                <>
                  <Eye className="w-4 h-4" />
                  Released to {submission.studentName}
                </>
              ) : (
                <>
                  <EyeOff className="w-4 h-4" />
                  Release Scorecard to {submission.studentName}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Analytics Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1">
          {Object.keys(answerKey).length === 0 && (
            <div className="rounded-2xl bg-amber-50 border-2 border-amber-200 px-4 py-3 text-xs sm:text-sm font-bold text-amber-900">
              ⚠ No answer key was saved for this paper yet—so scores show 0. Go to Test Library →
              Edit this paper → Step 3 to paste or snap the answer key!
            </div>
          )}

          {/* Top KPI Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-4 text-center">
              <div className="text-xs font-bold text-indigo-700">Weighted Score</div>
              <div className="font-mono-tabular text-2xl font-bold text-indigo-950 mt-1">
                {submission.score ?? '—'}/{submission.maxScore ?? '—'} ({pct}%)
              </div>
            </div>
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-center">
              <div className="text-xs font-bold text-emerald-700">Correct / Wrong / Skip</div>
              <div className="font-mono-tabular text-xl font-bold text-emerald-950 mt-1">
                {submission.correctCount ?? 0} / {submission.wrongCount ?? 0} /{' '}
                {submission.unattemptedCount ?? 0}
              </div>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-center">
              <div className="text-xs font-bold text-slate-600">Total / Avg per Q</div>
              <div className="font-mono-tabular text-xl font-bold text-slate-900 mt-1">
                {formatDuration(submission.timeTakenSeconds)} · {avgSecs}s
              </div>
            </div>
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-center">
              <div className="text-xs font-bold text-amber-800">Answer Flips</div>
              <div className="font-mono-tabular text-xl font-bold text-amber-950 mt-1">
                {changes.length}{' '}
                <span className="text-xs font-normal text-rose-700">
                  ({rightToWrong.length} right→wrong)
                </span>
              </div>
            </div>
          </div>

          {/* Section Breakdown */}
          {submission.sectionScores && submission.sectionScores.length > 0 && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900">Section Breakdown</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {submission.sectionScores.map((sec) => {
                  const sp = sec.maxMarks > 0 ? Math.round((sec.marksEarned / sec.maxMarks) * 100) : 0;
                  return (
                    <div key={sec.name} className="bg-white rounded-xl p-3 border border-slate-200 space-y-1">
                      <div className="flex justify-between text-xs font-bold">
                        <span>
                          {sec.isAchievers ? '⚡ ' : ''}
                          {sec.name}
                        </span>
                        <span className="font-mono-tabular">
                          {sec.marksEarned}/{sec.maxMarks} ({sp}%)
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            sec.isAchievers ? 'bg-amber-500' : 'bg-indigo-600'
                          }`}
                          style={{ width: `${sp}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Per-Question Time Spent Chart */}
          <div className="rounded-2xl bg-white border-2 border-indigo-100 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-600" />
                Time Spent Per Question
              </h3>
              <div className="flex items-center gap-2">
                {slowTraps.length > 0 && (
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                    🐢 {slowTraps.length} slow question{slowTraps.length > 1 ? 's' : ''}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setSortBySlowest((v) => !v)}
                  className="px-3 py-1 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold cursor-pointer hover:bg-indigo-100"
                >
                  {sortBySlowest ? 'Sort by Q1 → Q50' : 'Sort Slowest First'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1.5 max-h-72 overflow-y-auto pr-1">
              {timeEntries.map((r) => {
                const widthPct = Math.max(3, Math.round((r.secs / maxSecs) * 100));
                const barColor = r.correct
                  ? 'bg-emerald-500'
                  : r.skipped
                    ? 'bg-slate-400'
                    : 'bg-rose-500';
                return (
                  <div key={r.q} className="flex items-center gap-2 text-xs">
                    <span className="font-mono-tabular font-bold w-8 text-slate-700">Q{r.q}</span>
                    <div className="flex-1 h-4 bg-slate-100 rounded-md overflow-hidden">
                      <div
                        className={`h-full rounded-md ${barColor}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <span className="font-mono-tabular w-12 text-right font-bold text-slate-700">
                      {r.secs}s
                    </span>
                    <span className="font-mono-tabular w-14 text-[11px] text-slate-500">
                      {r.stu || '—'}/{r.key || '?'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Solving Order & Answer Flip Log */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-white border-2 border-indigo-100 p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ListOrdered className="w-4 h-4 text-indigo-600" />
                Exact Question Solving Order
              </h3>
              <p className="text-xs text-slate-500">
                First-visit path ({submission.telemetry?.visitSequence?.length || 0} total jumps):
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                {(submission.telemetry?.questionOrder || []).map((q, idx) => {
                  const stu = submission.answers[q];
                  const ok = stu && answerKey[q] && stu === answerKey[q];
                  return (
                    <span
                      key={`${q}-${idx}`}
                      className={`font-mono-tabular text-[11px] font-bold px-2 py-0.5 rounded-lg border ${
                        ok
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : stu
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {idx + 1}. Q{q}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-white border-2 border-indigo-100 p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Repeat2 className="w-4 h-4 text-amber-600" />
                Answer Changes &amp; Second-Guessing Log
              </h3>
              {changes.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No answer changes recorded — stuck with first instincts!
                </p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
                  {changes.map((c, idx) => {
                    const key = answerKey[c.q];
                    const hurt = c.from === key && c.to !== key;
                    const helped = c.from !== key && c.to === key;
                    return (
                      <div
                        key={idx}
                        className={`rounded-xl px-3 py-1.5 border flex items-center justify-between gap-2 ${
                          hurt
                            ? 'bg-rose-50 border-rose-200 text-rose-800'
                            : helped
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        <span className="font-bold">
                          Q{c.q}: {c.from || 'Blank'} → {c.to || 'Blank'}{' '}
                          {hurt ? '(Second-guessed a right answer!)' : helped ? '(Good fix!)' : ''}
                        </span>
                        <span className="font-mono-tabular text-[11px] shrink-0">
                          @{formatDuration(c.atSecond)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Question-by-Question Review with Time + Visits */}
          <div className="rounded-2xl bg-white border-2 border-indigo-100 p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <History className="w-4 h-4 text-indigo-600" />
              Question-by-Question Breakdown
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
              {timeEntries.map((r) => (
                <div
                  key={r.q}
                  className={`rounded-xl p-3 border text-xs space-y-1 ${
                    r.correct
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : r.skipped
                        ? 'bg-slate-50 border-slate-200'
                        : 'bg-rose-50/60 border-rose-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold flex items-center gap-1.5">
                      {r.correct ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-500" />
                      )}
                      Q{r.q} · {r.secs}s ({r.visits} visit{r.visits === 1 ? '' : 's'})
                    </span>
                    <span className="font-mono-tabular font-bold">
                      Kid: {r.stu || '—'} · Key: {r.key || '?'}
                    </span>
                  </div>
                  {explanations[r.q] && (
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      {explanations[r.q]}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

