import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BarChart3,
  BookOpen,
  Copy,
  Edit3,
  Inbox,
  LogOut,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { getDefaultSofSections, SUBJECT_LIST, SUBJECTS } from '../constants/sofSchemes';
import { parseBulkAnswerKey, parseBulkExplanations } from '../lib/bulkKeyParser';
import {
  createOrUpdateStudent,
  deleteCloudPaper,
  deleteCloudSubmission,
  deleteStudentProfile,
  getParentGeminiKey,
  getParentPaperPrivateKey,
  gradePendingCloudSubmission,
  saveCloudPaper,
  saveParentGeminiKey,
  subscribeParentPapers,
  subscribeParentSubmissions,
  subscribeStudents,
  toggleReleaseSubmissionToStudent,
} from '../lib/cloudStore';
import { ensureStarterPapersSeeded, listPapers } from '../lib/db';
import { formatDuration } from '../lib/grading';
import { OMR_OPTIONS } from '../lib/omrLayout';
import type {
  CloudSubmission,
  OptionChoice,
  PaperRecord,
  StructuredQuestion,
  StudentProfile,
  SubjectCode,
} from '../types/olympiad';
import { BookPhotoExtractor } from './BookPhotoExtractor';
import { ConfirmModal } from './ConfirmModal';
import { OllieOwl } from './OllieOwl';
import { TelemetryAnalyticsModal } from './TelemetryAnalyticsModal';

interface CloudParentDashboardProps {
  user: User;
  onSignOut: () => void;
}

export const CloudParentDashboard: React.FC<CloudParentDashboardProps> = ({
  user,
  onSignOut,
}) => {
  const [tab, setTab] = useState<'inbox' | 'papers' | 'kids'>('inbox');
  const [papers, setPapers] = useState<PaperRecord[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [submissions, setSubmissions] = useState<CloudSubmission[]>([]);
  const [geminiKey, setGeminiKey] = useState('');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Analytics modal
  const [selectedSub, setSelectedSub] = useState<CloudSubmission | null>(null);
  const [selectedKey, setSelectedKey] = useState<Record<number, OptionChoice>>({});
  const [selectedExp, setSelectedExp] = useState<Record<number, string>>({});

  // Student form
  const [kidName, setKidName] = useState('');
  const [kidClass, setKidClass] = useState(5);
  const [kidPin, setKidPin] = useState('2025');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Paper form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState<SubjectCode>('IMO');
  const [classLevel, setClassLevel] = useState(5);
  const [year, setYear] = useState('2026');
  const [level, setLevel] = useState<'Level 1' | 'Level 2' | 'Practice'>('Level 1');
  const [questionCount, setQuestionCount] = useState<35 | 50>(50);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [published, setPublished] = useState(true);
  const [questions, setQuestions] = useState<StructuredQuestion[]>([]);
  const [answerKey, setAnswerKey] = useState<Record<number, OptionChoice>>({});
  const [explanations, setExplanations] = useState<Record<number, string>>({});
  const [bulkKeyText, setBulkKeyText] = useState('');
  const [bulkExpText, setBulkExpText] = useState('');
  const [savingPaper, setSavingPaper] = useState(false);

  const [deletePaperTarget, setDeletePaperTarget] = useState<PaperRecord | null>(null);
  const [deleteSubTarget, setDeleteSubTarget] = useState<CloudSubmission | null>(null);

  const gradingInFlightRef = useRef<Set<string>>(new Set());
  const starterBackfillRanRef = useRef(false);

  // Subscribe to real-time Firestore collections
  useEffect(() => {
    void getParentGeminiKey(user.uid).then(setGeminiKey).catch(() => {});
    const unsubPapers = subscribeParentPapers(user.uid, setPapers);
    const unsubStudents = subscribeStudents(user.uid, setStudents);
    const unsubSubs = subscribeParentSubmissions(user.uid, setSubmissions);
    return () => {
      unsubPapers();
      unsubStudents();
      unsubSubs();
    };
  }, [user.uid]);

  // One-time auto-heal: if starter papers were imported earlier without structured questions,
  // backfill their 50 questions from the fresh manifest.json automatically.
  useEffect(() => {
    if (starterBackfillRanRef.current || papers.length === 0) return;
    const emptyStarters = papers.filter(
      (p) => p.id.startsWith('starter-') && (!p.questions || p.questions.length === 0)
    );
    if (emptyStarters.length === 0) return;
    starterBackfillRanRef.current = true;

    void (async () => {
      try {
        const base = import.meta.env.BASE_URL || '/';
        const res = await fetch(`${base}starter/manifest.json?t=${Date.now()}`);
        if (!res.ok) return;
        const manifest = (await res.json()) as PaperRecord[];
        const byId = new Map(manifest.map((m) => [m.id, m]));
        for (const prev of emptyStarters) {
          const fresh = byId.get(prev.id);
          if (fresh && fresh.questions && fresh.questions.length > 0) {
            await saveCloudPaper(user.uid, {
              ...fresh,
              createdAt: prev.createdAt || fresh.createdAt,
              published: prev.published !== false,
            });
          }
        }
      } catch (err) {
        console.warn('Starter backfill skipped:', err);
      }
    })();
  }, [papers, user.uid]);

  // Auto-grade any pending_review student submission using parent-only private answer keys!
  useEffect(() => {
    const pending = submissions.filter(
      (s) => s.status === 'pending_review' && !gradingInFlightRef.current.has(s.id)
    );
    if (pending.length === 0 || papers.length === 0) return;

    for (const sub of pending) {
      const paper = papers.find((p) => p.id === sub.paperId);
      if (!paper) continue;
      gradingInFlightRef.current.add(sub.id);
      void gradePendingCloudSubmission(user.uid, sub, paper)
        .catch((err) => console.error('Auto-grade failed:', err))
        .finally(() => gradingInFlightRef.current.delete(sub.id));
    }
  }, [submissions, papers, user.uid]);

  const openAnalytics = async (sub: CloudSubmission) => {
    setSelectedSub(sub);
    try {
      const priv = await getParentPaperPrivateKey(user.uid, sub.paperId);
      setSelectedKey(priv.answerKey);
      setSelectedExp(priv.explanations);
    } catch {
      setSelectedKey({});
      setSelectedExp({});
    }
  };

  const handleImportStarters = async () => {
    setErrorMsg('');
    setNotice('');
    try {
      const base = import.meta.env.BASE_URL || '/';
      const res = await fetch(`${base}starter/manifest.json?t=${Date.now()}`);
      let starters: PaperRecord[] = [];
      if (res.ok) {
        starters = (await res.json()) as PaperRecord[];
      } else {
        await ensureStarterPapersSeeded();
        starters = (await listPapers()).filter((p) => p.isStarter);
      }

      const existingMap = new Map(papers.map((p) => [p.id, p]));
      for (const st of starters) {
        const prev = existingMap.get(st.id);
        await saveCloudPaper(user.uid, {
          ...st,
          createdAt: prev?.createdAt || st.createdAt,
          published: true,
        });
      }
      setNotice(
        `Imported ${starters.length} verified IMO & NSO starter mocks (50 interactive questions each) into your Cloud Family!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to import starter papers.');
    }
  };

  const resetPaperForm = () => {
    setEditingId(null);
    setTitle('');
    setSubject('IMO');
    setClassLevel(5);
    setYear('2026');
    setLevel('Level 1');
    setQuestionCount(50);
    setDurationMinutes(60);
    setPublished(true);
    setQuestions([]);
    setAnswerKey({});
    setExplanations({});
    setBulkKeyText('');
    setBulkExpText('');
  };

  const startEditPaper = async (p: PaperRecord) => {
    setEditingId(p.id);
    setTitle(p.title);
    setSubject(p.subject);
    setClassLevel(p.classLevel);
    setYear(p.year);
    setLevel(p.level);
    setQuestionCount(p.questionCount);
    setDurationMinutes(p.durationMinutes);
    setPublished(p.published !== false);
    setQuestions(p.questions || []);
    const priv = await getParentPaperPrivateKey(user.uid, p.id);
    setAnswerKey(priv.answerKey);
    setExplanations(priv.explanations);
    setTab('papers');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSavePaper = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNotice('');
    if (!title.trim()) {
      setErrorMsg('Enter a paper title.');
      return;
    }
    setSavingPaper(true);
    try {
      const existing = editingId ? papers.find((p) => p.id === editingId) : undefined;
      const paper: PaperRecord = {
        id: existing?.id || `cpaper_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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
        createdAt: existing?.createdAt || new Date().toISOString(),
      };
      await saveCloudPaper(user.uid, paper);
      setNotice(
        `Saved "${paper.title}" to Cloud! ${
          published ? 'Visible on your child\'s iPad now (answer key strictly hidden).' : 'Saved as draft.'
        }`
      );
      resetPaperForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save cloud paper.');
    } finally {
      setSavingPaper(false);
    }
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNotice('');
    if (!/^\d{4,6}$/.test(kidPin.trim())) {
      setErrorMsg('Student PIN must be 4 to 6 digits.');
      return;
    }
    try {
      const created = await createOrUpdateStudent(user.uid, {
        name: kidName,
        classLevel: kidClass,
        pin: kidPin,
      });
      setNotice(
        `Created profile for ${created.name}! Share Family Code ${created.accessCodeDisplay} + PIN ${kidPin} to log in on their iPad.`
      );
      setKidName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create student profile.');
    }
  };

  const unreviewedCount = submissions.filter((s) => !s.releasedToStudent).length;

  return (
    <div className="min-h-screen pb-16">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b-2 border-indigo-100">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <OllieOwl mood="cheer" size={44} />
            <div>
              <div className="font-display text-lg font-bold text-slate-900">
                Parent Command Center
              </div>
              <div className="text-xs font-semibold text-slate-500">
                {user.email || user.displayName} · 100% GCP / Firebase Sync
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-white border-2 border-slate-200 border-b-4 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('inbox')}
            className={`btn-3d inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold border-b-4 cursor-pointer ${
              tab === 'inbox'
                ? 'bg-indigo-600 border-indigo-800 text-white'
                : 'bg-white border-indigo-100 text-slate-700 border-2'
            }`}
          >
            <Inbox className="w-4 h-4" />
            Submissions &amp; Telemetry ({submissions.length})
            {unreviewedCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 text-[11px]">
                {unreviewedCount} new
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab('papers')}
            className={`btn-3d inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold border-b-4 cursor-pointer ${
              tab === 'papers'
                ? 'bg-indigo-600 border-indigo-800 text-white'
                : 'bg-white border-indigo-100 text-slate-700 border-2'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Papers &amp; Book AI Scanner ({papers.length})
          </button>

          <button
            type="button"
            onClick={() => setTab('kids')}
            className={`btn-3d inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold border-b-4 cursor-pointer ${
              tab === 'kids'
                ? 'bg-indigo-600 border-indigo-800 text-white'
                : 'bg-white border-indigo-100 text-slate-700 border-2'
            }`}
          >
            <Users className="w-4 h-4" />
            Kids &amp; iPad Access Codes ({students.length})
          </button>
        </div>

        {notice && (
          <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-200 px-4 py-3 text-xs sm:text-sm font-bold text-emerald-800">
            ✓ {notice}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-2xl bg-rose-50 border-2 border-rose-200 px-4 py-3 text-xs sm:text-sm font-bold text-rose-700">
            ⚠ {errorMsg}
          </div>
        )}

        {/* Quick Onboarding Banner when brand new */}
        {students.length === 0 && (
          <div className="rounded-3xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white p-6 flex flex-wrap items-center justify-between gap-4 shadow-md">
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                Quick 2-Minute Setup
              </div>
              <h2 className="text-xl font-bold">Create Your Child&apos;s Student Code &amp; Load Starter Mocks</h2>
              <p className="text-xs text-indigo-100 max-w-xl">
                1) Create a child profile under &ldquo;Kids &amp; iPad Access Codes&rdquo; to get a Family Code + PIN. 2) Load our 4 built-in IMO/NSO mocks or snap photos from a physical workbook!
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTab('kids')}
                className="btn-3d px-4 py-2.5 rounded-2xl bg-white text-indigo-700 border-b-4 border-indigo-200 text-xs font-bold cursor-pointer"
              >
                + Add Child Profile
              </button>
              <button
                type="button"
                onClick={() => void handleImportStarters()}
                className="btn-3d px-4 py-2.5 rounded-2xl bg-amber-400 text-amber-950 border-b-4 border-amber-600 text-xs font-bold cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 inline mr-1" />
                Load 4 Starter Mocks
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: SUBMISSIONS & TELEMETRY INBOX */}
        {tab === 'inbox' && (
          <section className="space-y-4">
            {submissions.length === 0 ? (
              <div className="rounded-3xl bg-white border-2 border-indigo-100 p-10 text-center space-y-3">
                <div className="flex justify-center">
                  <OllieOwl mood="wave" size={84} />
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  No submitted tests yet!
                </h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  The moment your child submits a test on their iPad, it appears right here in real time—auto-graded with per-question timing, solving order, and answer-change logs.
                </p>
              </div>
            ) : (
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
                      className="rounded-3xl bg-white border-2 border-indigo-100 shadow-sm p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${meta.badgeClass}`}
                          >
                            {meta.emoji} {sub.studentName} · Class {sub.classLevel} {sub.subject}
                          </span>
                          <h3 className="text-base font-bold text-slate-900 mt-1.5">
                            {sub.paperTitle}
                          </h3>
                          <p className="text-xs text-slate-400">
                            {new Date(sub.createdAt).toLocaleString()} · Time:{' '}
                            {formatDuration(sub.timeTakenSeconds)}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          {sub.status === 'graded' ? (
                            <div className="font-mono-tabular text-xl font-bold text-indigo-700">
                              {sub.score}/{sub.maxScore}
                              <div className="text-xs text-emerald-700">{pct}%</div>
                            </div>
                          ) : (
                            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                              Grading…
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        <span className="text-xs font-bold text-slate-500">
                          {sub.releasedToStudent ? '✓ Released to Student' : '🔒 Parent Only (Not released)'}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void openAnalytics(sub)}
                            className="btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs font-bold cursor-pointer"
                          >
                            <BarChart3 className="w-3.5 h-3.5" />
                            View Timing &amp; Order
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteSubTarget(sub)}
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
            )}
          </section>
        )}

        {/* TAB 2: PAPERS & BOOK PHOTO AI SCANNER */}
        {tab === 'papers' && (
          <section className="space-y-6">
            <form
              onSubmit={(e) => void handleSavePaper(e)}
              className="rounded-3xl bg-white border-2 border-indigo-100 p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  <Plus className="w-5 h-5 text-indigo-600" />
                  {editingId ? 'Edit Cloud Paper' : 'Create / Scan New Olympiad Paper'}
                </h2>
                <div className="flex items-center gap-2">
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetPaperForm}
                      className="text-xs font-bold text-slate-500 hover:text-indigo-600 cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleImportStarters()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold cursor-pointer hover:bg-amber-100"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Import 4 Built-in Starter Mocks
                  </button>
                </div>
              </div>

              {/* Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <label className="sm:col-span-2 space-y-1 text-xs font-bold text-slate-600">
                  Paper Title *
                  <input
                    type="text"
                    required
                    placeholder="e.g., MTG IMO Class 5 — 2024 Set A"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm text-slate-900 outline-none focus:border-indigo-500"
                  />
                </label>

                <label className="space-y-1 text-xs font-bold text-slate-600">
                  Subject
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value as SubjectCode)}
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm bg-white"
                  >
                    {SUBJECT_LIST.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.emoji} {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs font-bold text-slate-600">
                  Class
                  <select
                    value={classLevel}
                    onChange={(e) => {
                      const cls = Number(e.target.value);
                      setClassLevel(cls);
                      setQuestionCount(cls <= 4 ? 35 : 50);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm bg-white"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((c) => (
                      <option key={c} value={c}>
                        Class {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs font-bold text-slate-600">
                  Questions / Duration (min)
                  <div className="flex gap-2">
                    <select
                      value={questionCount}
                      onChange={(e) => setQuestionCount(Number(e.target.value) as 35 | 50)}
                      className="flex-1 px-2.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm bg-white"
                    >
                      <option value={50}>50Q</option>
                      <option value={35}>35Q</option>
                    </select>
                    <input
                      type="number"
                      min={10}
                      max={180}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Number(e.target.value) || 60)}
                      className="w-20 px-2.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm"
                    />
                  </div>
                </label>

                <label className="space-y-1 text-xs font-bold text-slate-600">
                  Visibility for Student
                  <button
                    type="button"
                    onClick={() => setPublished((v) => !v)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border-2 text-xs font-bold cursor-pointer ${
                      published
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    {published ? '✓ Published to Student iPad' : 'Draft (Hidden from Student)'}
                  </button>
                </label>
              </div>

              {/* Book Photo AI Extractor */}
              <BookPhotoExtractor
                geminiApiKey={geminiKey}
                questionCount={questionCount}
                questions={questions}
                onSaveGeminiKey={async (k) => {
                  await saveParentGeminiKey(user.uid, k);
                  setGeminiKey(k);
                }}
                onQuestionsChange={setQuestions}
                onAnswerKeyExtracted={(k, exp) => {
                  setAnswerKey((prev) => ({ ...prev, ...k }));
                  setExplanations((prev) => ({ ...prev, ...exp }));
                }}
                onNotice={(m) => {
                  setErrorMsg('');
                  setNotice(m);
                }}
                onError={(m) => {
                  setNotice('');
                  setErrorMsg(m);
                }}
              />

              {/* Private Answer Key Bulk Paste + Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 block">
                    Private Answer Key Bulk Paste (Never sent to kid!)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="1.A 2.C 3.B 4.D ... or A C B D..."
                    value={bulkKeyText}
                    onChange={(e) => setBulkKeyText(e.target.value)}
                    className="w-full p-2.5 rounded-xl border-2 border-slate-200 text-xs font-mono-tabular"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const parsed = parseBulkAnswerKey(bulkKeyText, questionCount);
                      setAnswerKey((prev) => ({ ...prev, ...parsed }));
                      setNotice(`Filled ${Object.keys(parsed).length} private answer keys!`);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-100 text-indigo-800 text-xs font-bold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" /> Auto-Fill Key Grid
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 block">
                    Optional Explanations Bulk Paste
                  </label>
                  <textarea
                    rows={2}
                    placeholder="1. Multiply both sides..."
                    value={bulkExpText}
                    onChange={(e) => setBulkExpText(e.target.value)}
                    className="w-full p-2.5 rounded-xl border-2 border-slate-200 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const parsed = parseBulkExplanations(bulkExpText, questionCount);
                      setExplanations((prev) => ({ ...prev, ...parsed }));
                      setNotice(`Imported ${Object.keys(parsed).length} explanations!`);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" /> Import Explanations
                  </button>
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-slate-700 mb-2">
                  🔒 Private Parent-Only Answer Key Grid ({Object.keys(answerKey).length}/{questionCount})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-1.5">
                  {Array.from({ length: questionCount }, (_, i) => {
                    const q = i + 1;
                    const val = answerKey[q];
                    return (
                      <div
                        key={q}
                        className="rounded-xl px-2 py-1.5 bg-slate-50 border border-slate-200 flex items-center justify-between gap-1"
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
                                  : 'bg-white text-slate-500 border border-slate-300'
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
              </div>

              <button
                type="submit"
                disabled={savingPaper}
                className="btn-3d inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {savingPaper ? 'Saving to Cloud…' : editingId ? 'Update Cloud Paper' : 'Save & Publish Paper'}
              </button>
            </form>

            {/* Cloud Papers List */}
            <div className="rounded-3xl bg-white border-2 border-indigo-100 p-5 space-y-3">
              <h3 className="text-base font-bold text-slate-900">
                Your Cloud Papers ({papers.length})
              </h3>
              <div className="space-y-2">
                {papers.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-900">{p.title}</div>
                      <div className="text-xs text-slate-500">
                        Class {p.classLevel} {p.subject} · {p.questions?.length || 0} interactive Qs · 🔒{' '}
                        {p.answerKeyCount || 0} private keys ·{' '}
                        {p.published ? 'Published to Student' : 'Draft'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void startEditPaper(p)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-indigo-700 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletePaperTarget(p)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-rose-200 text-xs font-bold text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: KIDS & ACCESS CODES */}
        {tab === 'kids' && (
          <section className="space-y-5">
            <form
              onSubmit={(e) => void handleAddStudent(e)}
              className="rounded-3xl bg-white border-2 border-indigo-100 p-5 sm:p-6 space-y-4"
            >
              <h2 className="text-lg font-bold text-slate-900">
                Add Student Profile (No Email Needed for Kids!)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1 text-xs font-bold text-slate-600">
                  Student Name
                  <input
                    type="text"
                    required
                    placeholder="e.g., Aarav or Maya"
                    value={kidName}
                    onChange={(e) => setKidName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm text-slate-900"
                  />
                </label>
                <label className="space-y-1 text-xs font-bold text-slate-600">
                  Class
                  <select
                    value={kidClass}
                    onChange={(e) => setKidClass(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm bg-white"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((c) => (
                      <option key={c} value={c}>
                        Class {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-bold text-slate-600">
                  4-Digit Student PIN
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={kidPin}
                    onChange={(e) => setKidPin(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 font-mono-tabular text-sm"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="btn-3d inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Generate Family Code for Child
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {students.map((stu) => (
                <div
                  key={stu.id}
                  className="rounded-3xl bg-white border-2 border-indigo-100 p-5 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-lg font-bold text-slate-900">
                      {stu.name} <span className="text-xs text-slate-500">· Class {stu.classLevel}</span>
                    </div>
                    <div className="text-xs text-slate-600 mt-1">
                      iPad Family Code:{' '}
                      <strong className="font-mono-tabular text-indigo-700 text-sm">
                        {stu.accessCodeDisplay}
                      </strong>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard
                          .writeText(
                            `Open https://aravindkanna.github.io/sanvi/ -> I'm a Student -> Family Code: ${stu.accessCodeDisplay}`
                          )
                          .catch(() => {});
                        setCopiedId(stu.id);
                        setTimeout(() => setCopiedId(null), 2000);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedId === stu.id ? 'Copied!' : 'Copy Invite'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteStudentProfile(user.uid, stu)}
                      className="p-2 rounded-xl border border-rose-200 text-rose-500 hover:bg-rose-50 cursor-pointer"
                      title="Remove student"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Telemetry Analytics Modal */}
      <TelemetryAnalyticsModal
        open={Boolean(selectedSub)}
        submission={selectedSub}
        answerKey={selectedKey}
        explanations={selectedExp}
        onClose={() => setSelectedSub(null)}
        onToggleRelease={async (release) => {
          if (!selectedSub) return;
          await toggleReleaseSubmissionToStudent(user.uid, selectedSub, release);
          setSelectedSub({ ...selectedSub, releasedToStudent: release });
          setNotice(
            release
              ? `Released scorecard to ${selectedSub.studentName}'s iPad!`
              : 'Hid scorecard from student view.'
          );
        }}
      />

      <ConfirmModal
        open={Boolean(deletePaperTarget)}
        title="Delete Cloud Paper?"
        message={`Delete "${deletePaperTarget?.title}" and its private answer key from Firestore?`}
        confirmLabel="Delete Paper"
        danger
        onConfirm={() => {
          if (deletePaperTarget) void deleteCloudPaper(user.uid, deletePaperTarget.id);
          setDeletePaperTarget(null);
        }}
        onCancel={() => setDeletePaperTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteSubTarget)}
        title="Delete Submission?"
        message="Remove this student submission and its timing telemetry permanently?"
        confirmLabel="Delete"
        danger
        onConfirm={() => {
          if (deleteSubTarget) void deleteCloudSubmission(user.uid, deleteSubTarget.id);
          setDeleteSubTarget(null);
        }}
        onCancel={() => setDeleteSubTarget(null)}
      />
    </div>
  );
};
