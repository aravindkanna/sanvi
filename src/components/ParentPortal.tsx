import React, { useState } from 'react';
import {
  ArrowLeft,
  Download,
  Edit3,
  ExternalLink,
  FileUp,
  KeyRound,
  Package,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { getDefaultSofSections, SUBJECT_LIST } from '../constants/sofSchemes';
import { hashPin } from '../lib/auth';
import { parseBulkAnswerKey, parseBulkExplanations } from '../lib/bulkKeyParser';
import { exportStudyPack, importStudyPack } from '../lib/db';
import { OMR_OPTIONS } from '../lib/omrLayout';
import type {
  AppSettings,
  OptionChoice,
  PaperRecord,
  StudyPackBundle,
  SubjectCode,
} from '../types/olympiad';
import { ConfirmModal } from './ConfirmModal';

interface ParentPortalProps {
  settings: AppSettings;
  papers: PaperRecord[];
  onBack: () => void;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onSavePaper: (paper: PaperRecord, pdfBytes?: ArrayBuffer) => Promise<void>;
  onDeletePaper: (paperId: string) => Promise<void>;
  onRefreshAll: () => Promise<void>;
}

const MAX_PDF_BYTES = 50 * 1024 * 1024; // 50 MB

function isPdfMagic(buf: ArrayBuffer): boolean {
  const head = new Uint8Array(buf.slice(0, 5));
  return (
    head[0] === 0x25 &&
    head[1] === 0x50 &&
    head[2] === 0x44 &&
    head[3] === 0x46 &&
    head[4] === 0x2d
  );
}

export const ParentPortal: React.FC<ParentPortalProps> = ({
  settings,
  papers,
  onBack,
  onSaveSettings,
  onSavePaper,
  onDeletePaper,
  onRefreshAll,
}) => {
  // Profile & PIN settings
  const [studentName, setStudentName] = useState(settings.studentName);
  const [newStudentPin, setNewStudentPin] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Paper editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState<SubjectCode>('IMO');
  const [classLevel, setClassLevel] = useState(5);
  const [year, setYear] = useState('2025 Set A');
  const [level, setLevel] = useState<'Level 1' | 'Level 2' | 'Practice'>('Level 1');
  const [questionCount, setQuestionCount] = useState<35 | 50>(50);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [sourceNote, setSourceNote] = useState('');
  const [answerKey, setAnswerKey] = useState<Record<number, OptionChoice>>({});
  const [explanations, setExplanations] = useState<Record<number, string>>({});
  const [bulkKeyText, setBulkKeyText] = useState('');
  const [bulkExpText, setBulkExpText] = useState('');
  const [pendingPdfBytes, setPendingPdfBytes] = useState<ArrayBuffer | undefined>();
  const [pendingPdfLabel, setPendingPdfLabel] = useState('');
  const [pdfUrlInput, setPdfUrlInput] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<PaperRecord | null>(null);
  const [savingPaper, setSavingPaper] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setSubject('IMO');
    setClassLevel(5);
    setYear('2025 Set A');
    setLevel('Level 1');
    setQuestionCount(50);
    setDurationMinutes(60);
    setSourceNote('');
    setAnswerKey({});
    setExplanations({});
    setBulkKeyText('');
    setBulkExpText('');
    setPendingPdfBytes(undefined);
    setPendingPdfLabel('');
    setPdfUrlInput('');
    setErrorMsg('');
  };

  const loadPaperForEdit = (p: PaperRecord) => {
    setEditingId(p.id);
    setTitle(p.title);
    setSubject(p.subject);
    setClassLevel(p.classLevel);
    setYear(p.year);
    setLevel(p.level);
    setQuestionCount(p.questionCount);
    setDurationMinutes(p.durationMinutes);
    setSourceNote(p.sourceNote || '');
    setAnswerKey({ ...p.answerKey });
    setExplanations({ ...p.explanations });
    setBulkKeyText('');
    setBulkExpText('');
    setPendingPdfBytes(undefined);
    setPendingPdfLabel(
      p.hasLocalPdf
        ? 'Existing uploaded PDF saved on this device'
        : p.staticPdfUrl
          ? 'Built-in starter PDF attached'
          : ''
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNotice('');
    let studentPinHash = settings.studentPinHash;
    let adminPinHash = settings.adminPinHash;
    let usingDefaultPins = settings.usingDefaultPins;

    if (newStudentPin.trim()) {
      if (!/^\d{4,6}$/.test(newStudentPin.trim())) {
        setErrorMsg('Student PIN must be 4 to 6 digits.');
        return;
      }
      studentPinHash = await hashPin(newStudentPin.trim());
      usingDefaultPins = false;
    }
    if (newAdminPin.trim()) {
      if (!/^\d{4,6}$/.test(newAdminPin.trim())) {
        setErrorMsg('Parent PIN must be 4 to 6 digits.');
        return;
      }
      adminPinHash = await hashPin(newAdminPin.trim());
      usingDefaultPins = false;
    }

    await onSaveSettings({
      ...settings,
      studentName: studentName.trim() || 'Champion',
      studentPinHash,
      adminPinHash,
      usingDefaultPins,
    });
    setNewStudentPin('');
    setNewAdminPin('');
    setNotice('Profile & PIN settings saved!');
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    if (file.size > MAX_PDF_BYTES) {
      setErrorMsg('PDF exceeds the 50 MB limit.');
      return;
    }
    const buf = await file.arrayBuffer();
    if (!isPdfMagic(buf)) {
      setErrorMsg('Selected file is not a valid PDF (missing %PDF- header).');
      return;
    }
    setPendingPdfBytes(buf);
    setPendingPdfLabel(`${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '));
    }
    e.target.value = '';
  };

  const handleImportPdfUrl = async () => {
    if (!pdfUrlInput.trim()) return;
    setFetchingUrl(true);
    setErrorMsg('');
    try {
      const res = await fetch(pdfUrlInput.trim());
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      if (buf.byteLength > MAX_PDF_BYTES) throw new Error('PDF is larger than 50 MB.');
      if (!isPdfMagic(buf)) throw new Error('URL did not return a valid PDF (%PDF- header).');
      setPendingPdfBytes(buf);
      setPendingPdfLabel(`Imported from URL (${(buf.byteLength / 1024).toFixed(0)} KB)`);
      setNotice('PDF downloaded & saved locally for offline exam viewing!');
    } catch (err) {
      setErrorMsg(
        `Could not fetch PDF directly (some sites block browser CORS). Download the PDF to your device first, then use "Upload PDF File" above. (${
          err instanceof Error ? err.message : 'Fetch error'
        })`
      );
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleApplyBulkKeys = () => {
    const parsed = parseBulkAnswerKey(bulkKeyText, questionCount);
    const count = Object.keys(parsed).length;
    if (count === 0) {
      setErrorMsg('Could not detect any A/B/C/D keys in that text.');
      return;
    }
    setAnswerKey((prev) => ({ ...prev, ...parsed }));
    setNotice(`Auto-filled ${count} answer keys!`);
  };

  const handleApplyBulkExplanations = () => {
    const parsed = parseBulkExplanations(bulkExpText, questionCount);
    const count = Object.keys(parsed).length;
    if (count === 0) {
      setErrorMsg('Format explanations as "1. Explanation..." on each line.');
      return;
    }
    setExplanations((prev) => ({ ...prev, ...parsed }));
    setNotice(`Imported ${count} question explanations!`);
  };

  const handleSubmitPaper = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNotice('');
    if (!title.trim()) {
      setErrorMsg('Please enter a paper title.');
      return;
    }
    setSavingPaper(true);
    try {
      const existing = editingId ? papers.find((p) => p.id === editingId) : undefined;
      const paper: PaperRecord = {
        id: existing?.id || `paper_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim(),
        subject,
        classLevel,
        year: year.trim() || '2026',
        level,
        questionCount,
        durationMinutes,
        sections: getDefaultSofSections(subject, questionCount),
        answerKey,
        explanations,
        staticPdfUrl: pendingPdfBytes ? undefined : existing?.staticPdfUrl,
        hasLocalPdf: Boolean(pendingPdfBytes || existing?.hasLocalPdf),
        sourceNote: sourceNote.trim() || undefined,
        isStarter: existing?.isStarter,
        createdAt: existing?.createdAt || new Date().toISOString(),
      };
      await onSavePaper(paper, pendingPdfBytes);
      setNotice(`Saved "${paper.title}" privately on this device!`);
      resetForm();
    } finally {
      setSavingPaper(false);
    }
  };

  const handleExportPack = async () => {
    setErrorMsg('');
    try {
      const pack = await exportStudyPack(true);
      const blob = new Blob([JSON.stringify(pack)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${settings.studentName.toLowerCase().replace(/\s+/g, '-')}-olympiad-study-pack.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(
        `Exported Study Pack (${pack.papers.length} papers, ${pack.attempts.length} attempts)! AirDrop or email this file to your child's iPad and import it here.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleImportPack = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as StudyPackBundle;
      const res = await importStudyPack(parsed);
      await onRefreshAll();
      setNotice(
        `Imported ${res.papersImported} papers and ${res.attemptsImported} attempts into this device!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid Study Pack file.');
    }
    e.target.value = '';
  };

  return (
    <div className="min-h-screen py-6 px-4 pb-16">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="btn-3d inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-white border-2 border-indigo-100 border-b-4 text-sm font-bold text-slate-700 hover:bg-indigo-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Library
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleExportPack()}
              className="btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-white border-2 border-indigo-200 border-b-4 text-xs font-bold text-indigo-700 hover:bg-indigo-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export Family Study Pack
            </button>
            <label className="btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-emerald-600 border-b-4 border-emerald-800 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer">
              <Package className="w-4 h-4" />
              Import Study Pack
              <input
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => void handleImportPack(e)}
              />
            </label>
          </div>
        </div>

        {notice && (
          <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-200 px-4 py-3 text-sm font-bold text-emerald-800">
            ✓ {notice}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-2xl bg-rose-50 border-2 border-rose-200 px-4 py-3 text-sm font-bold text-rose-700">
            ⚠ {errorMsg}
          </div>
        )}

        {/* Student Profile & PIN Settings */}
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="rounded-3xl bg-white border-2 border-indigo-100 p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-indigo-600" />
            <h2 className="text-lg font-bold text-slate-900">Student Name &amp; Private PINs</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs font-bold text-slate-600">
              Student Name
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm text-slate-900 focus:border-indigo-500 outline-none"
              />
            </label>
            <label className="space-y-1 text-xs font-bold text-slate-600">
              New Student PIN (optional)
              <input
                type="password"
                inputMode="numeric"
                placeholder="Keep current (default 2025)"
                value={newStudentPin}
                onChange={(e) => setNewStudentPin(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm text-slate-900 focus:border-indigo-500 outline-none"
              />
            </label>
            <label className="space-y-1 text-xs font-bold text-slate-600">
              New Parent PIN (optional)
              <input
                type="password"
                inputMode="numeric"
                placeholder="Keep current (default 9999)"
                value={newAdminPin}
                onChange={(e) => setNewAdminPin(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm text-slate-900 focus:border-indigo-500 outline-none"
              />
            </label>
          </div>
          <button
            type="submit"
            className="btn-3d inline-flex items-center gap-1.5 px-5 py-2 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs font-bold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Save Profile Settings
          </button>
        </form>

        {/* Add / Edit Paper Form */}
        <form
          onSubmit={(e) => void handleSubmitPaper(e)}
          className="rounded-3xl bg-white border-2 border-indigo-100 p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Plus className="w-5 h-5 text-indigo-600" />
              {editingId ? 'Edit Olympiad Paper' : 'Add Past Olympiad Paper (Private on Device)'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-bold text-slate-500 hover:text-indigo-600 cursor-pointer"
              >
                + Switch to Add New
              </button>
            )}
          </div>

          <p className="text-xs text-slate-500 bg-indigo-50/70 border border-indigo-100 rounded-2xl p-3">
            <strong>Privacy Guarantee:</strong> Any purchased MTG / SOF / ITO PDFs uploaded here are stored strictly inside this browser&apos;s private <code>IndexedDB</code> storage — never uploaded to public GitHub. Use <strong>Export Family Study Pack</strong> above to copy papers to your child&apos;s iPad.
          </p>

          {/* Paper Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="sm:col-span-2 space-y-1 text-xs font-bold text-slate-600">
              Paper Title *
              <input
                type="text"
                required
                placeholder="e.g., SOF IMO Class 5 — 2024 Set A"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm text-slate-900 focus:border-indigo-500 outline-none"
              />
            </label>

            <label className="space-y-1 text-xs font-bold text-slate-600">
              Subject
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value as SubjectCode)}
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm text-slate-900 bg-white"
              >
                {SUBJECT_LIST.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.emoji} {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs font-bold text-slate-600">
              Class (1–12)
              <select
                value={classLevel}
                onChange={(e) => {
                  const cls = Number(e.target.value);
                  setClassLevel(cls);
                  setQuestionCount(cls <= 4 ? 35 : 50);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm text-slate-900 bg-white"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((c) => (
                  <option key={c} value={c}>
                    Class {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs font-bold text-slate-600">
              Year / Set
              <input
                type="text"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm text-slate-900"
              />
            </label>

            <label className="space-y-1 text-xs font-bold text-slate-600">
              Level
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value as 'Level 1' | 'Level 2' | 'Practice')}
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm text-slate-900 bg-white"
              >
                <option value="Level 1">Level 1</option>
                <option value="Level 2">Level 2</option>
                <option value="Practice">Practice</option>
              </select>
            </label>

            <label className="space-y-1 text-xs font-bold text-slate-600">
              Question Format
              <select
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value) as 35 | 50)}
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm text-slate-900 bg-white"
              >
                <option value={50}>50 Questions (Classes 5–12, 60 marks)</option>
                <option value={35}>35 Questions (Classes 1–4, 40 marks)</option>
              </select>
            </label>

            <label className="space-y-1 text-xs font-bold text-slate-600">
              Duration (minutes)
              <input
                type="number"
                min={10}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 60)}
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm text-slate-900"
              />
            </label>

            <label className="space-y-1 text-xs font-bold text-slate-600">
              Source Note (optional)
              <input
                type="text"
                placeholder="e.g., MTG Workbook / School Archive"
                value={sourceNote}
                onChange={(e) => setSourceNote(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm text-slate-900"
              />
            </label>
          </div>

          {/* Dual PDF Ingestion */}
          <div className="rounded-2xl bg-slate-50 border-2 border-slate-200 p-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Question Paper PDF (up to 50 MB)
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="btn-3d inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs font-bold cursor-pointer">
                <FileUp className="w-4 h-4" />
                Upload Local PDF
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => void handlePdfUpload(e)}
                />
              </label>

              <div className="flex-1 flex items-center gap-2 min-w-[240px]">
                <input
                  type="url"
                  placeholder="Or paste direct PDF URL…"
                  value={pdfUrlInput}
                  onChange={(e) => setPdfUrlInput(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border-2 border-slate-200 bg-white text-xs text-slate-900"
                />
                <button
                  type="button"
                  disabled={fetchingUrl}
                  onClick={() => void handleImportPdfUrl()}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {fetchingUrl ? 'Fetching…' : 'Import URL'}
                </button>
              </div>
            </div>
            {pendingPdfLabel && (
              <div className="text-xs font-bold text-emerald-700">✓ {pendingPdfLabel}</div>
            )}
          </div>

          {/* Smart Bulk Answer Key & Explanation Importers */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">
                Smart Bulk Answer Key Paste
              </label>
              <textarea
                rows={3}
                placeholder="Paste e.g. 1.A 2.C 3.B 4.D ... OR A C B D A B ..."
                value={bulkKeyText}
                onChange={(e) => setBulkKeyText(e.target.value)}
                className="w-full p-3 rounded-xl border-2 border-slate-200 text-xs font-mono-tabular"
              />
              <button
                type="button"
                onClick={handleApplyBulkKeys}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-100 text-indigo-800 text-xs font-bold cursor-pointer hover:bg-indigo-200"
              >
                <Upload className="w-3.5 h-3.5" />
                Auto-Fill Answer Key Grid
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">
                Optional Bulk Explanations Paste
              </label>
              <textarea
                rows={3}
                placeholder={'1. Add 6 each time...\n2. Plants release oxygen...'}
                value={bulkExpText}
                onChange={(e) => setBulkExpText(e.target.value)}
                className="w-full p-3 rounded-xl border-2 border-slate-200 text-xs"
              />
              <button
                type="button"
                onClick={handleApplyBulkExplanations}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer hover:bg-emerald-200"
              >
                <Upload className="w-3.5 h-3.5" />
                Import Explanations
              </button>
            </div>
          </div>

          {/* Interactive 50Q Answer Key Grid */}
          <div>
            <div className="text-xs font-bold text-slate-700 mb-2">
              Answer Key Grid ({Object.keys(answerKey).length}/{questionCount} filled)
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
            className="btn-3d inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-sm font-bold hover:bg-indigo-700 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {savingPaper ? 'Saving…' : editingId ? 'Update Paper' : 'Save Paper to Library'}
          </button>
        </form>

        {/* Manage Existing Papers */}
        <div className="rounded-3xl bg-white border-2 border-indigo-100 p-5 sm:p-6 space-y-3">
          <h2 className="text-lg font-bold text-slate-900">
            Manage Library Papers ({papers.length})
          </h2>
          <div className="space-y-2">
            {papers.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900">{p.title}</div>
                  <div className="text-xs text-slate-500">
                    Class {p.classLevel} {p.subject} · {p.questionCount}Q · Keys:{' '}
                    {Object.keys(p.answerKey).length}/{p.questionCount}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadPaperForEdit(p)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(p)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Official Free Sample Papers & PYQ Resource Links */}
        <div className="rounded-3xl bg-white border-2 border-indigo-100 p-5 sm:p-6 space-y-3">
          <h2 className="text-base font-bold text-slate-900">
            Where to Get Official Previous Year &amp; Sample Olympiad Papers
          </h2>
          <p className="text-xs text-slate-500">
            Download official sample PDFs or purchased previous-year packs from these official portals, then upload them privately above:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <a
              href="https://sofworld.org/imo/class-5/sample-model-test-papers/imo-sample-papers-class-5"
              target="_blank"
              rel="noreferrer"
              className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-3.5 hover:border-indigo-300 flex flex-col gap-1"
            >
              <span className="font-bold text-indigo-900 flex items-center justify-between">
                SOF Official Sample Papers <ExternalLink className="w-3.5 h-3.5" />
              </span>
              <span className="text-slate-600">Free Class 1–12 IMO, NSO, IEO, IGKO, ICSO sample PDFs on sofworld.org</span>
            </a>

            <a
              href="https://www.sofolympiadtrainer.com/"
              target="_blank"
              rel="noreferrer"
              className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-3.5 hover:border-emerald-300 flex flex-col gap-1"
            >
              <span className="font-bold text-emerald-900 flex items-center justify-between">
                SOF Olympiad Trainer (MTG) <ExternalLink className="w-3.5 h-3.5" />
              </span>
              <span className="text-slate-600">Official MTG previous years&apos; IMO &amp; NSO papers (Set A &amp; B)</span>
            </a>

            <a
              href="https://www.indiantalent.org/international-science-olympiad"
              target="_blank"
              rel="noreferrer"
              className="rounded-2xl border border-amber-100 bg-amber-50/50 p-3.5 hover:border-amber-300 flex flex-col gap-1"
            >
              <span className="font-bold text-amber-900 flex items-center justify-between">
                Indian Talent Olympiad (ISO) <ExternalLink className="w-3.5 h-3.5" />
              </span>
              <span className="text-slate-600">Free ISO Class 1–10 sample papers &amp; official PYQ workbooks</span>
            </a>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Olympiad Paper?"
        message={`This will remove "${deleteTarget?.title}" along with its uploaded PDF and attempt history on this device.`}
        confirmLabel="Yes, Delete Paper"
        danger
        onConfirm={() => {
          if (deleteTarget) void onDeletePaper(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

