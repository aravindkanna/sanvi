import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellOff,
  CheckSquare,
  ClipboardCheck,
  Clock,
  Pause,
  Play,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { getMaxMarks, SUBJECTS } from '../constants/sofSchemes';
import { getPaperPdfBytes } from '../lib/db';
import { formatDuration } from '../lib/grading';
import { OMR_OPTIONS } from '../lib/omrLayout';
import { examSounds } from '../lib/sound';
import type {
  AnswerValue,
  EntryMethod,
  ExamTelemetry,
  OptionChoice,
  PaperRecord,
} from '../types/olympiad';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveExamView } from './InteractiveExamView';
import { OllieOwl } from './OllieOwl';
import { OmrGradeModal } from './OmrGradeModal';
import { PdfCanvasViewer } from './PdfCanvasViewer';

interface ExamRoomProps {
  paper: PaperRecord;
  studentName: string;
  onExit: () => void;
  onPrintOmr: () => void;
  onCompleteAttempt: (
    answers: Record<number, AnswerValue>,
    elapsedSeconds: number,
    entryMethod: EntryMethod,
    telemetry?: ExamTelemetry
  ) => void;
}

export const ExamRoom: React.FC<ExamRoomProps> = ({
  paper,
  studentName,
  onExit,
  onPrintOmr,
  onCompleteAttempt,
}) => {
  const subjectMeta = SUBJECTS[paper.subject];
  const maxMarks = getMaxMarks(paper.sections);
  const totalDurationSeconds = paper.durationMinutes * 60;

  const [phase, setPhase] = useState<'briefing' | 'active' | 'interactive'>('briefing');
  const hasInteractiveQuestions = Boolean(paper.questions && paper.questions.length > 0);
  const [strictMode, setStrictMode] = useState(false);
  const [chimeEnabled, setChimeEnabled] = useState(true);
  const [showDigitalSheet, setShowDigitalSheet] = useState(false);

  const [remainingSec, setRemainingSec] = useState(totalDurationSeconds);
  const [paused, setPaused] = useState(false);
  const [timesUp, setTimesUp] = useState(false);

  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');

  // Optional digital bubble pad answers (for printer-free iPad sessions)
  const [digitalAnswers, setDigitalAnswers] = useState<Record<number, AnswerValue>>({});

  // Modals
  const [gradeModalOpen, setGradeModalOpen] = useState(false);
  const [gradeDefaultTab, setGradeDefaultTab] = useState<'scan' | 'manual'>('scan');
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const warned10Ref = useRef(false);
  const warned5Ref = useRef(false);
  const warned0Ref = useRef(false);

  // Load PDF bytes cleanly when entering active exam
  useEffect(() => {
    if (phase !== 'active' || pdfBytes) return;
    let cancelled = false;
    setPdfLoading(true);
    setPdfError('');
    getPaperPdfBytes(paper)
      .then((buf) => {
        if (!cancelled) {
          setPdfBytes(buf);
          setPdfLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPdfError(err instanceof Error ? err.message : 'Unable to load paper PDF.');
          setPdfLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [phase, paper, pdfBytes]);

  // Countdown timer tick
  useEffect(() => {
    if (phase !== 'active' || paused || timesUp || gradeModalOpen) return;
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
  }, [phase, paused, timesUp, gradeModalOpen, chimeEnabled]);

  const elapsedSeconds = Math.max(0, totalDurationSeconds - remainingSec);

  const timerStyle =
    remainingSec <= 300
      ? 'bg-rose-600 text-white border-rose-800 animate-pulse'
      : remainingSec <= 600
        ? 'bg-amber-500 text-white border-amber-700'
        : 'bg-indigo-600 text-white border-indigo-800';

  const openGradeModal = (tab: 'scan' | 'manual') => {
    setPaused(true);
    setGradeDefaultTab(tab);
    setGradeModalOpen(true);
  };

  const resetTimer = () => {
    setRemainingSec(totalDurationSeconds);
    setTimesUp(false);
    setPaused(false);
    warned10Ref.current = false;
    warned5Ref.current = false;
    warned0Ref.current = false;
    setConfirmResetOpen(false);
  };

  const toggleDigitalBubble = (q: number, opt: OptionChoice) => {
    setDigitalAnswers((prev) => ({ ...prev, [q]: prev[q] === opt ? '' : opt }));
  };

  const digitalFilledCount = Object.values(digitalAnswers).filter(Boolean).length;

  if (phase === 'interactive' && hasInteractiveQuestions) {
    return (
      <InteractiveExamView
        paper={paper}
        studentName={studentName}
        chimeEnabled={chimeEnabled}
        onExit={() => setPhase('briefing')}
        onSubmit={(ans, elapsed, telemetry) =>
          onCompleteAttempt(ans, elapsed, 'digital_exam', telemetry)
        }
      />
    );
  }

  // PRE-EXAM BRIEFING SCREEN
  if (phase === 'briefing') {
    return (
      <div className="min-h-screen py-6 px-4">
        <div className="max-w-3xl mx-auto space-y-5">
          <button
            type="button"
            onClick={onExit}
            className="btn-3d inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-white border-2 border-indigo-100 border-b-4 text-sm font-bold text-slate-700 hover:bg-indigo-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Quest Library
          </button>

          <div className="rounded-3xl bg-white border-2 border-indigo-100 shadow-lg overflow-hidden">
            <div className={`h-3 bg-gradient-to-r ${subjectMeta.ribbonClass}`} />
            <div className="p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center gap-4">
                <OllieOwl mood="cheer" size={84} className="shrink-0" />
                <div className="space-y-1 flex-1 min-w-[220px]">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${subjectMeta.badgeClass}`}
                  >
                    {subjectMeta.emoji} Class {paper.classLevel} {paper.subject} · {paper.level}
                  </span>
                  <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{paper.title}</h1>
                  <p className="text-sm text-slate-500">
                    {paper.questionCount} Questions · {paper.durationMinutes} Minutes · {maxMarks} Total Marks ·{' '}
                    <strong className="text-emerald-700">No Negative Marking</strong>
                  </p>
                </div>
              </div>

              {/* SOF Marking Scheme Breakdown */}
              <div className="rounded-2xl bg-indigo-50/70 border border-indigo-100 p-4 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                  Official Marking Scheme
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {paper.sections.map((sec) => {
                    const count = sec.endQ - sec.startQ + 1;
                    return (
                      <div
                        key={sec.name}
                        className={`rounded-xl px-3.5 py-2.5 border text-xs flex items-center justify-between gap-2 ${
                          sec.isAchievers
                            ? 'bg-amber-50 border-amber-300 text-amber-900 font-bold'
                            : 'bg-white border-indigo-100 text-slate-700 font-semibold'
                        }`}
                      >
                        <span>
                          {sec.isAchievers ? '⚡ ' : ''}
                          {sec.name} (Q{sec.startQ}–Q{sec.endQ})
                        </span>
                        <span className="font-mono-tabular shrink-0">
                          {count} × {sec.marksPerQ}m = {count * sec.marksPerQ}m
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="text-xs text-indigo-800">
                  <strong>Ollie&apos;s Strategy Tip:</strong> There is zero negative marking, so never leave a bubble blank! The <strong>Achievers Section</strong> carries 3 marks per question and is the official rank tie-breaker.
                </p>
              </div>

              {/* Ollie's Physical OMR Checklist */}
              <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  Ollie&apos;s Exam-Hall Checklist for {studentName}
                </div>
                <ul className="text-xs sm:text-sm text-emerald-950 space-y-1.5 list-disc pl-5">
                  <li>Print your blank OMR sheet (or toggle the built-in Digital Bubble Pad if practicing without a printer).</li>
                  <li>Grab a sharp HB/2B pencil, eraser, and rough scratch paper.</li>
                  <li>Keep the pinned top-right timer in view and bubble carefully as you solve!</li>
                </ul>
              </div>

              {/* Exam Toggles */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setStrictMode((v) => !v)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl border-2 text-xs font-bold cursor-pointer transition-colors ${
                    strictMode
                      ? 'bg-rose-50 border-rose-300 text-rose-800'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  Strict Exam Hall Mode: {strictMode ? 'ON (No Pause)' : 'OFF'}
                </button>

                <button
                  type="button"
                  onClick={() => setChimeEnabled((v) => !v)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl border-2 text-xs font-bold cursor-pointer transition-colors ${
                    chimeEnabled
                      ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                      : 'bg-white border-slate-200 text-slate-500'
                  }`}
                >
                  {chimeEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                  Timer Chimes (10m / 5m / Done): {chimeEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              {/* Primary CTAs */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {hasInteractiveQuestions && (
                  <button
                    type="button"
                    onClick={() => setPhase('interactive')}
                    className="btn-3d inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-base font-bold hover:bg-indigo-700 cursor-pointer"
                  >
                    <Sparkles className="w-5 h-5" />
                    Start Interactive Exam
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setPhase('active')}
                  className={`btn-3d inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl border-b-4 text-sm font-bold cursor-pointer ${
                    hasInteractiveQuestions
                      ? 'bg-violet-50 border-2 border-violet-200 text-violet-800 hover:bg-violet-100'
                      : 'bg-indigo-600 border-indigo-800 text-white hover:bg-indigo-700'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  PDF Booklet + Physical OMR Mode
                </button>

                <button
                  type="button"
                  onClick={onPrintOmr}
                  className="btn-3d inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-white border-2 border-indigo-200 border-b-4 text-indigo-700 text-sm font-bold hover:bg-indigo-50 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Print OMR Sheet
                </button>

                <button
                  type="button"
                  onClick={() => openGradeModal('scan')}
                  className="btn-3d inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-200 border-b-4 text-emerald-800 text-sm font-bold hover:bg-emerald-100 cursor-pointer"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  Already Finished? Grade OMR Now
                </button>
              </div>
            </div>
          </div>
        </div>

        <OmrGradeModal
          open={gradeModalOpen}
          paper={paper}
          elapsedSeconds={0}
          defaultTab={gradeDefaultTab}
          onClose={() => setGradeModalOpen(false)}
          onSubmit={(ans, method) => {
            setGradeModalOpen(false);
            onCompleteAttempt(ans, 0, method);
          }}
        />
      </div>
    );
  }

  // ACTIVE EXAM HALL SCREEN
  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Exam Header with Pinned Top-Right Countdown Timer */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b-2 border-indigo-100 shadow-xs px-3 sm:px-6 py-2.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setConfirmExitOpen(true)}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              title="Leave Exam Hall"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {subjectMeta.emoji} {paper.title}
              </div>
              <div className="text-xs text-slate-500">
                Class {paper.classLevel} {paper.subject} · {paper.questionCount}Q · {maxMarks} Marks
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {/* Optional Digital Bubble Pad toggle for printer-free practice */}
            <button
              type="button"
              onClick={() => setShowDigitalSheet((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl border-2 text-xs font-bold cursor-pointer ${
                showDigitalSheet
                  ? 'bg-violet-600 text-white border-violet-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <CheckSquare className="w-4 h-4" />
              <span className="hidden sm:inline">Digital Bubbles</span> ({digitalFilledCount}/{paper.questionCount})
            </button>

            {!strictMode && (
              <>
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  className="p-2 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                  title={paused ? 'Resume timer' : 'Pause timer'}
                >
                  {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  className="p-2 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                  title="Reset timer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </>
            )}

            {/* Pinned Top-Right Escalating Countdown Timer */}
            <div
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl border-b-4 font-mono-tabular text-base sm:text-lg font-bold shadow-sm ${timerStyle}`}
              aria-live="polite"
            >
              <Clock className="w-4 h-4" />
              {formatDuration(remainingSec)}
            </div>

            <button
              type="button"
              onClick={() => openGradeModal(digitalFilledCount > 0 ? 'manual' : 'scan')}
              className="btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-emerald-500 border-b-4 border-emerald-700 text-white text-xs sm:text-sm font-bold hover:bg-emerald-600 cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4" />
              Finish &amp; Grade OMR
            </button>
          </div>
        </div>
      </header>

      {/* Time's Up Banner */}
      {timesUp && (
        <div className="bg-rose-600 text-white px-4 py-3 text-center flex flex-wrap items-center justify-center gap-3 shadow-md">
          <span className="font-bold text-sm sm:text-base">
            ⏰ Time&apos;s Up! Pencils down — let&apos;s scan your OMR sheet!
          </span>
          <button
            type="button"
            onClick={() => openGradeModal(digitalFilledCount > 0 ? 'manual' : 'scan')}
            className="px-4 py-1.5 rounded-xl bg-white text-rose-700 text-xs font-bold cursor-pointer"
          >
            Open OMR Grader →
          </button>
        </div>
      )}

      {/* Main Content: PDF Viewer + Optional Side-by-Side Digital Bubble Pad */}
      <div className="max-w-7xl w-full mx-auto p-3 sm:p-5 flex-1">
        <div className={`grid gap-5 ${showDigitalSheet ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'}`}>
          <div className={showDigitalSheet ? 'lg:col-span-8' : ''}>
            {pdfLoading && (
              <div className="rounded-3xl bg-white border-2 border-indigo-100 p-16 text-center text-sm font-bold text-indigo-600">
                Opening question paper…
              </div>
            )}
            {pdfError && (
              <div className="rounded-3xl bg-white border-2 border-rose-200 p-10 text-center space-y-2">
                <p className="text-sm font-bold text-rose-600">{pdfError}</p>
                <p className="text-xs text-slate-500">
                  You can still time the exam using a physical booklet and click &ldquo;Finish &amp; Grade OMR&rdquo; when done.
                </p>
              </div>
            )}
            {pdfBytes && <PdfCanvasViewer pdfBytes={pdfBytes} title={paper.title} />}
          </div>

          {showDigitalSheet && (
            <aside className="lg:col-span-4 rounded-3xl bg-white border-2 border-violet-200 shadow-sm p-4 flex flex-col max-h-[82vh] lg:sticky lg:top-20">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Digital OMR Bubble Pad</h3>
                  <p className="text-xs text-slate-500">
                    Great for iPad practice without a printer!
                  </p>
                </div>
                <span className="text-xs font-mono-tabular font-bold px-2.5 py-1 rounded-full bg-violet-100 text-violet-800">
                  {digitalFilledCount}/{paper.questionCount}
                </span>
              </div>

              <div className="overflow-y-auto py-3 space-y-1.5 flex-1 pr-1">
                {Array.from({ length: paper.questionCount }, (_, i) => {
                  const q = i + 1;
                  const val = digitalAnswers[q] || '';
                  const isAch = paper.sections.some(
                    (s) => s.isAchievers && q >= s.startQ && q <= s.endQ
                  );
                  return (
                    <div
                      key={q}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl border ${
                        isAch
                          ? 'bg-amber-50/70 border-amber-200'
                          : 'bg-slate-50/70 border-slate-200'
                      }`}
                    >
                      <span className="text-xs font-mono-tabular font-bold text-slate-700 w-10">
                        {isAch ? `⚡${q}` : `Q${q}`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {OMR_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => toggleDigitalBubble(q, opt)}
                            className={`w-7 h-7 rounded-full text-xs font-bold cursor-pointer transition-all ${
                              val === opt
                                ? 'bg-violet-600 text-white scale-105'
                                : 'bg-white text-slate-600 border border-slate-300 hover:border-violet-400'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => openGradeModal('manual')}
                className="btn-3d mt-3 w-full py-2.5 rounded-2xl bg-emerald-500 border-b-4 border-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Review &amp; Submit Digital Sheet →
              </button>
            </aside>
          )}
        </div>
      </div>

      {/* Modals */}
      <OmrGradeModal
        open={gradeModalOpen}
        paper={paper}
        elapsedSeconds={elapsedSeconds}
        initialAnswers={digitalFilledCount > 0 ? digitalAnswers : undefined}
        defaultTab={gradeDefaultTab}
        onClose={() => {
          setGradeModalOpen(false);
          if (!timesUp) setPaused(false);
        }}
        onSubmit={(ans, method) => {
          setGradeModalOpen(false);
          onCompleteAttempt(ans, elapsedSeconds, method);
        }}
      />

      <ConfirmModal
        open={confirmExitOpen}
        title="Leave the Exam Hall?"
        message="Your current timer will stop if you head back to the Quest Library. Are you sure you want to exit?"
        confirmLabel="Yes, Leave Exam"
        cancelLabel="Keep Solving"
        danger
        mood="think"
        onConfirm={onExit}
        onCancel={() => setConfirmExitOpen(false)}
      />

      <ConfirmModal
        open={confirmResetOpen}
        title="Reset Countdown Timer?"
        message={`This will restart the clock back to ${paper.durationMinutes}:00.`}
        confirmLabel="Reset Clock"
        cancelLabel="Cancel"
        mood="think"
        onConfirm={resetTimer}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
};

