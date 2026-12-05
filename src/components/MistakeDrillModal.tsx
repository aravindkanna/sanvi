import React, { useState } from 'react';
import { CheckCircle2, Sparkles, X, XCircle } from 'lucide-react';
import { OMR_OPTIONS } from '../lib/omrLayout';
import type { AttemptRecord, OptionChoice, PaperRecord } from '../types/olympiad';
import { OllieOwl } from './OllieOwl';

interface MistakeDrillModalProps {
  open: boolean;
  paper: PaperRecord;
  attempt: AttemptRecord;
  onClose: () => void;
}

export const MistakeDrillModal: React.FC<MistakeDrillModalProps> = ({
  open,
  paper,
  attempt,
  onClose,
}) => {
  const missedQs = Array.from({ length: paper.questionCount }, (_, i) => i + 1).filter(
    (q) => {
      const key = paper.answerKey[q];
      return key && attempt.answers[q] !== key;
    }
  );

  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<OptionChoice | null>(null);
  const [fixedCount, setFixedCount] = useState(0);

  if (!open || missedQs.length === 0) return null;

  const q = missedQs[idx];
  const correctKey = paper.answerKey[q];
  const explanation = paper.explanations[q];
  const isDone = idx >= missedQs.length;

  const handlePick = (opt: OptionChoice) => {
    if (picked) return;
    setPicked(opt);
    if (opt === correctKey) {
      setFixedCount((c) => c + 1);
    }
  };

  const handleNext = () => {
    setPicked(null);
    setIdx((i) => i + 1);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-3xl bg-white border-2 border-indigo-100 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-amber-500 to-orange-500 text-white flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold">
            <Sparkles className="w-5 h-5" />
            Mistake Buster Drill
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 text-center space-y-4">
          {isDone ? (
            <>
              <div className="flex justify-center">
                <OllieOwl mood="celebrate" size={92} />
              </div>
              <h3 className="text-2xl font-bold text-slate-900">Mistake Drill Complete!</h3>
              <p className="text-sm text-slate-600">
                You nailed <strong className="text-emerald-700">{fixedCount}</strong> out of{' '}
                <strong>{missedQs.length}</strong> tricky questions on your retry!
              </p>
              <button
                type="button"
                onClick={onClose}
                className="btn-3d px-6 py-3 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-sm font-bold cursor-pointer"
              >
                Back to Scorecard
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>
                  Tricky Question {idx + 1} of {missedQs.length}
                </span>
                <span className="font-mono-tabular text-indigo-700">Paper Q{q}</span>
              </div>

              <div className="rounded-2xl bg-indigo-50 border border-indigo-100 p-4 space-y-1">
                <div className="text-lg font-bold text-slate-900">
                  Look at Question #{q} in your booklet
                </div>
                <p className="text-xs text-slate-600">
                  Previously you answered:{' '}
                  <strong>{attempt.answers[q] || 'Skipped'}</strong>. Try solving it again and pick your new answer!
                </p>
              </div>

              <div className="grid grid-cols-4 gap-3 pt-1">
                {OMR_OPTIONS.map((opt) => {
                  let cls =
                    'bg-white border-2 border-slate-200 border-b-4 text-slate-800 hover:bg-indigo-50';
                  if (picked) {
                    if (opt === correctKey) {
                      cls = 'bg-emerald-500 border-2 border-emerald-700 border-b-4 text-white';
                    } else if (opt === picked && opt !== correctKey) {
                      cls = 'bg-rose-500 border-2 border-rose-700 border-b-4 text-white';
                    } else {
                      cls = 'bg-slate-100 border-2 border-slate-200 text-slate-400';
                    }
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handlePick(opt)}
                      className={`btn-3d py-3.5 rounded-2xl text-lg font-bold cursor-pointer ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {picked && (
                <div
                  className={`rounded-2xl p-4 text-left text-xs space-y-1.5 border ${
                    picked === correctKey
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5 text-sm">
                    {picked === correctKey ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        Awesome! ({correctKey}) is correct!
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4 text-rose-600" />
                        Not quite — the correct answer is ({correctKey}).
                      </>
                    )}
                  </div>
                  {explanation && <p className="leading-relaxed">{explanation}</p>}
                  <div className="pt-2 text-right">
                    <button
                      type="button"
                      onClick={handleNext}
                      className="btn-3d px-4 py-2 rounded-xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs font-bold cursor-pointer"
                    >
                      {idx + 1 < missedQs.length ? 'Next Tricky Question →' : 'Finish Drill'}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

