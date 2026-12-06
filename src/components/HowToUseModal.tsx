import React, { useState } from 'react';
import {
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  GraduationCap,
  HelpCircle,
  Lock,
  Shield,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { OllieOwl } from './OllieOwl';

interface HowToUseModalProps {
  open: boolean;
  defaultAudience?: 'parent' | 'student';
  onClose: () => void;
}

export const HowToUseModal: React.FC<HowToUseModalProps> = ({
  open,
  defaultAudience = 'parent',
  onClose,
}) => {
  const [audience, setAudience] = useState<'parent' | 'student'>(defaultAudience);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl max-h-[92vh] rounded-3xl bg-white border-2 border-indigo-100 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-indigo-600 to-violet-600 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-white/15 rounded-2xl p-1.5">
              <OllieOwl mood="wave" size={44} />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-100 flex items-center gap-1">
                <HelpCircle className="w-3.5 h-3.5" />
                30-Second Quick Start Guide
              </div>
              <h2 className="text-lg sm:text-xl font-bold">How Olympiad Prep Studio Works</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            aria-label="Close guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Audience Switcher */}
        <div className="px-6 pt-4 pb-2">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100">
            <button
              type="button"
              onClick={() => setAudience('parent')}
              className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                audience === 'parent'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Shield className="w-4 h-4" />
              Parent Guide (3 Steps)
            </button>
            <button
              type="button"
              onClick={() => setAudience('student')}
              className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                audience === 'student'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              Kid Guide (3 Steps)
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 pt-3 overflow-y-auto space-y-4">
          {audience === 'parent' ? (
            <>
              <div className="rounded-2xl bg-indigo-50/70 border border-indigo-100 p-4 flex gap-3.5 items-start">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white font-display font-bold text-lg flex items-center justify-center shrink-0">
                  1
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    Create a Child Profile (No Email Needed!)
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Open the <strong>Kids &amp; Login Codes</strong> tab, enter your child&apos;s
                    name, class, and a simple 4-digit PIN. Tap{' '}
                    <strong>Copy 1-Tap iPad Link</strong> and send it to their tablet—their code
                    fills in automatically!
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-violet-50/70 border border-violet-100 p-4 flex gap-3.5 items-start">
                <div className="w-9 h-9 rounded-xl bg-violet-600 text-white font-display font-bold text-lg flex items-center justify-center shrink-0">
                  2
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    Add Practice Papers (3 Easy Ways)
                  </h3>
                  <ul className="text-xs sm:text-sm text-slate-600 space-y-1.5 leading-relaxed">
                    <li className="flex items-start gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      <span>
                        <strong>Instant Starters:</strong> Click <em>Load 4 Starter Mocks</em> to
                        get 200 ready-to-play IMO &amp; NSO questions right away.
                      </span>
                    </li>
                    <li className="flex items-start gap-1.5">
                      <BookOpen className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                      <span>
                        <strong>Upload a Digital PDF (Free, No Key):</strong> Drop any text-based
                        Olympiad PDF and all 50 questions extract automatically in 1 second.
                      </span>
                    </li>
                    <li className="flex items-start gap-1.5">
                      <Camera className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                      <span>
                        <strong>Snap Physical Workbook Pages:</strong> Paste a free 60-second
                        Google Gemini key once, snap photos of book pages, and diagrams crop
                        themselves automatically!
                      </span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="rounded-2xl bg-emerald-50/70 border border-emerald-100 p-4 flex gap-3.5 items-start">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-display font-bold text-lg flex items-center justify-center shrink-0">
                  3
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    Review Timing &amp; Release Scorecard
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Answer keys are <Lock className="w-3.5 h-3.5 inline text-emerald-700" />{' '}
                    <strong>strictly hidden</strong> from kids while they test. As soon as they
                    submit, you see their weighted score, time spent per question, exact solving
                    order, and second-guessed answers. Click{' '}
                    <strong>Release Scorecard</strong> whenever you&apos;re ready to review
                    mistakes together!
                  </p>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-2xl bg-indigo-50/70 border border-indigo-100 p-4 flex gap-3.5 items-start">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white font-display font-bold text-lg flex items-center justify-center shrink-0">
                  1
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    Enter Your Code &amp; Tap Your Secret PIN
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Ask your parent for your <strong>Family Code</strong> (like{' '}
                    <code className="bg-white px-1.5 py-0.5 rounded border border-indigo-200 font-mono-tabular text-xs font-bold">
                      MAYA-4821
                    </code>
                    ) and tap your 4-digit PIN on the keypad to enter your Exam Hall.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-amber-50/70 border border-amber-100 p-4 flex gap-3.5 items-start">
                <div className="w-9 h-9 rounded-xl bg-amber-500 text-white font-display font-bold text-lg flex items-center justify-center shrink-0">
                  2
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    Pick a Quest &amp; Beat the Clock!
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Tap <strong>Start Quest</strong>, check the timer{' '}
                    <Clock className="w-3.5 h-3.5 inline text-amber-600" />, and tap A, B, C, or D
                    for each question. Stuck on a tricky one? Tap{' '}
                    <strong>Flag for Review</strong> and come back to it later—there is{' '}
                    <strong>no negative marking</strong>!
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-emerald-50/70 border border-emerald-100 p-4 flex gap-3.5 items-start">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-display font-bold text-lg flex items-center justify-center shrink-0">
                  3
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    Submit &amp; Unlock Your Scorecard!
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Hit <strong>Submit Test</strong> when finished. Your answers fly straight to
                    your parent! Once they release your scorecard{' '}
                    <Trophy className="w-3.5 h-3.5 inline text-amber-500" />, tap{' '}
                    <strong>Review</strong> to earn XP and learn from any mistakes.
                  </p>
                </div>
              </div>
            </>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="btn-3d inline-flex items-center gap-1.5 px-6 py-2.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-sm font-bold cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Got It — Let&apos;s Go!
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

