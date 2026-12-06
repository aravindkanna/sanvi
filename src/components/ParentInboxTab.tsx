import React from 'react';
import { BarChart3, CheckCircle2, Lock, Trash2 } from 'lucide-react';
import { SUBJECTS } from '../constants/sofSchemes';
import { formatDuration } from '../lib/grading';
import type { CloudSubmission } from '../types/olympiad';
import { OllieOwl } from './OllieOwl';

interface ParentInboxTabProps {
  submissions: CloudSubmission[];
  hasStudents: boolean;
  hasPapers: boolean;
  onOpenAnalytics: (sub: CloudSubmission) => void;
  onDeleteSubmission: (sub: CloudSubmission) => void;
  onGoToKids: () => void;
  onGoToPapers: () => void;
}

export const ParentInboxTab: React.FC<ParentInboxTabProps> = ({
  submissions,
  hasStudents,
  hasPapers,
  onOpenAnalytics,
  onDeleteSubmission,
  onGoToKids,
  onGoToPapers,
}) => {
  if (submissions.length === 0) {
    return (
      <div className="rounded-3xl bg-white border-2 border-indigo-100 p-8 sm:p-10 text-center space-y-4">
        <div className="flex justify-center">
          <OllieOwl mood="wave" size={84} />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-lg font-bold text-slate-900">No submitted tests yet!</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
            The moment your child taps <strong>Submit Test</strong> on their device, their scored
            test appears here automatically with per-question timing and solving order.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {!hasStudents && (
            <button
              type="button"
              onClick={onGoToKids}
              className="btn-3d px-5 py-2.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              Step 1: Add Your Child →
            </button>
          )}
          {!hasPapers && (
            <button
              type="button"
              onClick={onGoToPapers}
              className="btn-3d px-5 py-2.5 rounded-2xl bg-amber-400 border-b-4 border-amber-600 text-amber-950 text-xs sm:text-sm font-bold cursor-pointer"
            >
              Step 2: Add Practice Papers →
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {submissions.map((sub) => {
        const pct =
          sub.maxScore && sub.maxScore > 0 && sub.score !== undefined
            ? Math.round((sub.score / sub.maxScore) * 100)
            : null;
        const meta = SUBJECTS[sub.subject];
        return (
          <article
            key={sub.id}
            className="rounded-3xl bg-white border-2 border-indigo-100 shadow-sm p-5 space-y-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${meta.badgeClass}`}
                >
                  {meta.emoji} {sub.studentName} · Class {sub.classLevel} {sub.subject}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1.5">{sub.paperTitle}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {new Date(sub.createdAt).toLocaleString()} · Time:{' '}
                  {formatDuration(sub.timeTakenSeconds)}
                </p>
              </div>

              <div className="text-right shrink-0">
                {sub.status === 'graded' ? (
                  <div className="rounded-2xl bg-indigo-50 border border-indigo-100 px-3 py-1.5 text-center">
                    <div className="font-mono-tabular text-lg font-bold text-indigo-800">
                      {sub.score}/{sub.maxScore}
                    </div>
                    <div className="text-[11px] font-bold text-emerald-700">{pct}%</div>
                  </div>
                ) : (
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                    Grading…
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
              {sub.releasedToStudent ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Shared with {sub.studentName}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700">
                  <Lock className="w-3.5 h-3.5" />
                  Parent Only (Not released yet)
                </span>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenAnalytics(sub)}
                  className="btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs font-bold cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  View Timing &amp; Results
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSubmission(sub)}
                  className="p-2 rounded-xl border border-rose-200 text-rose-500 hover:bg-rose-50 cursor-pointer"
                  title="Delete submission"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
};

