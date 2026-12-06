import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileUp,
  KeyRound,
  QrCode,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { QrCodeModal } from './QrCodeModal';
import {
  estimateQuestionsPayloadBytes,
  extractAnswerKeyFromPhoto,
  extractQuestionsFromBookPhotos,
  MANUAL_EXTRACTOR_PROMPT,
  parseManualExtractedJson,
} from '../lib/geminiExtractor';
import {
  extractQuestionsFromDigitalPdf,
  renderPdfPagesToImages,
} from '../lib/pdfQuestionExtractor';
import type { OptionChoice, StructuredQuestion } from '../types/olympiad';

interface BookPhotoExtractorProps {
  geminiApiKey: string;
  questionCount: 35 | 50;
  questions: StructuredQuestion[];
  onSaveGeminiKey: (key: string) => Promise<void>;
  onQuestionsChange: (questions: StructuredQuestion[]) => void;
  onAnswerKeyExtracted: (
    answerKey: Record<number, OptionChoice>,
    explanations: Record<number, string>
  ) => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export const BookPhotoExtractor: React.FC<BookPhotoExtractorProps> = ({
  geminiApiKey,
  questionCount,
  questions,
  onSaveGeminiKey,
  onQuestionsChange,
  onAnswerKeyExtracted,
  onNotice,
  onError,
}) => {
  const [keyInput, setKeyInput] = useState(geminiApiKey);
  const [showKeyPanel, setShowKeyPanel] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [showManualJson, setShowManualJson] = useState(false);
  const [manualJson, setManualJson] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [showPhoneQr, setShowPhoneQr] = useState(false);

  const phoneScannerUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?role=parent&action=new`
      : '';

  // Sync async-loaded Gemini key from Firestore cleanly without losing edits
  useEffect(() => {
    if (geminiApiKey && !keyInput) {
      setKeyInput(geminiApiKey);
    }
  }, [geminiApiKey, keyInput]);

  const activeKey = (keyInput || geminiApiKey).trim();
  const hasSavedKey = Boolean(geminiApiKey.trim());

  const handleSaveKey = async () => {
    const trimmed = keyInput.trim();
    if (!trimmed) {
      onError('Paste your Google AI Studio Gemini key first.');
      return;
    }
    await onSaveGeminiKey(trimmed);
    setShowKeyPanel(false);
    setShowGuide(false);
    onNotice('Gemini API key saved privately (your child can never see it!).');
  };

  const mergeQuestions = (incoming: StructuredQuestion[]) => {
    const merged = new Map<number, StructuredQuestion>();
    for (const q of questions) merged.set(q.q, q);
    for (const q of incoming) merged.set(q.q, q);
    return Array.from(merged.values()).sort((a, b) => a.q - b.q);
  };

  /**
   * Unified uploader: handles BOTH digital/scanned PDFs AND book page photos!
   * - Digital text PDFs extract 100% locally in ~1 second with ZERO API key!
   * - Scanned PDFs & book photos use Gemini 2.5 Flash Vision + auto diagram cropping.
   */
  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    const pdfFiles = files.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    const imageFiles = files.filter((f) => !pdfFiles.includes(f));

    setExtracting(true);
    try {
      let extractedAll: StructuredQuestion[] = [];
      const scannedImages: File[] = [...imageFiles];

      // Step 1: Try instant zero-key local text extraction for any uploaded PDFs
      for (const pdfFile of pdfFiles) {
        setProgressText(`Reading PDF "${pdfFile.name}" locally (no API key needed)…`);
        const { questions: digitalQs, pageCount } = await extractQuestionsFromDigitalPdf(pdfFile);
        if (digitalQs.length >= 5) {
          extractedAll = [...extractedAll, ...digitalQs];
        } else {
          // Scanned image PDF -> render pages to JPEG for Gemini Vision
          if (!activeKey) {
            setShowKeyPanel(true);
            setShowGuide(true);
            throw new Error(
              `"${pdfFile.name}" (${pageCount} pages) is a scanned image PDF. Save your free 60-second Gemini API key below so AI can read it & crop diagrams!`
            );
          }
          setProgressText(`Rendering ${pageCount} scanned PDF pages to images…`);
          const rendered = await renderPdfPagesToImages(pdfFile, (done, total) =>
            setProgressText(`Preparing scanned PDF page ${done}/${total}…`)
          );
          scannedImages.push(...rendered);
        }
      }

      // Step 2: Run Gemini Vision on phone photos or scanned PDF pages
      if (scannedImages.length > 0) {
        if (!activeKey) {
          setShowKeyPanel(true);
          setShowGuide(true);
          throw new Error(
            'To scan workbook photos, paste & save your free Google Gemini key below (takes 60 seconds, no credit card).'
          );
        }
        setProgressText(`Scanning ${scannedImages.length} page photo(s) with Gemini Vision…`);
        const aiQs = await extractQuestionsFromBookPhotos(
          scannedImages,
          activeKey,
          (done, total, msg) => setProgressText(`${msg} (${done}/${total})`)
        );
        extractedAll = [...extractedAll, ...aiQs];
      }

      const combined = mergeQuestions(extractedAll);
      if (combined.length === 0) {
        throw new Error(
          'No multiple-choice questions were detected. Try a clearer photo or paste JSON below.'
        );
      }

      const bytes = estimateQuestionsPayloadBytes(combined);
      if (bytes > 850_000) {
        onNotice(
          `Extracted ${combined.length} questions! Tip: drop a couple of unused diagram images if saving takes long.`
        );
      } else {
        const diagramCount = combined.filter((q) => q.diagramDataUrl).length;
        onNotice(
          `Extracted ${extractedAll.length} questions (${combined.length} total${
            diagramCount ? `, ${diagramCount} auto-cropped diagrams` : ''
          })! Quick-check below, then go to Step 3.`
        );
      }
      onQuestionsChange(combined);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'File extraction failed.');
    } finally {
      setExtracting(false);
      setProgressText('');
    }
  };

  const handleAnswerKeyPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!activeKey) {
      setShowKeyPanel(true);
      setShowGuide(true);
      onError('Save your free Gemini API key first to scan an answer key photo.');
      return;
    }

    setExtracting(true);
    setProgressText('Reading answer key page from photo…');
    try {
      const res = await extractAnswerKeyFromPhoto(file, activeKey, questionCount);
      onAnswerKeyExtracted(res.answerKey, res.explanations);
      onNotice(
        `Read ${Object.keys(res.answerKey).length} answer keys and ${
          Object.keys(res.explanations).length
        } explanations from your photo!`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Answer key photo scan failed.');
    } finally {
      setExtracting(false);
      setProgressText('');
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(MANUAL_EXTRACTOR_PROMPT);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      setCopiedPrompt(false);
    }
  };

  const handleImportManualJson = () => {
    try {
      const parsed = parseManualExtractedJson(manualJson);
      if (parsed.length === 0) throw new Error('No questions found in pasted JSON.');
      onQuestionsChange(mergeQuestions(parsed));
      setManualJson('');
      setShowManualJson(false);
      onNotice(`Imported ${parsed.length} interactive questions from JSON!`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Invalid JSON format.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Primary Dropzone Card: Supports BOTH PDFs (Free Zero-Key) & Book Photos (Gemini Vision) */}
      <div className="rounded-3xl bg-gradient-to-br from-indigo-50 to-violet-50/70 border-2 border-dashed border-indigo-300 p-6 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center mx-auto shadow-sm">
          <FileUp className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-bold text-slate-900">
            Upload a PDF Paper or Snap Workbook Pages
          </h3>
          <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
            <strong>Digital PDFs</strong> extract instantly with <em>no API key</em>.{' '}
            <strong>Book photos / scanned PDFs</strong> use your free Gemini key to read text &amp;
            auto-crop diagrams!
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <label className="btn-3d inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-violet-600 border-b-4 border-violet-800 text-white text-xs sm:text-sm font-bold cursor-pointer hover:bg-violet-700">
            <Camera className="w-4 h-4" />
            Snap Page (Camera)
            <input
              type="file"
              accept="image/*"
              capture="environment"
              disabled={extracting}
              className="hidden"
              onChange={(e) => void handleFilesSelected(e)}
            />
          </label>

          <label className="btn-3d inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs sm:text-sm font-bold cursor-pointer hover:bg-indigo-700">
            <Sparkles className="w-4 h-4" />
            Choose Photos / PDF
            <input
              type="file"
              accept="image/*,application/pdf,.pdf"
              multiple
              disabled={extracting}
              className="hidden"
              onChange={(e) => void handleFilesSelected(e)}
            />
          </label>

          <label className="btn-3d inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-600 border-b-4 border-emerald-800 text-white text-xs font-bold cursor-pointer hover:bg-emerald-700">
            <Camera className="w-4 h-4" />
            Snap Answer Key
            <input
              type="file"
              accept="image/*"
              capture="environment"
              disabled={extracting}
              className="hidden"
              onChange={(e) => void handleAnswerKeyPhoto(e)}
            />
          </label>

          <button
            type="button"
            onClick={() => setShowPhoneQr(true)}
            className="btn-3d hidden sm:inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl bg-white border-2 border-indigo-200 border-b-4 text-indigo-800 text-xs font-bold hover:bg-indigo-50 cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            Use Phone Camera (QR)
          </button>
        </div>

        {extracting && (
          <div className="rounded-2xl bg-white border border-indigo-200 px-4 py-3 text-xs font-bold text-indigo-700 animate-pulse">
            ✨ {progressText}
          </div>
        )}
      </div>

      {/* Compact Gemini Key Status Bar + Optional Paste JSON */}
      <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold">
            {hasSavedKey ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Free Gemini Photo Key Saved
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                Scanning physical book photos? Connect your free Gemini key
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowKeyPanel((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 hover:underline cursor-pointer"
            >
              {hasSavedKey ? 'Update Key' : 'Set Up Key (60s)'}
              {showKeyPanel ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setShowManualJson((v) => !v)}
              className="text-xs font-bold text-slate-500 hover:text-indigo-700 cursor-pointer"
            >
              Paste JSON instead
            </button>
          </div>
        </div>

        {showKeyPanel && (
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex-1 min-w-[220px] relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  placeholder="Paste your free Google AI Studio key (AIza...)"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border-2 border-indigo-200 text-xs font-mono-tabular text-slate-900 focus:border-indigo-500 outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleSaveKey()}
                className="btn-3d px-4 py-2.5 rounded-xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs font-bold cursor-pointer"
              >
                Save Key
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer"
            >
              {showGuide ? 'Hide 3-step instructions' : 'How to get a free Gemini key in 60 seconds →'}
            </button>

            {showGuide && (
              <div className="rounded-xl bg-white border border-indigo-100 p-3.5 text-xs text-slate-700 space-y-1.5">
                <ol className="list-decimal pl-5 space-y-1 leading-relaxed">
                  <li>
                    Open{' '}
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-600 font-bold underline inline-flex items-center gap-0.5"
                    >
                      aistudio.google.com/apikey <ExternalLink className="w-3 h-3" />
                    </a>{' '}
                    with any Google account (no credit card needed).
                  </li>
                  <li>
                    Click <strong>Create API key</strong> and copy it (starts with{' '}
                    <code className="bg-slate-100 px-1 rounded">AIza...</code>).
                  </li>
                  <li>
                    Paste it above and click <strong>Save Key</strong>. Stored privately—your child
                    can never see it.
                  </li>
                </ol>
              </div>
            )}
          </div>
        )}

        {showManualJson && (
          <div className="space-y-2.5 pt-2 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">
                1. Copy prompt into free Gemini/ChatGPT with photos → 2. Paste JSON here:
              </span>
              <button
                type="button"
                onClick={() => void handleCopyPrompt()}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-indigo-100 text-indigo-800 text-xs font-bold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedPrompt ? 'Copied!' : 'Copy Prompt'}
              </button>
            </div>
            <textarea
              rows={3}
              placeholder='[{"q": 1, "prompt": "...", "options": ["...", "...", "...", "..."]}]'
              value={manualJson}
              onChange={(e) => setManualJson(e.target.value)}
              className="w-full p-2.5 rounded-xl bg-white border border-slate-300 text-xs font-mono-tabular"
            />
            <button
              type="button"
              onClick={handleImportManualJson}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
            >
              Import Questions JSON
            </button>
          </div>
        )}
      </div>

      {/* Extracted Questions Preview & Quick Edit */}
      {questions.length > 0 && (
        <div className="rounded-2xl bg-white border-2 border-emerald-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-bold text-emerald-700">
              ✓ {questions.length} Interactive Questions Ready
              {questions.some((q) => q.diagramDataUrl)
                ? ` (${questions.filter((q) => q.diagramDataUrl).length} with diagrams)`
                : ''}
            </span>
            <button
              type="button"
              onClick={() => onQuestionsChange([])}
              className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:underline cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All
            </button>
          </div>

          <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
            {questions.map((item, idx) => (
              <div
                key={item.q}
                className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-col sm:flex-row gap-3 items-start"
              >
                <div className="flex-1 space-y-1.5 w-full">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tabular text-xs font-bold text-indigo-700">
                      Q{item.q}
                    </span>
                    <button
                      type="button"
                      onClick={() => onQuestionsChange(questions.filter((_, i) => i !== idx))}
                      className="text-[11px] font-bold text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                  <input
                    type="text"
                    value={item.prompt}
                    onChange={(e) => {
                      const next = [...questions];
                      next[idx] = { ...item, prompt: e.target.value };
                      onQuestionsChange(next);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-800"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    {item.options.map((optText, oi) => (
                      <input
                        key={oi}
                        type="text"
                        value={optText}
                        onChange={(e) => {
                          const next = [...questions];
                          const nextOpts = [...item.options] as [string, string, string, string];
                          nextOpts[oi] = e.target.value;
                          next[idx] = { ...item, options: nextOpts };
                          onQuestionsChange(next);
                        }}
                        className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-700"
                      />
                    ))}
                  </div>
                </div>
                {item.diagramDataUrl && (
                  <div className="shrink-0 flex flex-col items-center gap-1">
                    <img
                      src={item.diagramDataUrl}
                      alt={`Q${item.q} diagram`}
                      className="w-24 h-20 object-contain rounded-lg border border-slate-200 bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...questions];
                        next[idx] = { ...item, diagramDataUrl: undefined };
                        onQuestionsChange(next);
                      }}
                      className="text-[10px] font-bold text-rose-500 hover:underline cursor-pointer"
                    >
                      Drop image
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      <QrCodeModal
        open={showPhoneQr}
        title="Scan Workbook on Your Phone"
        subtitle="Point your phone camera at this QR code to open the mobile book scanner directly—no typing needed!"
        url={phoneScannerUrl}
        helperTip="Snap pages on your phone, tap Save & Assign, and the test syncs straight back here and to your child's iPad."
        onClose={() => setShowPhoneQr(false)}
      />
    </div>
  );
};
