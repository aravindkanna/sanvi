import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BookOpen,
  CheckCircle2,
  Edit3,
  HelpCircle,
  Inbox,
  LogOut,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { SUBJECTS } from '../constants/sofSchemes';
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
import type {
  CloudSubmission,
  OptionChoice,
  PaperRecord,
  StudentProfile,
} from '../types/olympiad';
import { ConfirmModal } from './ConfirmModal';
import { HowToUseModal } from './HowToUseModal';
import { OllieOwl } from './OllieOwl';
import { ParentInboxTab } from './ParentInboxTab';
import { ParentKidsTab } from './ParentKidsTab';
import { ParentPaperWizard } from './ParentPaperWizard';
import { TelemetryAnalyticsModal } from './TelemetryAnalyticsModal';

interface CloudParentDashboardProps {
  user: User;
  onSignOut: () => void;
}

type ParentTab = 'inbox' | 'papers' | 'kids';

export const CloudParentDashboard: React.FC<CloudParentDashboardProps> = ({
  user,
  onSignOut,
}) => {
  const [tab, setTab] = useState<ParentTab>('inbox');
  const [papers, setPapers] = useState<PaperRecord[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [submissions, setSubmissions] = useState<CloudSubmission[]>([]);
  const [geminiKey, setGeminiKey] = useState('');

  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showGuide, setShowGuide] = useState(false);

  // Paper Wizard state (only opens when creating or editing — Library stays clean at the top!)
  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingPaper, setEditingPaper] = useState<PaperRecord | null>(null);
  const [editingKey, setEditingKey] = useState<Record<number, OptionChoice>>({});
  const [editingExp, setEditingExp] = useState<Record<number, string>>({});

  // Analytics modal
  const [selectedSub, setSelectedSub] = useState<CloudSubmission | null>(null);
  const [selectedKey, setSelectedKey] = useState<Record<number, OptionChoice>>({});
  const [selectedExp, setSelectedExp] = useState<Record<number, string>>({});

  // Confirmation modals (zero native browser dialogs!)
  const [deletePaperTarget, setDeletePaperTarget] = useState<PaperRecord | null>(null);
  const [deleteSubTarget, setDeleteSubTarget] = useState<CloudSubmission | null>(null);
  const [deleteStudentTarget, setDeleteStudentTarget] = useState<StudentProfile | null>(null);

  const gradingInFlightRef = useRef<Set<string>>(new Set());
  const starterBackfillRanRef = useRef(false);

  // Honor QR deep-link (?action=new) by landing straight on the Add Test / Camera wizard
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('action') === 'new') {
        setTab('papers');
        setWizardOpen(true);
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      // ignore
    }
  }, []);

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

  // One-time auto-heal: backfill structured questions onto any empty starter papers in Firestore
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
          if (fresh?.questions?.length) {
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

  // Auto-grade any pending_review submission using parent-only private answer keys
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

  const handleOpenAnalytics = async (sub: CloudSubmission) => {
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
        `Loaded ${starters.length} starter mocks (50 interactive questions each)! They are live on your child's Exam Hall.`
      );
      setTab('papers');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load starter papers.');
    }
  };

  const handleStartNewPaper = () => {
    setEditingPaper(null);
    setEditingKey({});
    setEditingExp({});
    setWizardOpen(true);
    setTab('papers');
  };

  const handleEditPaper = async (paper: PaperRecord) => {
    setEditingPaper(paper);
    try {
      const priv = await getParentPaperPrivateKey(user.uid, paper.id);
      setEditingKey(priv.answerKey);
      setEditingExp(priv.explanations);
    } catch {
      setEditingKey({});
      setEditingExp({});
    }
    setWizardOpen(true);
    setTab('papers');
  };

  const unreviewedCount = submissions.filter((s) => !s.releasedToStudent).length;
  const readyPapersCount = papers.filter((p) => (p.questions?.length || 0) > 0).length;
  const setupStep1Done = students.length > 0;
  const setupStep2Done = readyPapersCount > 0;
  const setupStep3Done = submissions.length > 0;
  const showSetupChecklist = !setupStep1Done || !setupStep2Done || !setupStep3Done;

  return (
    <div className="min-h-screen pb-16">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b-2 border-indigo-100">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <OllieOwl mood="cheer" size={42} />
            <div>
              <div className="font-display text-lg font-bold text-slate-900">
                Parent Dashboard
              </div>
              <div className="text-xs font-semibold text-slate-500">
                {user.email || user.displayName} · Synced with your child&apos;s device
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="btn-3d inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-amber-50 border-2 border-amber-200 border-b-4 text-xs font-bold text-amber-900 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              How to Use
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="btn-3d inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border-2 border-slate-200 border-b-4 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-6 space-y-5">
        {/* Smart 3-Step Getting Started Checklist */}
        {showSetupChecklist && (
          <div className="rounded-3xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white p-5 shadow-md space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm sm:text-base font-bold">
                Quick Setup Checklist (3 Simple Steps)
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(true)}
                className="text-xs font-bold text-indigo-100 underline cursor-pointer"
              >
                Read full 30-sec guide
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setTab('kids')}
                className={`text-left rounded-2xl p-3 border transition-all cursor-pointer ${
                  setupStep1Done
                    ? 'bg-emerald-500/25 border-emerald-300/50'
                    : 'bg-white/15 border-white/25 hover:bg-white/25'
                }`}
              >
                <div className="text-xs font-bold flex items-center gap-1.5">
                  {setupStep1Done ? <CheckCircle2 className="w-4 h-4 text-emerald-300" /> : '1.'}{' '}
                  Add Your Child
                </div>
                <div className="text-[11px] text-indigo-100 mt-0.5">
                  {setupStep1Done
                    ? `${students.length} child profile ready`
                    : 'Get a 1-tap iPad login code'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!setupStep2Done) void handleImportStarters();
                  else setTab('papers');
                }}
                className={`text-left rounded-2xl p-3 border transition-all cursor-pointer ${
                  setupStep2Done
                    ? 'bg-emerald-500/25 border-emerald-300/50'
                    : 'bg-amber-400 text-amber-950 border-amber-300 hover:bg-amber-300'
                }`}
              >
                <div className="text-xs font-bold flex items-center gap-1.5">
                  {setupStep2Done ? <CheckCircle2 className="w-4 h-4 text-emerald-300" /> : '2.'}{' '}
                  Add Practice Tests
                </div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    setupStep2Done ? 'text-indigo-100' : 'text-amber-900 font-semibold'
                  }`}
                >
                  {setupStep2Done
                    ? `${readyPapersCount} playable papers assigned`
                    : 'Click to load 4 Starter Mocks'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab('inbox')}
                className={`text-left rounded-2xl p-3 border transition-all cursor-pointer ${
                  setupStep3Done
                    ? 'bg-emerald-500/25 border-emerald-300/50'
                    : 'bg-white/15 border-white/25 hover:bg-white/25'
                }`}
              >
                <div className="text-xs font-bold flex items-center gap-1.5">
                  {setupStep3Done ? <CheckCircle2 className="w-4 h-4 text-emerald-300" /> : '3.'}{' '}
                  Review &amp; Release
                </div>
                <div className="text-[11px] text-indigo-100 mt-0.5">
                  See timing &amp; unlock score for kid
                </div>
              </button>
            </div>
          </div>
        )}

        {/* Primary 3-Tab Navigation */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('inbox');
              setWizardOpen(false);
            }}
            className={`btn-3d inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold border-b-4 cursor-pointer ${
              tab === 'inbox'
                ? 'bg-indigo-600 border-indigo-800 text-white'
                : 'bg-white border-indigo-100 text-slate-700 border-2'
            }`}
          >
            <Inbox className="w-4 h-4" />
            Test Results ({submissions.length})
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
            Test Library ({papers.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setTab('kids');
              setWizardOpen(false);
            }}
            className={`btn-3d inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold border-b-4 cursor-pointer ${
              tab === 'kids'
                ? 'bg-indigo-600 border-indigo-800 text-white'
                : 'bg-white border-indigo-100 text-slate-700 border-2'
            }`}
          >
            <Users className="w-4 h-4" />
            Kids &amp; Login Codes ({students.length})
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

        {/* TAB 1: TEST RESULTS */}
        {tab === 'inbox' && (
          <ParentInboxTab
            submissions={submissions}
            hasStudents={setupStep1Done}
            hasPapers={setupStep2Done}
            onOpenAnalytics={(sub) => void handleOpenAnalytics(sub)}
            onDeleteSubmission={setDeleteSubTarget}
            onGoToKids={() => setTab('kids')}
            onGoToPapers={() => setTab('papers')}
          />
        )}

        {/* TAB 2: TEST LIBRARY (AT TOP!) OR 3-STEP PAPER WIZARD */}
        {tab === 'papers' && (
          <section className="space-y-4">
            {wizardOpen ? (
              <ParentPaperWizard
                initialPaper={editingPaper}
                initialAnswerKey={editingKey}
                initialExplanations={editingExp}
                geminiKey={geminiKey}
                onSaveGeminiKey={async (k) => {
                  await saveParentGeminiKey(user.uid, k);
                  setGeminiKey(k);
                }}
                onSavePaper={async (paper) => {
                  await saveCloudPaper(user.uid, paper);
                  setWizardOpen(false);
                  setEditingPaper(null);
                  setNotice(
                    `Saved "${paper.title}" (${paper.questions?.length || 0} questions)! ${
                      paper.published ? 'Live on your child\'s Exam Hall now.' : 'Saved as draft.'
                    }`
                  );
                }}
                onCancel={() => {
                  setWizardOpen(false);
                  setEditingPaper(null);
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
            ) : (
              <>
                <div className="rounded-3xl bg-white border-2 border-indigo-100 p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Your Practice Tests ({papers.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Upload a digital PDF (no key needed), snap workbook photos, or load starter
                      mocks.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleImportStarters()}
                      className="btn-3d inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-amber-400 border-b-4 border-amber-600 text-amber-950 text-xs font-bold cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      Load 4 Starter Mocks
                    </button>
                    <button
                      type="button"
                      onClick={handleStartNewPaper}
                      className="btn-3d inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Add Test (PDF / Book Photo)
                    </button>
                  </div>
                </div>

                {papers.length === 0 ? (
                  <div className="rounded-3xl bg-white border-2 border-dashed border-indigo-200 p-10 text-center space-y-3">
                    <OllieOwl mood="think" size={76} />
                    <h3 className="text-base font-bold text-slate-900">No tests in your library yet</h3>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Tap <strong>Load 4 Starter Mocks</strong> for instant IMO &amp; NSO practice,
                      or click <strong>Add Test</strong> to upload a PDF or snap workbook pages!
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {papers.map((p) => {
                      const sub = SUBJECTS[p.subject];
                      const qLen = p.questions?.length || 0;
                      return (
                        <div
                          key={p.id}
                          className="rounded-3xl bg-white border-2 border-indigo-100 overflow-hidden shadow-xs flex flex-col justify-between"
                        >
                          <div>
                            <div className={`h-2 bg-gradient-to-r ${sub.ribbonClass}`} />
                            <div className="p-4 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${sub.badgeClass}`}
                                >
                                  {sub.emoji} Class {p.classLevel} {p.subject}
                                </span>
                                <span
                                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                    p.published && qLen > 0
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-amber-50 text-amber-800'
                                  }`}
                                >
                                  {p.published && qLen > 0
                                    ? '✓ Live for Child'
                                    : qLen === 0
                                      ? 'Needs Questions'
                                      : 'Hidden Draft'}
                                </span>
                              </div>
                              <div className="text-sm font-bold text-slate-900">{p.title}</div>
                              <div className="text-xs text-slate-500">
                                {qLen} interactive Qs · 🔒 {p.answerKeyCount || 0} private keys · ⏱{' '}
                                {p.durationMinutes}m
                              </div>
                            </div>
                          </div>

                          <div className="px-4 pb-4 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleEditPaper(p)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" /> Edit / Add Key
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletePaperTarget(p)}
                              className="p-2 rounded-xl border border-rose-200 text-rose-500 hover:bg-rose-50 cursor-pointer"
                              title="Delete paper"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* TAB 3: KIDS & LOGIN CODES */}
        {tab === 'kids' && (
          <ParentKidsTab
            students={students}
            onAddStudent={async ({ name, classLevel, pin }) => {
              setErrorMsg('');
              setNotice('');
              if (!/^\d{4,6}$/.test(pin.trim())) {
                setErrorMsg('Student PIN must be 4 to 6 digits.');
                return;
              }
              try {
                const created = await createOrUpdateStudent(user.uid, { name, classLevel, pin });
                setNotice(
                  `Created ${created.name}'s profile! Family Code: ${created.accessCodeDisplay} · PIN: ${pin}`
                );
              } catch (err) {
                setErrorMsg(
                  err instanceof Error ? err.message : 'Could not create student profile.'
                );
              }
            }}
            onRequestDeleteStudent={setDeleteStudentTarget}
          />
        )}
      </main>

      <HowToUseModal
        open={showGuide}
        defaultAudience="parent"
        onClose={() => setShowGuide(false)}
      />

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
              ? `Scorecard released to ${selectedSub.studentName}!`
              : 'Scorecard hidden from student view.'
          );
        }}
      />

      <ConfirmModal
        open={Boolean(deletePaperTarget)}
        title="Delete Practice Test?"
        message={`Delete "${deletePaperTarget?.title}" and its private answer key permanently?`}
        confirmLabel="Delete Test"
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
        message="Remove this submitted test and its timing report permanently?"
        confirmLabel="Delete"
        danger
        onConfirm={() => {
          if (deleteSubTarget) void deleteCloudSubmission(user.uid, deleteSubTarget.id);
          setDeleteSubTarget(null);
        }}
        onCancel={() => setDeleteSubTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteStudentTarget)}
        title="Remove Child Profile?"
        message={`Remove ${deleteStudentTarget?.name} (${deleteStudentTarget?.accessCodeDisplay})? Their login code will stop working immediately.`}
        confirmLabel="Remove Child"
        danger
        onConfirm={() => {
          if (deleteStudentTarget) void deleteStudentProfile(user.uid, deleteStudentTarget);
          setDeleteStudentTarget(null);
        }}
        onCancel={() => setDeleteStudentTarget(null)}
      />
    </div>
  );
};
