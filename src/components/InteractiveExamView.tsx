import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Grid2X2,
  Send,
} from 'lucide-react';
import { SUBJECTS } from '../constants/sofSchemes';
import { formatDuration } from '../lib/grading';
import { OMR_OPTIONS } from '../lib/omrLayout';
import { examSounds } from '../lib/sound';
import type {
  AnswerChangeEvent,
  AnswerValue,
  ExamTelemetry,
  OptionChoice,
  PaperRecord,
} from '../types/olympiad';
import { ConfirmModal } from './ConfirmModal';

interface InteractiveExamViewProps {
  paper: PaperRecord;
  studentName: string;
  chimeEnabled?: boolean;
  submitError?: string;
  onExit: () => void;
  onSubmit: (
    answers: Record<number, AnswerValue>,
    elapsedSeconds: number,
    telemetry: ExamTelemetry
  ) => void | Promise<void>;
}

interface SavedDraft {
  answers: Record<number, AnswerValue>;
  flagged: Record<number, boolean>;
  remainingSec: number;
  currentIdx: number;
}

export const InteractiveExamView: React.FC<InteractiveExamViewProps> = ({
  paper,
  studentName,
  chimeEnabled = true,
  submitError,
  onExit,
  onSubmit,
}) => {
  const questions = paper.questions || [];
  const subjectMeta = SUBJECTS[paper.subject];
  const totalDurationSec = paper.durationMinutes * 60;
  const draftKey = `olympiad_draft_${paper.id}_${studentName.toLowerCase().replace(/\s+/g, '_')}`;

  // Restore draft if the child accidentally refreshed Safari/Chrome mid-exam
  const initialDraft = (() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as SavedDraft;
      if (parsed && typeof parsed.remainingSec === 'number' && parsed.remainingSec > 0) {
        return parsed;
      }
    } catch {
      // ignore
    }
    return null;
  })();

  const [currentIdx, setCurrentIdx] = useState(
    Math.min(initialDraft?.currentIdx ?? 0, Math.max(0, questions.length - 1))
  );
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>(
    initialDraft?.answers ?? {}
  );
  const [flagged, setFlagged] = useState<Record<number, boolean>>(
    initialDraft?.flagged ?? {}
  );
  const [remainingSec, setRemainingSec] = useState(
    initialDraft?.remainingSec ?? totalDurationSec
  );
  const [timesUp, setTimesUp] = useState(false);
  const [mobileMapOpen, setMobileMapOpen] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Precision behavioral telemetry refs
  const remainingSecRef = useRef<number>(remainingSec);
  remainingSecRef.current = remainingSec;

  const startedAtRef = useRef<string>(new Date().toISOString());
  const enteredQuestionAtRef = useRef<number>(Date.now());
  const activeQNumRef = useRef<number>(questions[currentIdx]?.q ?? 1);
  const timePerQuestionMsRef = useRef<Record<number, number>>({});
  const firstOrderRef = useRef<number[]>(questions[currentIdx] ? [questions[currentIdx].q] : []);
  const visitSequenceRef = useRef<number[]>(questions[currentIdx] ? [questions[currentIdx].q] : []);
  const visitCountsRef = useRef<Record<number, number>>(
    questions[currentIdx] ? { [questions[currentIdx].q]: 1 } : {}
  );
  const answerChangesRef = useRef<AnswerChangeEvent[]>([]);
  const warned10Ref = useRef(false);
  const warned5Ref = useRef(false);
  const warned0Ref = useRef(false);

  // Auto-save draft whenever answers, flags, or question index change
  useEffect(() => {
    try {
      const payload: SavedDraft = {
        answers,
        flagged,
        remainingSec: remainingSecRef.current,
        currentIdx,
      };
      localStorage.setItem(draftKey, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }, [answers, flagged, currentIdx, draftKey]);

  const flushCurrentQuestionTime = useCallback(() => {
    const now = Date.now();
    const delta = Math.max(0, now - enteredQuestionAtRef.current);
    const q = activeQNumRef.current;
    timePerQuestionMsRef.current[q] = (timePerQuestionMsRef.current[q] || 0) + delta;
    enteredQuestionAtRef.current = now;
  }, []);

  const goToIndex = useCallback(
    (nextIdx: number) => {
      if (nextIdx < 0 || nextIdx >= questions.length || nextIdx === currentIdx) return;
      flushCurrentQuestionTime();
      const nextQ = questions[nextIdx].q;
      activeQNumRef.current = nextQ;
      enteredQuestionAtRef.current = Date.now();

      if (!firstOrderRef.current.includes(nextQ)) {
        firstOrderRef.current.push(nextQ);
      }
      visitSequenceRef.current.push(nextQ);
      visitCountsRef.current[nextQ] = (visitCountsRef.current[nextQ] || 0) + 1;
      setCurrentIdx(nextIdx);
      setMobileMapOpen(false);
    },
    [currentIdx, flushCurrentQuestionTime, questions]
  );

  // Countdown tick
  useEffect(() => {
    if (timesUp) return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setTimesUp(true);
          if (chimeEnabled && !warned0Ref.current) {
            warned0Ref.current = true;
            examSounds.timesUp();
          }
          return 0;
        }
        const next = prev - 1;
        if (chimeEnabled && next === 600 && !warned10Ref.current) {
          warned10Ref.current = true;
          examSounds.tenMinWarning();
        }
        if (chimeEnabled && next === 300 && !warned5Ref.current) {
          warned5Ref.current = true;
          examSounds.fiveMinWarning();
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timesUp, chimeEnabled]);

  const currentQuestion = questions[currentIdx];
  const elapsedSeconds = Math.max(0, totalDurationSec - remainingSec);

  // Uses remainingSecRef so keyboard listener is NOT re-attached every second!
  const handleSelectOption = useCallback(
    (opt: OptionChoice) => {
      if (!currentQuestion) return;
      const q = currentQuestion.q;
      setAnswers((prev) => {
        const prior = prev[q] || '';
        const nextVal: AnswerValue = prior === opt ? '' : opt;
        if (prior !== nextVal) {
          answerChangesRef.current.push({
            q,
            from: prior,
            to: nextVal,
            atSecond: Math.max(0, totalDurationSec - remainingSecRef.current),
          });
        }
        return { ...prev, [q]: nextVal };
      });
    },
    [currentQuestion, totalDurationSec]
  );

  // Keyboard shortcuts: A/B/C/D and Left/Right arrows
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirmSubmitOpen || confirmExitOpen || submitting) return;
      const k = e.key.toUpperCase();
      if (k === 'A' || k === 'B' || k === 'C' || k === 'D') {
        handleSelectOption(k as OptionChoice);
      } else if (e.key === 'ArrowRight') {
        goToIndex(currentIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        goToIndex(currentIdx - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmSubmitOpen, confirmExitOpen, submitting, currentIdx, goToIndex, handleSelectOption]);

  const finalizeSubmission = async () => {
    if (submitting) return;
    flushCurrentQuestionTime();
    const telemetry: ExamTelemetry = {
      questionOrder: [...firstOrderRef.current],
      visitSequence: [...visitSequenceRef.current],
      timePerQuestionMs: { ...timePerQuestionMsRef.current },
      visitCounts: { ...visitCountsRef.current },
      answerChanges: [...answerChangesRef.current],
      startedAt: startedAtRef.current,
      submittedAt: new Date().toISOString(),
    };
    setConfirmSubmitOpen(false);
    setSubmitting(true);
    try {
      await Promise.resolve(onSubmit(answers, elapsedSeconds, telemetry));
      localStorage.removeItem(draftKey);
    } catch {
      // keep draft intact so the child never loses answers on a Wi-Fi hiccup
    } finally {
      setSubmitting(false);
    }
  };

  if (!currentQuestion) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="rounded-3xl bg-white border-2 border-indigo-100 p-8 text-center space-y-4">
          <p className="text-base font-bold text-slate-800">
            No structured questions found for this paper yet.
          </p>
          <button
            type="button"
            onClick={onExit}
            className="btn-3d px-5 py-2.5 rounded-2xl bg-indigo-600 text-white text-sm font-bold cursor-pointer"
          >
            Back
          </button>
        </div>
      </div>
    );
  }

  const currentSec = paper.sections.find(
    (s) => currentQuestion.q >= s.startQ && currentQuestion.q <= s.endQ
  );
  const answeredCount = Object.values(answers).filter(Boolean).length;
  const flaggedCount = Object.values(flagged).filter(Boolean).length;
  const progressPct = questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

  const timerStyle =
    remainingSec <= 300
      ? 'bg-rose-600 text-white border-rose-800 animate-pulse'
      : remainingSec <= 600
        ? 'bg-amber-500 text-white border-amber-700'
        : 'bg-indigo-600 text-white border-indigo-800';

  const renderQuestionMapGrid = () => (
    <>
      <div className="grid grid-cols-5 sm:grid-cols-10 lg:grid-cols-5 gap-1.5">
        {questions.map((item, idx) => {
          const isCur = idx === currentIdx;
          const isAns = Boolean(answers[item.q]);
          const isFlag = Boolean(flagged[item.q]);
          const isAch = paper.sections.some(
            (s) => s.isAchievers && item.q >= s.startQ && item.q <= s.endQ
          );

          let cls = 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-indigo-50';
          if (isAns) cls = 'bg-emerald-500 text-white border-emerald-600';
          if (isFlag) cls = 'bg-amber-400 text-amber-950 border-amber-500';
          if (isCur) cls += ' ring-2 ring-indigo-600 ring-offset-1 scale-105';

          return (
            <button
              key={item.q}
              type="button"
              onClick={() => goToIndex(idx)}
              className={`h-10 rounded-xl border text-xs font-mono-tabular font-bold transition-all cursor-pointer relative ${cls}`}
              title={`Question ${item.q}${isAch ? ' (Achievers)' : ''}`}
            >
              {item.q}
              {isAch && (
                <span className="absolute -top-1 -right-1 text-[9px] leading-none">⚡</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-[11px] font-bold text-slate-500">
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-emerald-500 inline-block" /> Done ({answeredCount})
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-amber-400 inline-block" /> Flagged ({flaggedCount})
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-slate-200 inline-block" /> Left ({questions.length - answeredCount})
        </span>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex flex-col">
      {/* Pinned Header with Top-Right Escalating Timer */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b-2 border-indigo-100 shadow-xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setConfirmExitOpen(true)}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              title="Leave Exam"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {subjectMeta.emoji} {paper.title}
              </div>
              <div className="text-xs text-slate-500">
                {studentName} · Answered {answeredCount} of {questions.length}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => setMobileMapOpen((v) => !v)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold cursor-pointer"
            >
              <Grid2X2 className="w-4 h-4" />
              Map ({answeredCount}/{questions.length})
            </button>

            <div
              className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-2xl border-b-4 font-mono-tabular text-base sm:text-lg font-bold shadow-sm ${timerStyle}`}
            >
              <Clock className="w-4 h-4" />
              {formatDuration(remainingSec)}
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => setConfirmSubmitOpen(true)}
              className="btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-emerald-500 border-b-4 border-emerald-700 text-white text-xs sm:text-sm font-bold hover:bg-emerald-600 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Sending…' : 'Submit Test'}
            </button>
          </div>
        </div>

        {/* Smooth Kid Progress Bar */}
        <div className="h-1.5 bg-indigo-50 w-full">
          <div
            className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {submitError && (
        <div className="bg-rose-600 text-white px-4 py-2.5 text-center text-xs sm:text-sm font-bold">
          ⚠ {submitError} (Your answers are safe — tap Submit Test to retry!)
        </div>
      )}

      {timesUp && (
        <div className="bg-rose-600 text-white px-4 py-3 text-center flex flex-wrap items-center justify-center gap-3">
          <span className="font-bold text-sm">
            ⏰ Time&apos;s Up! Tap Submit Test to send your answers to your parent.
          </span>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void finalizeSubmission()}
            className="px-4 py-1.5 rounded-xl bg-white text-rose-700 text-xs font-bold cursor-pointer"
          >
            {submitting ? 'Sending…' : 'Submit Now →'}
          </button>
        </div>
      )}

      {/* Collapsible Mobile / iPad Portrait Question Map */}
      {mobileMapOpen && (
        <div className="lg:hidden bg-white border-b-2 border-indigo-100 p-4 space-y-3 shadow-md">
          {renderQuestionMapGrid()}
        </div>
      )}

      {/* Main Split: Question Card + Desktop 1-50 Navigator Palette */}
      <div className="max-w-7xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1">
        {/* Question Card */}
        <section className="lg:col-span-8 rounded-3xl bg-white border-2 border-indigo-100 shadow-sm p-5 sm:p-7 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-indigo-50">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-tabular px-3.5 py-1 rounded-xl bg-indigo-600 text-white text-sm font-bold">
                  Question {currentQuestion.q} of {questions.length}
                </span>
                {currentSec && (
                  <span
                    className={`px-3 py-1 rounded-xl text-xs font-bold border ${
                      currentSec.isAchievers
                        ? 'bg-amber-100 text-amber-900 border-amber-300'
                        : 'bg-indigo-50 text-indigo-700 border-indigo-100'
                    }`}
                  >
                    {currentSec.isAchievers ? '⚡ ' : ''}
                    {currentSec.name} · {currentSec.marksPerQ}{' '}
                    {currentSec.marksPerQ === 1 ? 'mark' : 'marks'}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  setFlagged((prev) => ({
                    ...prev,
                    [currentQuestion.q]: !prev[currentQuestion.q],
                  }))
                }
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                  flagged[currentQuestion.q]
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
                {flagged[currentQuestion.q] ? 'Flagged to Check' : 'Flag for Review'}
              </button>
            </div>

            {currentSec?.isAchievers && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-2 text-xs font-bold text-amber-900">
                ⚡ Achievers Section — Worth {currentSec.marksPerQ} marks! Read carefully before
                picking your answer.
              </div>
            )}

            {/* Question Prompt */}
            <p className="text-lg sm:text-xl font-bold text-slate-900 leading-relaxed">
              {currentQuestion.prompt}
            </p>

            {/* Auto-Cropped Diagram (when present) */}
            {currentQuestion.diagramDataUrl && (
              <div className="rounded-2xl border-2 border-slate-200 bg-white p-3 flex justify-center">
                <img
                  src={currentQuestion.diagramDataUrl}
                  alt={`Diagram for Question ${currentQuestion.q}`}
                  className="max-h-72 w-auto object-contain rounded-lg"
                />
              </div>
            )}

            {/* Big Kid-Friendly Tactile Option Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {OMR_OPTIONS.map((opt, idx) => {
                const selected = answers[currentQuestion.q] === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleSelectOption(opt)}
                    className={`btn-3d min-h-[64px] text-left p-4 rounded-2xl border-2 border-b-4 flex items-center gap-3.5 cursor-pointer transition-all ${
                      selected
                        ? 'bg-indigo-600 border-indigo-800 text-white shadow-md'
                        : 'bg-slate-50/80 border-slate-200 text-slate-800 hover:bg-indigo-50/70 hover:border-indigo-300'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                        selected
                          ? 'bg-white text-indigo-700'
                          : 'bg-white border-2 border-slate-300 text-slate-700'
                      }`}
                    >
                      {opt}
                    </span>
                    <span className="text-sm sm:text-base font-bold leading-snug">
                      {currentQuestion.options[idx]}
                    </span>
                  </button>
                );
              })}
            </div>

            {answers[currentQuestion.q] && (
              <p className="text-[11px] font-bold text-slate-400">
                Selected option {answers[currentQuestion.q]} · Tap it again to clear.
              </p>
            )}
          </div>

          {/* Prev / Next Footer */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIdx <= 0}
              onClick={() => goToIndex(currentIdx - 1)}
              className="btn-3d inline-flex items-center gap-1.5 px-5 py-3 rounded-2xl bg-white border-2 border-slate-200 border-b-4 text-sm font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </button>

            <span className="text-xs font-bold text-slate-400 hidden sm:inline">
              Shortcuts: A / B / C / D or ← / →
            </span>

            {currentIdx < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => goToIndex(currentIdx + 1)}
                className="btn-3d inline-flex items-center gap-1.5 px-6 py-3 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-sm font-bold hover:bg-indigo-700 cursor-pointer"
              >
                {answers[currentQuestion.q] ? 'Next Question' : 'Skip for Now'}
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmSubmitOpen(true)}
                className="btn-3d inline-flex items-center gap-1.5 px-6 py-3 rounded-2xl bg-emerald-500 border-b-4 border-emerald-700 text-white text-sm font-bold hover:bg-emerald-600 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                Finish &amp; Submit
              </button>
            )}
          </div>
        </section>

        {/* Desktop Right Navigator Palette */}
        <aside className="hidden lg:block lg:col-span-4 rounded-3xl bg-white border-2 border-indigo-100 shadow-sm p-5 space-y-4 h-fit lg:sticky lg:top-24">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Question Map</h3>
            <span className="text-xs font-mono-tabular font-bold text-indigo-700">
              {answeredCount}/{questions.length} done
            </span>
          </div>
          {renderQuestionMapGrid()}
        </aside>
      </div>

      <ConfirmModal
        open={confirmSubmitOpen}
        title="Ready to Submit Your Test?"
        message={`You answered ${answeredCount} out of ${questions.length} questions (${
          questions.length - answeredCount
        } left blank).\nRemember: there is NO negative marking!`}
        confirmLabel="Yes, Send to Parent!"
        cancelLabel="Check Answers"
        mood="cheer"
        onConfirm={() => void finalizeSubmission()}
        onCancel={() => setConfirmSubmitOpen(false)}
      />

      <ConfirmModal
        open={confirmExitOpen}
        title="Leave the Exam?"
        message="If you leave now without submitting, your answers on this attempt will be cleared."
        confirmLabel="Leave Exam"
        cancelLabel="Keep Solving"
        danger
        mood="think"
        onConfirm={() => {
          localStorage.removeItem(draftKey);
          onExit();
        }}
        onCancel={() => setConfirmExitOpen(false)}
      />
    </div>
  );
};
