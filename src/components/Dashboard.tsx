import React, { useMemo, useState } from 'react';
import {
  Award,
  Flame,
  LogOut,
  Play,
  Printer,
  Settings,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { getMaxMarks, SUBJECT_LIST, SUBJECTS } from '../constants/sofSchemes';
import { computeGamification } from '../lib/gamification';
import type {
  AppSettings,
  AttemptRecord,
  PaperRecord,
  SubjectCode,
  UserRole,
} from '../types/olympiad';
import { OllieOwl } from './OllieOwl';

interface DashboardProps {
  settings: AppSettings;
  role: UserRole;
  papers: PaperRecord[];
  attempts: AttemptRecord[];
  onStartPaper: (paper: PaperRecord) => void;
  onPrintOmr: (paper: PaperRecord) => void;
  onOpenLastResult: (paper: PaperRecord, attempt: AttemptRecord) => void;
  onOpenParentPortal: () => void;
  onLogout: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  settings,
  role,
  papers,
  attempts,
  onStartPaper,
  onPrintOmr,
  onOpenLastResult,
  onOpenParentPortal,
  onLogout,
}) => {
  const [classFilter, setClassFilter] = useState<number | 'ALL'>('ALL');
  const [subjectFilter, setSubjectFilter] = useState<SubjectCode | 'ALL'>('ALL');

  const gamification = useMemo(
    () => computeGamification(attempts, papers),
    [attempts, papers]
  );

  const availableClasses = useMemo(() => {
    const set = new Set<number>([5, 6]);
    papers.forEach((p) => set.add(p.classLevel));
    return Array.from(set).sort((a, b) => a - b);
  }, [papers]);

  const attemptsByPaper = useMemo(() => {
    const map = new Map<string, AttemptRecord[]>();
    for (const att of attempts) {
      const list = map.get(att.paperId) || [];
      list.push(att);
      map.set(att.paperId, list);
    }
    return map;
  }, [attempts]);

  const filteredPapers = useMemo(() => {
    return papers.filter((p) => {
      if (classFilter !== 'ALL' && p.classLevel !== classFilter) return false;
      if (subjectFilter !== 'ALL' && p.subject !== subjectFilter) return false;
      return true;
    });
  }, [papers, classFilter, subjectFilter]);

  const unlockedBadges = gamification.badges.filter((b) => b.unlocked).length;

  return (
    <div className="min-h-screen pb-14">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b-2 border-indigo-100">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <OllieOwl mood="wave" size={44} />
            <div>
              <div className="font-display text-lg font-bold text-slate-900 leading-tight">
                {settings.studentName}&apos;s Olympiad Prep Studio
              </div>
              <div className="text-xs font-bold text-indigo-600">
                {gamification.rank.emoji} Lv {gamification.rank.level} · {gamification.rank.title}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {gamification.streakDays > 0 && (
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-2xl bg-orange-50 border border-orange-200 text-xs font-bold text-orange-700">
                <Flame className="w-3.5 h-3.5 text-orange-500" />
                {gamification.streakDays}d Streak
              </span>
            )}

            {role === 'admin' && (
              <button
                type="button"
                onClick={onOpenParentPortal}
                className="btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-violet-600 border-b-4 border-violet-800 text-white text-xs font-bold hover:bg-violet-700 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                Parent Portal
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="btn-3d inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border-2 border-slate-200 border-b-4 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              title="Switch PIN / Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
              Lock
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 space-y-7">
        {/* Adventure Hero & Explorer XP Banner */}
        <section className="rounded-3xl bg-white border-2 border-indigo-100 shadow-sm p-5 sm:p-7 flex flex-col lg:flex-row items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left">
            <div className="animate-float shrink-0">
              <OllieOwl mood={attempts.length > 0 ? 'cheer' : 'wave'} size={90} />
            </div>
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-indigo-50 border border-indigo-100 text-xs font-bold text-indigo-700">
                <Sparkles className="w-3.5 h-3.5" />
                SOF Olympiad Adventure Hub
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
                Welcome back, {settings.studentName}!
              </h1>
              <p className="text-sm text-slate-500 max-w-xl">
                Pick a timed Olympiad paper below, bubble your physical OMR sheet (or use the built-in Digital Bubble Pad), and scan it for instant scores &amp; Explorer XP!
              </p>
            </div>
          </div>

          {/* Explorer Rank & XP Progress Card */}
          <div className="w-full lg:w-80 rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-50 border-2 border-indigo-100 p-4 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-indigo-950">
                {gamification.rank.emoji} {gamification.rank.title}
              </span>
              <span className="font-mono-tabular text-xs font-bold px-2.5 py-0.5 rounded-full bg-white text-indigo-700 border border-indigo-200">
                {gamification.totalXp} XP
              </span>
            </div>
            <div className="h-3 rounded-full bg-white border border-indigo-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-500"
                style={{ width: `${gamification.progressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>{gamification.totalAttempts} tests completed</span>
              <span>
                {gamification.rank.nextXp
                  ? `${gamification.rank.nextXp - gamification.totalXp} XP to next rank`
                  : 'Max Rank Achieved!'}
              </span>
            </div>
          </div>
        </section>

        {/* Trophy Badges Strip */}
        <section className="rounded-3xl bg-white border-2 border-indigo-100 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-500" />
              Trophy Badges ({unlockedBadges}/{gamification.badges.length})
            </h2>
            <span className="text-xs font-bold text-slate-400">
              +30 XP per test · +2 XP per mark
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {gamification.badges.map((b) => (
              <div
                key={b.id}
                title={b.description}
                className={`rounded-2xl p-3 border-2 text-center transition-all ${
                  b.unlocked
                    ? 'bg-amber-50/70 border-amber-200 text-slate-900 shadow-xs'
                    : 'bg-slate-50 border-slate-200 text-slate-400 opacity-65 grayscale'
                }`}
              >
                <div className="text-2xl">{b.emoji}</div>
                <div className="text-xs font-bold mt-1 leading-tight">{b.name}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Library Filters */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-bold text-slate-900">Olympiad Practice Library</h2>

            {/* Class Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setClassFilter('ALL')}
                className={`px-3.5 py-1.5 rounded-2xl text-xs font-bold cursor-pointer border-2 ${
                  classFilter === 'ALL'
                    ? 'bg-indigo-600 text-white border-indigo-700'
                    : 'bg-white text-slate-600 border-indigo-100 hover:bg-indigo-50'
                }`}
              >
                All Classes
              </button>
              {availableClasses.map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setClassFilter(cls)}
                  className={`px-3.5 py-1.5 rounded-2xl text-xs font-bold cursor-pointer border-2 ${
                    classFilter === cls
                      ? 'bg-indigo-600 text-white border-indigo-700'
                      : 'bg-white text-slate-600 border-indigo-100 hover:bg-indigo-50'
                  }`}
                >
                  Class {cls}
                </button>
              ))}
            </div>
          </div>

          {/* Subject Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSubjectFilter('ALL')}
              className={`whitespace-nowrap px-4 py-2 rounded-2xl text-xs font-bold border-2 cursor-pointer ${
                subjectFilter === 'ALL'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              All Subjects ({papers.length})
            </button>
            {SUBJECT_LIST.map((sub) => {
              const count = papers.filter((p) => p.subject === sub.code).length;
              return (
                <button
                  key={sub.code}
                  type="button"
                  onClick={() => setSubjectFilter(sub.code)}
                  className={`whitespace-nowrap px-4 py-2 rounded-2xl text-xs font-bold border-2 cursor-pointer ${
                    subjectFilter === sub.code
                      ? 'bg-indigo-600 text-white border-indigo-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'
                  }`}
                >
                  {sub.emoji} {sub.code} ({count})
                </button>
              );
            })}
          </div>

          {/* Paper Cards Grid */}
          {filteredPapers.length === 0 ? (
            <div className="rounded-3xl bg-white border-2 border-indigo-100 p-10 text-center space-y-3">
              <div className="flex justify-center">
                <OllieOwl mood="think" size={76} />
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                No papers match this filter yet!
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Switch filters above, or log in with the Parent PIN (<strong className="font-mono-tabular">9999</strong>) to upload any Olympiad PDF &amp; answer key.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredPapers.map((paper) => {
                const sub = SUBJECTS[paper.subject];
                const paperAtts = attemptsByPaper.get(paper.id) || [];
                const latestAttempt = paperAtts[0];
                const bestScore = paperAtts.reduce(
                  (max, a) => (a.score > max ? a.score : max),
                  -1
                );
                const maxMarks = getMaxMarks(paper.sections);
                const keyCount = Object.keys(paper.answerKey).length;
                const keyReady = keyCount >= paper.questionCount;

                return (
                  <article
                    key={paper.id}
                    className="rounded-3xl bg-white border-2 border-indigo-100 shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className={`h-2.5 bg-gradient-to-r ${sub.ribbonClass}`} />
                      <div className="p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-xs font-bold border ${sub.badgeClass}`}
                          >
                            {sub.emoji} {paper.subject} · Class {paper.classLevel}
                          </span>
                          <span className="text-xs font-bold text-slate-400">
                            {paper.level} · {paper.year}
                          </span>
                        </div>

                        <h3 className="text-lg font-bold text-slate-900 leading-snug">
                          {paper.title}
                        </h3>

                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600">
                          <span className="px-2.5 py-1 rounded-xl bg-slate-100">
                            {paper.questionCount}Q · {maxMarks} marks
                          </span>
                          <span className="px-2.5 py-1 rounded-xl bg-slate-100">
                            ⏱ {paper.durationMinutes} min
                          </span>
                          <span
                            className={`px-2.5 py-1 rounded-xl ${
                              keyReady
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {keyReady
                              ? '✓ Answer Key Ready'
                              : `Key: ${keyCount}/${paper.questionCount}`}
                          </span>
                        </div>

                        {paperAtts.length > 0 && (
                          <div className="rounded-2xl bg-indigo-50/70 border border-indigo-100 px-3.5 py-2 flex items-center justify-between text-xs font-bold">
                            <span className="text-indigo-800">
                              Attempts: <span className="font-mono-tabular">{paperAtts.length}</span>
                            </span>
                            <span className="text-emerald-700 flex items-center gap-1 font-mono-tabular">
                              <Trophy className="w-3.5 h-3.5 text-amber-500" />
                              Best: {bestScore}/{maxMarks} (
                              {Math.round((bestScore / maxMarks) * 100)}%)
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="px-5 pb-5 pt-1 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onStartPaper(paper)}
                        className="btn-3d flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs sm:text-sm font-bold hover:bg-indigo-700 cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        {paperAtts.length > 0 ? 'Beat My Score' : 'Start Quest'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onPrintOmr(paper)}
                        className="btn-3d inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-white border-2 border-slate-200 border-b-4 text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                      >
                        <Printer className="w-4 h-4" />
                        Print OMR
                      </button>

                      {latestAttempt && (
                        <button
                          type="button"
                          onClick={() => onOpenLastResult(paper, latestAttempt)}
                          className="btn-3d inline-flex items-center gap-1 px-3.5 py-2.5 rounded-2xl bg-amber-50 border-2 border-amber-200 border-b-4 text-amber-800 text-xs font-bold hover:bg-amber-100 cursor-pointer"
                        >
                          Last Score
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

