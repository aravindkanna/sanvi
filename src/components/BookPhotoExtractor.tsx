import React, { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  ImagePlus,
  KeyRound,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  extractAnswerKeyFromPhoto,
  extractQuestionsFromBookPhotos,
  MANUAL_EXTRACTOR_PROMPT,
  parseManualExtractedJson,
} from '../lib/geminiExtractor';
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
  const [showGuide, setShowGuide] = useState(!geminiApiKey);
  const [extracting, setExtracting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [showManualJson, setShowManualJson] = useState(false);
  const [manualJson, setManualJson] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const handleSaveKey = async () => {
    await onSaveGeminiKey(keyInput.trim());
    onNotice('Gemini API key saved privately (never visible to students!).');
  };

  const handleBookPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    if (!keyInput.trim()) {
      onError('Paste & save your free Gemini API key above first (takes 60 seconds).');
      setShowGuide(true);
      return;
    }

    setExtracting(true);
    setProgressText(`Starting scan of ${files.length} book page(s)…`);
    try {
      const extracted = await extractQuestionsFromBookPhotos(
        files,
        keyInput.trim(),
        (done, total, msg) => setProgressText(`${msg} (${done}/${total})`)
      );
      // Merge with any already extracted questions by question number
      const merged = new Map<number, StructuredQuestion>();
      for (const q of questions) merged.set(q.q, q);
      for (const q of extracted) merged.set(q.q, q);
      const list = Array.from(merged.values()).sort((a, b) => a.q - b.q);
      onQuestionsChange(list);
      const diagramCount = list.filter((q) => q.diagramDataUrl).length;
      onNotice(
        `Extracted ${extracted.length} questions (${list.length} total, ${diagramCount} auto-cropped diagrams)! Review below and save.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Book photo extraction failed.');
    } finally {
      setExtracting(false);
      setProgressText('');
    }
  };

  const handleAnswerKeyPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!keyInput.trim()) {
      onError('Save your free Gemini API key first to scan the answer key page.');
      return;
    }

    setExtracting(true);
    setProgressText('Reading answer key page from book photo…');
    try {
      const res = await extractAnswerKeyFromPhoto(file, keyInput.trim(), questionCount);
      onAnswerKeyExtracted(res.answerKey, res.explanations);
      onNotice(
        `Extracted ${Object.keys(res.answerKey).length} answer keys and ${
          Object.keys(res.explanations).length
        } explanations from photo!`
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
      onQuestionsChange(parsed);
      setManualJson('');
      setShowManualJson(false);
      onNotice(`Imported ${parsed.length} interactive questions from JSON!`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Invalid JSON format.');
    }
  };

  return (
    <div className="rounded-3xl bg-gradient-to-br from-indigo-50/90 to-violet-50/70 border-2 border-indigo-200 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-indigo-600" />
          <h3 className="text-base font-bold text-slate-900">
            Scan Physical Workbook Pages → Interactive Questions + Cropped Diagrams
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 hover:underline cursor-pointer"
        >
          How to get a free Gemini Key (60 sec)
          {showGuide ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {/* Friendly 3-Step Parent Guide */}
      {showGuide && (
        <div className="rounded-2xl bg-white border border-indigo-200 p-4 text-xs text-slate-700 space-y-2">
          <div className="font-bold text-indigo-900">
            Free Parent Setup Guide (No credit card required · Takes 60 seconds):
          </div>
          <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
            <li>
              Sign in with any Google account at{' '}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-indigo-600 font-bold underline inline-flex items-center gap-0.5"
              >
                aistudio.google.com/apikey <ExternalLink className="w-3 h-3" />
              </a>
              .
            </li>
            <li>
              Click <strong>&ldquo;Create API key&rdquo;</strong> and copy the key (starts with{' '}
              <code className="bg-slate-100 px-1 rounded">AIza...</code>).
            </li>
            <li>
              Paste it below and click <strong>Save Key</strong>. Your key is stored strictly in your
              private parent vault—your child can never see it!
            </li>
          </ol>
        </div>
      )}

      {/* Gemini API Key Input */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex-1 min-w-[240px] relative">
          <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="password"
            placeholder="Paste your free Google AI Studio Gemini API Key (AIza...)"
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

      {/* Action Buttons: Snap Book Pages + Snap Answer Key */}
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="btn-3d inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-violet-600 border-b-4 border-violet-800 text-white text-xs font-bold cursor-pointer hover:bg-violet-700">
          <ImagePlus className="w-4 h-4" />
          Upload / Snap Book Pages (Multi-Photo)
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={extracting}
            className="hidden"
            onChange={(e) => void handleBookPhotos(e)}
          />
        </label>

        <label className="btn-3d inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-600 border-b-4 border-emerald-800 text-white text-xs font-bold cursor-pointer hover:bg-emerald-700">
          <Camera className="w-4 h-4" />
          Snap Answer Key Page
          <input
            type="file"
            accept="image/*"
            disabled={extracting}
            className="hidden"
            onChange={(e) => void handleAnswerKeyPhoto(e)}
          />
        </label>

        <button
          type="button"
          onClick={() => setShowManualJson((v) => !v)}
          className="px-3.5 py-2.5 rounded-2xl bg-white border-2 border-indigo-200 text-xs font-bold text-slate-700 hover:bg-indigo-50 cursor-pointer"
        >
          No API Key? Paste JSON from Gemini Chat
        </button>
      </div>

      {extracting && (
        <div className="rounded-2xl bg-white border border-indigo-200 px-4 py-3 text-xs font-bold text-indigo-700 animate-pulse">
          ✨ {progressText}
        </div>
      )}

      {/* Manual Free ChatGPT / Gemini Web Fallback */}
      {showManualJson && (
        <div className="rounded-2xl bg-white border border-indigo-200 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700">
              1. Copy this prompt into Gemini/ChatGPT with your book photos → 2. Paste the JSON below:
            </span>
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-indigo-100 text-indigo-800 text-xs font-bold cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {copiedPrompt ? 'Prompt Copied!' : 'Copy Extractor Prompt'}
            </button>
          </div>
          <textarea
            rows={4}
            placeholder='[{"q": 1, "prompt": "...", "options": ["...", "...", "...", "..."]}]'
            value={manualJson}
            onChange={(e) => setManualJson(e.target.value)}
            className="w-full p-2.5 rounded-xl border border-slate-300 text-xs font-mono-tabular"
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

      {/* Extracted Questions Preview & Quick Edit */}
      {questions.length > 0 && (
        <div className="rounded-2xl bg-white border border-indigo-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-700">
              ✓ {questions.length} Interactive Questions Ready (
              {questions.filter((q) => q.diagramDataUrl).length} with cropped diagrams)
            </span>
            <button
              type="button"
              onClick={() => onQuestionsChange([])}
              className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:underline cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Extracted Questions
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
                      onClick={() =>
                        onQuestionsChange(questions.filter((_, i) => i !== idx))
                      }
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
                          const nextOpts = [...item.options] as [
                            string,
                            string,
                            string,
                            string,
                          ];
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
    </div>
  );
};

