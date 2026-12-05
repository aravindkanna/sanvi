import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import { SUBJECTS } from '../constants/sofSchemes';
import { buildParentShareSummary, computeAttemptXp } from '../lib/gamification';
import { formatDuration } from '../lib/grading';
import { examSounds } from '../lib/sound';
import type { AttemptRecord, PaperRecord, UserRole } from '../types/olympiad';
import { ConfirmModal } from './ConfirmModal';
import { MistakeDrillModal } from './MistakeDrillModal';
import { OllieOwl, type OllieMood } from './OllieOwl';

interface ResultReportProps {
  paper: PaperRecord;
  attempt: AttemptRecord;
  paperAttempts: AttemptRecord[];
  studentName: string;
  role: UserRole;
  onBack: () => void;
  onSelectAttempt: (attempt: AttemptRecord) => void;
  onRetake: () => void;
  onDeleteAttempt: (attemptId: string) => void;
}

type ReviewFilter = 'all' | 'wrong' | 'skipped' | 'correct' | 'achievers';

const CONFETTI_COLORS = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#38bdf8', '#8b5cf6'];

export const ResultReport: React.FC<ResultReportProps> = ({
  paper,
  attempt,
  paperAttempts,
  studentName,
  role,
  onBack,
  onSelectAttempt,
  onRetake,
  onDeleteAttempt,
}) => {
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [copied, setCopied] = useState(false);
  const [drillOpen, setDrillOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const pct = attempt.maxScore > 0 ? Math.round((attempt.score / attempt.maxScore) * 100) : 0;
  const attempted = attempt.correctCount + attempt.wrongCount;
  const accuracyPct = attempted > 0 ? Math.round((attempt.correctCount / attempted) * 100) : 0;
  const xpEarned = computeAttemptXp(attempt);
  const showConfetti = pct >= 60;
  const subjectMeta = SUBJECTS[paper.subject];

  const ollieMood: OllieMood =
    pct >= 80 ? 'celebrate' : pct >= 60 ? 'cheer' : 'encourage';

  const heroHeadline =
    pct >= 85
      ? `Superstar Performance, ${studentName}!`
      : pct >= 60
        ? `Great Effort, ${studentName}!`
        : `Awesome Practice Run, ${studentName}!`;

  const heroSub =
    pct >= 85
      ? 'You are right in the Olympiad Gold Zone — keep polishing those Achievers questions!'
      : pct >= 60
        ? 'Solid foundation! Review your mistakes below and try a retake to beat this score.'
        : 'Every Olympiad champion improves by fixing mistakes. Use the Mistake Buster below!';

  useEffect(() => {
    if (showConfetti) {
      examSounds.celebrate();
    }
  }, [attempt.id, showConfetti]);

  const handleCopySummary = async () => {
    const text = buildParentShareSummary(studentName, paper, attempt);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  const achieversSection = paper.sections.find((s) => s.isAchievers);
  const missedOrSkippedCount = attempt.wrongCount + attempt.unattemptedCount;

  const questionsToShow = Array.from({ length: paper.questionCount }, (_, i) => i + 1).filter(
    (q) => {
      const stu = attempt.answers[q] || '';
      const key = paper.answerKey[q];
      const isCorrect = Boolean(stu && key && stu === key);
      const isSkipped = !stu;
      const isWrong = Boolean(stu && key && stu !== key);
      const isAch = Boolean(
        achieversSection && q >= achieversSection.startQ && q <= achieversSection.endQ
      );

      if (filter === 'wrong') return isWrong;
      if (filter === 'skipped') return isSkipped;
      if (filter === 'correct') return isCorrect;
      if (filter === 'achievers') return isAch;
      return true;
    }
  );

  const sortedHistory = [...paperAttempts].sort(
    (a, b) => a.attemptNumber - b.attemptNumber
  );

  return (
    <div className="min-h-screen py-6 px-4 relative overflow-x-hidden">
      {/* Lightweight Celebratory Confetti on >= 60% */}
      {showConfetti && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden z-40 no-print">
          {Array.from({ length: 28 }, (_, i) => (
            <span
              key={i}
              className="confetti-piece absolute top-0 w-2.5 h-4 rounded-xs"
              style={{
                left: `${(i * 3.6 + 2) % 98}%`,
                backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                animationDelay: `${(i % 7) * 0.14}s`,
              }}
            />
          ))}
        </div>
      )}

      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="btn-3d inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-white border-2 border-indigo-100 border-b-4 text-sm font-bold text-slate-700 hover:bg-indigo-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Quest Library
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopySummary()}
              className="btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-white border-2 border-indigo-100 border-b-4 text-xs font-bold text-indigo-700 hover:bg-indigo-50 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Copied for WhatsApp / Parent!' : 'Copy Parent Report'}
            </button>

            <button
              type="button"
              onClick={onRetake}
              className="btn-3d inline-flex items-center gap-1.5 px-5 py-2 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs sm:text-sm font-bold hover:bg-indigo-700 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Retake &amp; Beat This Score!
            </button>
          </div>
        </div>

        {/* Celebratory Hero Scorecard */}
        <div className="rounded-3xl bg-white border-2 border-indigo-100 shadow-lg overflow-hidden">
          <div className={`h-3 bg-gradient-to-r ${subjectMeta.ribbonClass}`} />
          <div className="p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left">
              <div className="animate-float shrink-0">
                <OllieOwl mood={ollieMood} size={96} />
              </div>
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <span className={`px-3 py-0.5 rounded-full text-xs font-bold border ${subjectMeta.badgeClass}`}>
                    {subjectMeta.emoji} {paper.title}
                  </span>
                  <span className="px-3 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                    +{xpEarned} Explorer XP
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{heroHeadline}</h1>
                <p className="text-sm text-slate-500 max-w-xl">{heroSub}</p>
              </div>
            </div>

            <div className="rounded-3xl bg-indigo-50 border-2 border-indigo-200 px-6 py-4 text-center shrink-0 min-w-[175px]">
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                Attempt #{attempt.attemptNumber} Score
              </div>
              <div className="font-mono-tabular text-4xl font-bold text-indigo-900 mt-1">
                {attempt.score}
                <span className="text-xl text-indigo-400">/{attempt.maxScore}</span>
              </div>
              <div className="text-sm font-bold text-emerald-700 mt-0.5">{pct}% Overall</div>
            </div>
          </div>

          {/* 4 Quick Stat Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-indigo-100 bg-slate-50/70 divide-x divide-y sm:divide-y-0 divide-indigo-100">
            <div className="p-4 text-center">
              <div className="text-xs font-bold text-slate-500">Correct</div>
              <div className="font-mono-tabular text-2xl font-bold text-emerald-600">
                {attempt.correctCount}
              </div>
            </div>
            <div className="p-4 text-center">
              <div className="text-xs font-bold text-slate-500">Wrong</div>
              <div className="font-mono-tabular text-2xl font-bold text-rose-600">
                {attempt.wrongCount}
              </div>
            </div>
            <div className="p-4 text-center">
              <div className="text-xs font-bold text-slate-500">Accuracy</div>
              <div className="font-mono-tabular text-2xl font-bold text-indigo-700">
                {accuracyPct}%
              </div>
            </div>
            <div className="p-4 text-center">
              <div className="text-xs font-bold text-slate-500 flex items-center justify-center gap-1">
                <Clock className="w-3.5 h-3.5" /> Time Taken
              </div>
              <div className="font-mono-tabular text-2xl font-bold text-slate-800">
                {attempt.timeTakenSeconds > 0 ? formatDuration(attempt.timeTakenSeconds) : 'Untimed'}
              </div>
            </div>
          </div>
        </div>

        {/* Section Power Bars + Retake Progress Timeline */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-3xl bg-white border-2 border-indigo-100 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" />
                Section Power Bars
              </h2>
              {missedOrSkippedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setDrillOpen(true)}
                  className="btn-3d inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 border-b-4 border-amber-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5" />
                  Fix My Mistakes ({missedOrSkippedCount})
                </button>
              )}
            </div>

            <div className="space-y-3.5">
              {attempt.sectionScores.map((sec) => {
                const secPct =
                  sec.maxMarks > 0 ? Math.round((sec.marksEarned / sec.maxMarks) * 100) : 0;
                return (
                  <div key={sec.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className={sec.isAchievers ? 'text-amber-800' : 'text-slate-700'}>
                        {sec.isAchievers ? '⚡ ' : ''}
                        {sec.name} (Q{sec.startQ}–Q{sec.endQ})
                      </span>
                      <span className="font-mono-tabular text-slate-800">
                        {sec.marksEarned}/{sec.maxMarks} marks ({secPct}%)
                      </span>
                    </div>
                    <div className="h-3.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          sec.isAchievers
                            ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                            : secPct >= 80
                              ? 'bg-gradient-to-r from-emerald-400 to-teal-500'
                              : 'bg-gradient-to-r from-indigo-500 to-violet-500'
                        }`}
                        style={{ width: `${secPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Retake Progress Timeline */}
          <div className="lg:col-span-5 rounded-3xl bg-white border-2 border-indigo-100 p-5 space-y-3">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-500" />
              Retake Progress Timeline
            </h2>
            <p className="text-xs text-slate-500">
              Click any past attempt on this paper to compare your progress!
            </p>
            <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
              {sortedHistory.map((hist) => {
                const histPct =
                  hist.maxScore > 0 ? Math.round((hist.score / hist.maxScore) * 100) : 0;
                const isSelected = hist.id === attempt.id;
                return (
                  <div
                    key={hist.id}
                    onClick={() => onSelectAttempt(hist)}
                    className={`rounded-2xl px-3.5 py-2.5 border-2 flex items-center justify-between gap-2 cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-indigo-50 border-indigo-400'
                        : 'bg-slate-50/70 border-slate-200 hover:border-indigo-200'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Attempt #{hist.attemptNumber}{' '}
                        <span className="text-slate-400 font-normal">
                          · {new Date(hist.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {hist.correctCount}✓ · {hist.wrongCount}✗ · {hist.unattemptedCount} skipped
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-sm font-bold text-indigo-700">
                        {hist.score}/{hist.maxScore} ({histPct}%)
                      </span>
                      {role === 'admin' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(hist.id);
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Delete attempt"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Question Detective Review */}
        <div className="rounded-3xl bg-white border-2 border-indigo-100 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-slate-900">Question Detective Review</h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', `All (${paper.questionCount})`],
                  ['wrong', `Fix Mistakes (${attempt.wrongCount})`],
                  ['skipped', `Skipped (${attempt.unattemptedCount})`],
                  ['correct', `Correct (${attempt.correctCount})`],
                  ['achievers', '⚡ Achievers'],
                ] as Array<[ReviewFilter, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    filter === id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {questionsToShow.map((q) => {
              const stu = attempt.answers[q] || '';
              const key = paper.answerKey[q];
              const isCorrect = Boolean(stu && key && stu === key);
              const isSkipped = !stu;
              const sec = paper.sections.find((s) => q >= s.startQ && q <= s.endQ);
              const marks = sec?.marksPerQ ?? 1;
              const exp = paper.explanations[q];

              return (
                <div
                  key={q}
                  className={`rounded-2xl p-3.5 border-2 space-y-1.5 ${
                    isCorrect
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : isSkipped
                        ? 'bg-slate-50 border-slate-200'
                        : 'bg-rose-50/60 border-rose-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {isCorrect ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                      )}
                      <span className="font-mono-tabular font-bold text-sm text-slate-900">
                        Q{q}
                      </span>
                      {sec?.isAchievers && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          ⚡ Achievers ({marks}m)
                        </span>
                      )}
                    </div>

                    <div className="text-xs font-bold flex items-center gap-2">
                      <span className="text-slate-600">
                        You: <strong className="font-mono-tabular">{stu || '—'}</strong>
                      </span>
                      <span className="text-emerald-700">
                        Key: <strong className="font-mono-tabular">{key || '?'}</strong>
                      </span>
                      <span className="font-mono-tabular px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-700">
                        +{isCorrect ? marks : 0}/{marks}
                      </span>
                    </div>
                  </div>
                  {exp && (
                    <p className="text-xs text-slate-600 leading-relaxed pl-6">{exp}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <MistakeDrillModal
        open={drillOpen}
        paper={paper}
        attempt={attempt}
        onClose={() => setDrillOpen(false)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete This Attempt?"
        message="This attempt will be permanently removed from the progress timeline."
        confirmLabel="Delete Attempt"
        danger
        onConfirm={() => {
          if (deleteTarget) onDeleteAttempt(deleteTarget);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

