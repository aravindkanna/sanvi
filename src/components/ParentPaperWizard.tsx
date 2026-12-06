import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Lock,
  Save,
  Upload,
} from 'lucide-react';
import { getDefaultSofSections, SUBJECT_LIST } from '../constants/sofSchemes';
import { parseBulkAnswerKey, parseBulkExplanations } from '../lib/bulkKeyParser';
import { OMR_OPTIONS } from '../lib/omrLayout';
import type {
  OptionChoice,
  PaperRecord,
  StructuredQuestion,
  SubjectCode,
} from '../types/olympiad';
import { BookPhotoExtractor } from './BookPhotoExtractor';

interface ParentPaperWizardProps {
  initialPaper?: PaperRecord | null;
  initialAnswerKey?: Record<number, OptionChoice>;
  initialExplanations?: Record<number, string>;
  geminiKey: string;
  onSaveGeminiKey: (key: string) => Promise<void>;
  onSavePaper: (paper: PaperRecord) => Promise<void>;
  onCancel: () => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export const ParentPaperWizard: React.FC<ParentPaperWizardProps> = ({
  initialPaper,
  initialAnswerKey = {},
  initialExplanations = {},
  geminiKey,
  onSaveGeminiKey,
  onSavePaper,
  onCancel,
  onNotice,
  onError,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [title, setTitle] = useState(initialPaper?.title || '');
  const [subject, setSubject] = useState<SubjectCode>(initialPaper?.subject || 'IMO');
  const [classLevel, setClassLevel] = useState(initialPaper?.classLevel || 5);
  const [year, setYear] = useState(initialPaper?.year || '2026');
  const [level, setLevel] = useState<'Level 1' | 'Level 2' | 'Practice'>(
    initialPaper?.level || 'Level 1'
  );
  const [questionCount, setQuestionCount] = useState<35 | 50>(initialPaper?.questionCount || 50);
  const [durationMinutes, setDurationMinutes] = useState(initialPaper?.durationMinutes || 60);
  const [published, setPublished] = useState(initialPaper ? initialPaper.published !== false : true);
  const [questions, setQuestions] = useState<StructuredQuestion[]>(initialPaper?.questions || []);
  const [answerKey, setAnswerKey] = useState<Record<number, OptionChoice>>(initialAnswerKey);
  const [explanations, setExplanations] = useState<Record<number, string>>(initialExplanations);
  const [bulkKeyText, setBulkKeyText] = useState('');
  const [bulkExpText, setBulkExpText] = useState('');
  const [showBubbleGrid, setShowBubbleGrid] = useState(false);
  const [saving, setSaving] = useState(false);

  const keyCount = Object.keys(answerKey).length;

  const handlePublish = async () => {
    if (!title.trim()) {
      onError('Give this test a title first (Step 1).');
      setStep(1);
      return;
    }
    if (published && questions.length === 0) {
      onError(
        'Upload a PDF or scan at least 1 workbook page in Step 2 before publishing to your child!'
      );
      setStep(2);
      return;
    }

    setSaving(true);
    try {
      const paper: PaperRecord = {
        id: initialPaper?.id || `cpaper_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim(),
        subject,
        classLevel,
        year: year.trim() || '2026',
        level,
        questionCount,
        durationMinutes,
        sections: getDefaultSofSections(subject, questionCount),
        questions,
        answerKey,
        explanations,
        published,
        createdAt: initialPaper?.createdAt || new Date().toISOString(),
      };
      await onSavePaper(paper);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-3xl bg-white border-2 border-indigo-200 shadow-md p-5 sm:p-6 space-y-5">
      {/* Wizard Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-indigo-100">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            {initialPaper ? `Edit: ${initialPaper.title}` : 'Add a New Practice Test'}
          </h2>
          <p className="text-xs text-slate-500">
            Follow 3 quick steps — answer keys stay locked away from your child.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
        >
          ← Back to Library
        </button>
      </div>

      {/* Clickable 3-Step Stepper */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { num: 1 as const, label: '1. Test Info', done: Boolean(title.trim()) },
          { num: 2 as const, label: `2. Questions (${questions.length})`, done: questions.length > 0 },
          { num: 3 as const, label: `3. Answer Key (${keyCount})`, done: keyCount > 0 },
        ].map((s) => (
          <button
            key={s.num}
            type="button"
            onClick={() => setStep(s.num)}
            className={`py-2.5 px-3 rounded-2xl text-xs font-bold border-2 transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              step === s.num
                ? 'bg-indigo-600 border-indigo-700 text-white shadow-xs'
                : s.done
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-indigo-50'
            }`}
          >
            {s.done && step !== s.num && <Check className="w-3.5 h-3.5" />}
            {s.label}
          </button>
        ))}
      </div>

      {/* STEP 1: BASIC INFO */}
      {step === 1 && (
        <div className="space-y-4">
          <label className="block space-y-1.5 text-xs font-bold text-slate-700">
            Test Title *
            <input
              type="text"
              placeholder="e.g., MTG IMO Class 5 — 2024 Set A"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-xs font-bold text-slate-700 block">Choose Subject</span>
            <div className="flex flex-wrap gap-2">
              {SUBJECT_LIST.map((s) => (
                <button
                  key={s.code}
                  type="button"
                  onClick={() => setSubject(s.code)}
                  className={`px-3.5 py-2 rounded-xl border-2 text-xs font-bold cursor-pointer transition-all ${
                    subject === s.code
                      ? 'bg-indigo-600 border-indigo-700 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
                  }`}
                >
                  {s.emoji} {s.code}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="space-y-1 text-xs font-bold text-slate-600">
              Class
              <select
                value={classLevel}
                onChange={(e) => {
                  const cls = Number(e.target.value);
                  setClassLevel(cls);
                  setQuestionCount(cls <= 4 ? 35 : 50);
                }}
                className="w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 text-sm bg-white"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((c) => (
                  <option key={c} value={c}>
                    Class {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs font-bold text-slate-600">
              Total Questions
              <select
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value) as 35 | 50)}
                className="w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 text-sm bg-white"
              >
                <option value={50}>50 Questions</option>
                <option value={35}>35 Questions</option>
              </select>
            </label>

            <label className="space-y-1 text-xs font-bold text-slate-600">
              Time Limit (min)
              <input
                type="number"
                min={10}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 60)}
                className="w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 text-sm"
              />
            </label>

            <label className="space-y-1 text-xs font-bold text-slate-600">
              Year / Set
              <input
                type="text"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 text-sm"
              />
            </label>
          </div>

          <div className="flex items-center justify-between pt-2">
            <div className="flex items-center gap-2">
              {(['Level 1', 'Level 2', 'Practice'] as const).map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setLevel(lv)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    level === lv
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                      : 'bg-white border-slate-200 text-slate-500'
                  }`}
                >
                  {lv}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                if (!title.trim()) {
                  onError('Enter a short test title (e.g., IMO Class 5 Set A).');
                  return;
                }
                setStep(2);
              }}
              className="btn-3d inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              Next: Add Questions
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: UPLOAD PDF OR SNAP BOOK PHOTOS */}
      {step === 2 && (
        <div className="space-y-4">
          <BookPhotoExtractor
            geminiApiKey={geminiKey}
            questionCount={questionCount}
            questions={questions}
            onSaveGeminiKey={onSaveGeminiKey}
            onQuestionsChange={setQuestions}
            onAnswerKeyExtracted={(k, exp) => {
              setAnswerKey((prev) => ({ ...prev, ...k }));
              setExplanations((prev) => ({ ...prev, ...exp }));
            }}
            onNotice={onNotice}
            onError={onError}
          />

          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="btn-3d inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              Next: Answer Key &amp; Publish
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: PRIVATE ANSWER KEY & PUBLISH */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-900">
              <Lock className="w-4 h-4 text-emerald-700" />
              Answer Key Vault: {keyCount}/{questionCount} answers saved (100% hidden from kids)
            </div>
            <button
              type="button"
              onClick={() => setPublished((v) => !v)}
              className={`px-3.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                published
                  ? 'bg-emerald-600 border-emerald-700 text-white'
                  : 'bg-white border-slate-300 text-slate-600'
              }`}
            >
              {published ? '✓ Ready for Child to Take' : 'Save as Hidden Draft'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">
                Paste Answer Key (supports 1.(A) 2.(C) or A C B D…)
              </label>
              <textarea
                rows={3}
                placeholder="1. (C) 2. (A) 3. (D) 4. (B) ..."
                value={bulkKeyText}
                onChange={(e) => setBulkKeyText(e.target.value)}
                className="w-full p-3 rounded-xl border-2 border-slate-200 text-xs font-mono-tabular"
              />
              <button
                type="button"
                onClick={() => {
                  const parsed = parseBulkAnswerKey(bulkKeyText, questionCount);
                  setAnswerKey((prev) => ({ ...prev, ...parsed }));
                  onNotice(`Loaded ${Object.keys(parsed).length} private answer keys!`);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-100 text-indigo-800 text-xs font-bold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" /> Apply Answer Key
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">
                Optional Step-by-Step Explanations
              </label>
              <textarea
                rows={3}
                placeholder="1. Add consecutive odd numbers..."
                value={bulkExpText}
                onChange={(e) => setBulkExpText(e.target.value)}
                className="w-full p-3 rounded-xl border-2 border-slate-200 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const parsed = parseBulkExplanations(bulkExpText, questionCount);
                  setExplanations((prev) => ({ ...prev, ...parsed }));
                  onNotice(`Loaded ${Object.keys(parsed).length} explanations!`);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" /> Apply Explanations
              </button>
            </div>
          </div>

          {/* Collapsible 50-Question Bubble Grid (no longer a cluttered 200-button wall!) */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <button
              type="button"
              onClick={() => setShowBubbleGrid((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer"
            >
              <span>
                Tap-to-Edit Individual Answers ({keyCount}/{questionCount} filled)
              </span>
              {showBubbleGrid ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {showBubbleGrid && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-1.5 pt-3">
                {Array.from({ length: questionCount }, (_, i) => {
                  const q = i + 1;
                  const val = answerKey[q];
                  return (
                    <div
                      key={q}
                      className="rounded-xl px-2 py-1.5 bg-white border border-slate-200 flex items-center justify-between gap-1"
                    >
                      <span className="font-mono-tabular text-xs font-bold text-slate-600 w-6">
                        {q}
                      </span>
                      <div className="flex items-center gap-1">
                        {OMR_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              setAnswerKey((prev) => {
                                const next = { ...prev };
                                if (next[q] === opt) delete next[q];
                                else next[q] = opt;
                                return next;
                              })
                            }
                            className={`w-6 h-6 rounded-full text-[11px] font-bold cursor-pointer ${
                              val === opt
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-50 text-slate-500 border border-slate-300'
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
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Questions
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handlePublish()}
              className="btn-3d inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving
                ? 'Saving Test…'
                : initialPaper
                  ? 'Save Changes'
                  : published
                    ? 'Save & Assign to Child'
                    : 'Save Draft'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

