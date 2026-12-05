import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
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
  onExit: () => void;
  onSubmit: (
    answers: Record<number, AnswerValue>,
    elapsedSeconds: number,
    telemetry: ExamTelemetry
  ) => void;
}

export const InteractiveExamView: React.FC<InteractiveExamViewProps> = ({
  paper,
  studentName,
  chimeEnabled = true,
  onExit,
  onSubmit,
}) => {
  const questions = paper.questions || [];
  const subjectMeta = SUBJECTS[paper.subject];
  const totalDurationSec = paper.durationMinutes * 60;

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>({});
  const [flagged, setFlagged] = useState<Record<number, boolean>>({});
  const [remainingSec, setRemainingSec] = useState(totalDurationSec);
  const [timesUp, setTimesUp] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);

  // Precision behavioral telemetry refs
  const startedAtRef = useRef<string>(new Date().toISOString());
  const enteredQuestionAtRef = useRef<number>(Date.now());
  const activeQNumRef = useRef<number>(questions[0]?.q ?? 1);
  const timePerQuestionMsRef = useRef<Record<number, number>>({});
  const firstOrderRef = useRef<number[]>(questions[0] ? [questions[0].q] : []);
  const visitSequenceRef = useRef<number[]>(questions[0] ? [questions[0].q] : []);
  const visitCountsRef = useRef<Record<number, number>>(
    questions[0] ? { [questions[0].q]: 1 } : {}
  );
  const answerChangesRef = useRef<AnswerChangeEvent[]>([]);
  const warned10Ref = useRef(false);
  const warned5Ref = useRef(false);
  const warned0Ref = useRef(false);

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
            atSecond: Math.max(0, totalDurationSec - remainingSec),
          });
        }
        return { ...prev, [q]: nextVal };
      });
    },
    [currentQuestion, remainingSec, totalDurationSec]
  );

  // Keyboard shortcuts: A/B/C/D and Left/Right arrows
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirmSubmitOpen || confirmExitOpen) return;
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
  }, [confirmSubmitOpen, confirmExitOpen, currentIdx, goToIndex, handleSelectOption]);

  const finalizeSubmission = () => {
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
    onSubmit(answers, elapsedSeconds, telemetry);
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

  const timerStyle =
    remainingSec <= 300
      ? 'bg-rose-600 text-white border-rose-800 animate-pulse'
      : remainingSec <= 600
        ? 'bg-amber-500 text-white border-amber-700'
        : 'bg-indigo-600 text-white border-indigo-800';

  return (
    <div className="min-h-screen flex flex-col">
      {/* Pinned Header with Top-Right Escalating Timer */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b-2 border-indigo-100 px-3 sm:px-6 py-2.5 shadow-xs">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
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
                {studentName} · Answered {answeredCount}/{questions.length}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <div
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl border-b-4 font-mono-tabular text-base sm:text-lg font-bold shadow-sm ${timerStyle}`}
            >
              <Clock className="w-4 h-4" />
              {formatDuration(remainingSec)}
            </div>

            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              className="btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-emerald-500 border-b-4 border-emerald-700 text-white text-xs sm:text-sm font-bold hover:bg-emerald-600 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              Submit Test
            </button>
          </div>
        </div>
      </header>

      {timesUp && (
        <div className="bg-rose-600 text-white px-4 py-3 text-center flex flex-wrap items-center justify-center gap-3">
          <span className="font-bold text-sm">
            ⏰ Time&apos;s Up! Click Submit Test to send your answers.
          </span>
          <button
            type="button"
            onClick={finalizeSubmission}
            className="px-4 py-1.5 rounded-xl bg-white text-rose-700 text-xs font-bold cursor-pointer"
          >
            Submit Now →
          </button>
        </div>
      )}

      {/* Main Split: Question Card + 1-50 Navigator Palette */}
      <div className="max-w-7xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1">
        {/* Question Card */}
        <section className="lg:col-span-8 rounded-3xl bg-white border-2 border-indigo-100 shadow-sm p-5 sm:p-7 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-indigo-50">
              <div className="flex items-center gap-2">
                <span className="font-mono-tabular px-3 py-1 rounded-xl bg-indigo-600 text-white text-sm font-bold">
                  Question {currentQuestion.q}
                </span>
                {currentSec && (
                  <span
                    className={`px-3 py-1 rounded-xl text-xs font-bold border ${
                      currentSec.isAchievers
                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                        : 'bg-indigo-50 text-indigo-700 border-indigo-100'
                    }`}
                  >
                    {currentSec.isAchievers ? '⚡ ' : ''}
                    {currentSec.name} ({currentSec.marksPerQ}m)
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
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                  flagged[currentQuestion.q]
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
                {flagged[currentQuestion.q] ? 'Flagged to Check' : 'Flag for Review'}
              </button>
            </div>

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

            {/* Tactile Option Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {OMR_OPTIONS.map((opt, idx) => {
                const selected = answers[currentQuestion.q] === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleSelectOption(opt)}
                    className={`btn-3d text-left p-4 rounded-2xl border-2 border-b-4 flex items-start gap-3 cursor-pointer transition-all ${
                      selected
                        ? 'bg-indigo-600 border-indigo-800 text-white shadow-md'
                        : 'bg-slate-50/80 border-slate-200 text-slate-800 hover:bg-indigo-50/70 hover:border-indigo-300'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                        selected
                          ? 'bg-white text-indigo-700'
                          : 'bg-white border-2 border-slate-300 text-slate-700'
                      }`}
                    >
                      {opt}
                    </span>
                    <span className="text-sm sm:text-base font-bold pt-0.5 leading-snug">
                      {currentQuestion.options[idx]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Prev / Next Footer */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIdx <= 0}
              onClick={() => goToIndex(currentIdx - 1)}
              className="btn-3d inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-white border-2 border-slate-200 border-b-4 text-sm font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>

            <span className="text-xs font-bold text-slate-400 hidden sm:inline">
              Tip: Press A/B/C/D or ← / → keys
            </span>

            {currentIdx < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => goToIndex(currentIdx + 1)}
                className="btn-3d inline-flex items-center gap-1.5 px-6 py-2.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-sm font-bold hover:bg-indigo-700 cursor-pointer"
              >
                Next Question
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(true)}
                className="btn-3d inline-flex items-center gap-1.5 px-6 py-2.5 rounded-2xl bg-emerald-500 border-b-4 border-emerald-700 text-white text-sm font-bold hover:bg-emerald-600 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                Finish &amp; Submit
              </button>
            )}
          </div>
        </section>

        {/* Right Navigator Palette */}
        <aside className="lg:col-span-4 rounded-3xl bg-white border-2 border-indigo-100 shadow-sm p-5 space-y-4 h-fit lg:sticky lg:top-20">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Question Map</h3>
            <span className="text-xs font-mono-tabular font-bold text-indigo-700">
              {answeredCount}/{questions.length} done
            </span>
          </div>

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
                  className={`h-9 rounded-xl border text-xs font-mono-tabular font-bold transition-all cursor-pointer relative ${cls}`}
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
              <span className="w-3 h-3 rounded bg-emerald-500 inline-block" /> Answered ({answeredCount})
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded bg-amber-400 inline-block" /> Flagged ({flaggedCount})
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded bg-slate-200 inline-block" /> Skipped ({questions.length - answeredCount})
            </span>
          </div>
        </aside>
      </div>

      <ConfirmModal
        open={confirmSubmitOpen}
        title="Ready to Submit Your Test?"
        message={`You answered ${answeredCount} out of ${questions.length} questions (${
          questions.length - answeredCount
        } skipped).\nRemember: there is NO negative marking!`}
        confirmLabel="Yes, Submit Test!"
        cancelLabel="Review Answers"
        mood="cheer"
        onConfirm={finalizeSubmission}
        onCancel={() => setConfirmSubmitOpen(false)}
      />

      <ConfirmModal
        open={confirmExitOpen}
        title="Leave the Exam?"
        message="Your answers on this attempt won't be submitted if you exit now."
        confirmLabel="Leave Exam"
        cancelLabel="Keep Solving"
        danger
        mood="think"
        onConfirm={onExit}
        onCancel={() => setConfirmExitOpen(false)}
      />
    </div>
  );
};

