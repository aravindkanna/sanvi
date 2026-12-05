import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CornerDownLeft,
  Keyboard,
  Move,
  RotateCcw,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { OMR_OPTIONS } from '../lib/omrLayout';
import { scanOmrInBrowser } from '../lib/omrScanner';
import type {
  AnswerValue,
  EntryMethod,
  OmrQuestionStatus,
  OmrScanResult,
  OptionChoice,
  PaperRecord,
  Point2D,
} from '../types/olympiad';

interface OmrGradeModalProps {
  open: boolean;
  paper: PaperRecord;
  elapsedSeconds: number;
  initialAnswers?: Record<number, AnswerValue>;
  defaultTab?: 'scan' | 'manual';
  onClose: () => void;
  onSubmit: (answers: Record<number, AnswerValue>, method: EntryMethod) => void;
}

type Quad = [Point2D, Point2D, Point2D, Point2D];

export const OmrGradeModal: React.FC<OmrGradeModalProps> = ({
  open,
  paper,
  initialAnswers,
  defaultTab = 'scan',
  onClose,
  onSubmit,
}) => {
  const [tab, setTab] = useState<'scan' | 'manual'>(defaultTab);
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>({});
  const [statuses, setStatuses] = useState<Record<number, OmrQuestionStatus>>({});
  const [entryMethod, setEntryMethod] = useState<EntryMethod>('manual');

  // Scanner state
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [scanResult, setScanResult] = useState<OmrScanResult | null>(null);
  const [scanError, setScanError] = useState('');
  const [scanning, setScanning] = useState(false);
  const [adjustCorners, setAdjustCorners] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  // Webcam state
  const [webcamActive, setWebcamActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cornerCanvasRef = useRef<HTMLCanvasElement>(null);

  // Manual fast keyboard entry state
  const [activeQ, setActiveQ] = useState(1);

  useEffect(() => {
    if (!open) return;
    setTab(defaultTab);
    const seed: Record<number, AnswerValue> = {};
    for (let q = 1; q <= paper.questionCount; q++) {
      seed[q] = initialAnswers?.[q] || '';
    }
    setAnswers(seed);
    setStatuses({});
    setEntryMethod(
      initialAnswers && Object.values(initialAnswers).some(Boolean)
        ? 'digital_sheet'
        : 'manual'
    );
    setSourceImg(null);
    setScanResult(null);
    setScanError('');
    setAdjustCorners(false);
    setActiveQ(1);
    return () => {
      stopWebcam();
    };
  }, [open, paper.questionCount, defaultTab, initialAnswers]);

  const stopWebcam = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setWebcamActive(false);
  };

  const applyScan = (
    img: HTMLImageElement,
    method: EntryMethod,
    manualCorners?: Quad
  ) => {
    setScanning(true);
    setScanError('');
    try {
      const res = scanOmrInBrowser(img, paper.questionCount, manualCorners);
      setScanResult(res);
      setEntryMethod(method);
      const nextAns: Record<number, AnswerValue> = {};
      const nextStat: Record<number, OmrQuestionStatus> = {};
      for (const det of res.detections) {
        nextAns[det.question] = det.selected;
        nextStat[det.question] = det.status;
      }
      setAnswers(nextAns);
      setStatuses(nextStat);
      if (!res.autoDetected && !manualCorners) {
        setAdjustCorners(true);
        setScanError(
          'Could not lock all 4 corner squares automatically — drag the 4 glowing corners onto the black corner squares below!'
        );
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Scan failed. Try a brighter photo.');
    } finally {
      setScanning(false);
    }
  };

  const handleFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    method: EntryMethod
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopWebcam();
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      setSourceImg(img);
      setAdjustCorners(false);
      applyScan(img, method);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setScanError('Could not read that image file.');
    };
    img.src = url;
    e.target.value = '';
  };

  const startWebcam = async () => {
    setScanError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } },
      });
      streamRef.current = stream;
      setWebcamActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setScanError('Camera permission denied or unavailable. Use "Take Photo / Upload" instead.');
    }
  };

  const captureWebcam = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const snap = document.createElement('canvas');
    snap.width = video.videoWidth;
    snap.height = video.videoHeight;
    const ctx = snap.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const dataUrl = snap.toDataURL('image/jpeg', 0.92);
    stopWebcam();
    const img = new Image();
    img.onload = () => {
      setSourceImg(img);
      applyScan(img, 'omr_camera');
    };
    img.src = dataUrl;
  };

  // Draw manual 4-corner adjustment canvas
  useEffect(() => {
    if (!adjustCorners || !sourceImg || !scanResult || !cornerCanvasRef.current) return;
    const canvas = cornerCanvasRef.current;
    const maxW = 680;
    const scale = Math.min(1, maxW / sourceImg.naturalWidth);
    canvas.width = Math.round(sourceImg.naturalWidth * scale);
    canvas.height = Math.round(sourceImg.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(sourceImg, 0, 0, canvas.width, canvas.height);
    const pts = scanResult.corners.map((c) => ({ x: c.x * scale, y: c.y * scale }));

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.closePath();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#6366f1';
    ctx.stroke();

    const labels = ['TL', 'TR', 'BR', 'BL'];
    pts.forEach((p, idx) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
      ctx.fillStyle = dragIdx === idx ? '#f59e0b' : '#4f46e5';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labels[idx], p.x, p.y);
    });
  }, [adjustCorners, sourceImg, scanResult, dragIdx]);

  const getPointerOnImage = (e: React.PointerEvent<HTMLCanvasElement>): Point2D | null => {
    if (!sourceImg || !cornerCanvasRef.current) return null;
    const rect = cornerCanvasRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * sourceImg.naturalWidth;
    const y = ((e.clientY - rect.top) / rect.height) * sourceImg.naturalHeight;
    return { x, y };
  };

  const onCornerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!scanResult || !sourceImg) return;
    const pt = getPointerOnImage(e);
    if (!pt) return;
    const hitRadius = sourceImg.naturalWidth * 0.06;
    let nearest = -1;
    let bestD = Infinity;
    scanResult.corners.forEach((c, i) => {
      const d = Math.hypot(c.x - pt.x, c.y - pt.y);
      if (d < bestD && d <= hitRadius) {
        bestD = d;
        nearest = i;
      }
    });
    if (nearest >= 0) {
      setDragIdx(nearest);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const onCornerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragIdx === null || !scanResult) return;
    const pt = getPointerOnImage(e);
    if (!pt) return;
    const nextCorners = [...scanResult.corners] as Quad;
    nextCorners[dragIdx] = pt;
    setScanResult({ ...scanResult, corners: nextCorners });
  };

  const onCornerUp = () => {
    if (dragIdx !== null && sourceImg && scanResult) {
      setDragIdx(null);
      applyScan(sourceImg, entryMethod, scanResult.corners);
    }
  };

  // Fast keyboard entry handler on Manual tab
  useEffect(() => {
    if (!open || tab !== 'manual') return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const key = e.key.toUpperCase();
      if (key === 'A' || key === 'B' || key === 'C' || key === 'D') {
        e.preventDefault();
        setAnswers((prev) => ({ ...prev, [activeQ]: key as OptionChoice }));
        setStatuses((prev) => ({ ...prev, [activeQ]: 'confident' }));
        setActiveQ((q) => Math.min(paper.questionCount, q + 1));
      } else if (e.key === ' ') {
        e.preventDefault();
        setAnswers((prev) => ({ ...prev, [activeQ]: '' }));
        setActiveQ((q) => Math.min(paper.questionCount, q + 1));
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setActiveQ((q) => Math.max(1, q - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, tab, activeQ, paper.questionCount]);

  if (!open) return null;

  const flaggedCount = Object.values(statuses).filter(
    (s) => s === 'ambiguous' || s === 'multiple'
  ).length;
  const answeredCount = Object.values(answers).filter(Boolean).length;

  const toggleBubble = (q: number, opt: OptionChoice) => {
    setAnswers((prev) => ({ ...prev, [q]: prev[q] === opt ? '' : opt }));
    setStatuses((prev) => ({ ...prev, [q]: 'confident' }));
    setActiveQ(q);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto no-print"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-4xl max-h-[94vh] rounded-3xl bg-white border-2 border-indigo-100 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-indigo-600 to-violet-600 text-white flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Grade OMR Sheet</h2>
            <p className="text-xs text-indigo-100">
              {paper.title} · {answeredCount}/{paper.questionCount} bubbles filled
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopWebcam();
              onClose();
            }}
            className="p-2 rounded-2xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            aria-label="Close grading modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 pt-3 pb-2 bg-indigo-50/60 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('scan')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold cursor-pointer ${
                tab === 'scan'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              <Camera className="w-4 h-4" />
              Camera / Photo OMR Scanner
            </button>
            <button
              type="button"
              onClick={() => {
                stopWebcam();
                setTab('manual');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold cursor-pointer ${
                tab === 'manual'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              <Keyboard className="w-4 h-4" />
              Fast Bubble / Keyboard Entry
            </button>
          </div>

          {flaggedCount > 0 && (
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
              ⚠ {flaggedCount} question{flaggedCount > 1 ? 's' : ''} to double-check
            </span>
          )}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {tab === 'scan' && (
            <div className="space-y-4">
              {/* Capture Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="btn-3d flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-sm font-bold cursor-pointer hover:bg-indigo-700">
                  <Camera className="w-4 h-4" />
                  Take Phone Photo
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => handleFileChange(e, 'omr_camera')}
                  />
                </label>

                <label className="btn-3d flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-white border-2 border-indigo-200 border-b-4 text-indigo-700 text-sm font-bold cursor-pointer hover:bg-indigo-50">
                  <Upload className="w-4 h-4" />
                  Upload OMR Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFileChange(e, 'omr_upload')}
                  />
                </label>

                <button
                  type="button"
                  onClick={webcamActive ? stopWebcam : () => void startWebcam()}
                  className="btn-3d flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-emerald-50 border-2 border-emerald-200 border-b-4 text-emerald-800 text-sm font-bold cursor-pointer hover:bg-emerald-100"
                >
                  <Video className="w-4 h-4" />
                  {webcamActive ? 'Stop Webcam' : 'Live Laptop Webcam'}
                </button>
              </div>

              {webcamActive && (
                <div className="rounded-2xl overflow-hidden border-2 border-indigo-200 bg-slate-900 relative">
                  <video ref={videoRef} playsInline muted className="w-full max-h-[340px] object-contain mx-auto" />
                  {/* ZipGrade-style 4-corner framing overlay */}
                  <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-emerald-400/80 rounded-xl" />
                  <div className="p-3 bg-slate-900/90 flex items-center justify-between">
                    <span className="text-xs text-slate-200 font-semibold">
                      Align all 4 black corner squares inside the green box
                    </span>
                    <button
                      type="button"
                      onClick={captureWebcam}
                      className="btn-3d px-4 py-2 rounded-xl bg-emerald-500 border-b-4 border-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Capture &amp; Scan Now
                    </button>
                  </div>
                </div>
              )}

              {scanning && (
                <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-center text-sm font-bold text-indigo-700">
                  Scanning 4 corner markers &amp; reading bubbles…
                </div>
              )}

              {scanError && (
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800">
                  {scanError}
                </div>
              )}

              {scanResult && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3 text-xs font-bold">
                      <span className="text-emerald-700">● Green = Confident</span>
                      <span className="text-amber-600">● Amber = Light/Check</span>
                      <span className="text-rose-600">● Red = Multiple</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAdjustCorners((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      <Move className="w-3.5 h-3.5" />
                      {adjustCorners ? 'Show Straightened Scan' : 'Adjust 4 Corners Manually'}
                    </button>
                  </div>

                  {adjustCorners ? (
                    <div className="rounded-2xl border-2 border-indigo-200 bg-slate-50 p-3 text-center space-y-2">
                      <p className="text-xs font-bold text-indigo-700">
                        Drag TL, TR, BR, BL onto the centers of the 4 black corner squares — rescans automatically on release!
                      </p>
                      <canvas
                        ref={cornerCanvasRef}
                        onPointerDown={onCornerDown}
                        onPointerMove={onCornerMove}
                        onPointerUp={onCornerUp}
                        className="max-w-full h-auto mx-auto rounded-xl cursor-grab touch-none border border-slate-300"
                      />
                    </div>
                  ) : (
                    scanResult.warpedImageDataUrl && (
                      <img
                        src={scanResult.warpedImageDataUrl}
                        alt="Straightened OMR scan with detected bubbles"
                        className="w-full max-h-[300px] object-contain rounded-2xl border-2 border-slate-200 bg-slate-50"
                      />
                    )
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'manual' && (
            <div className="rounded-2xl bg-indigo-50/70 border border-indigo-100 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-900">
              <div className="flex items-center gap-2 font-semibold">
                <CornerDownLeft className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>
                  <strong>Rapid Keyboard Mode:</strong> Press <kbd className="px-1.5 py-0.5 bg-white rounded border">A</kbd>{' '}
                  <kbd className="px-1.5 py-0.5 bg-white rounded border">B</kbd>{' '}
                  <kbd className="px-1.5 py-0.5 bg-white rounded border">C</kbd>{' '}
                  <kbd className="px-1.5 py-0.5 bg-white rounded border">D</kbd> to auto-advance,{' '}
                  <kbd className="px-1.5 py-0.5 bg-white rounded border">Space</kbd> to skip,{' '}
                  <kbd className="px-1.5 py-0.5 bg-white rounded border">Backspace</kbd> to go back.
                </span>
              </div>
              <span className="font-mono-tabular font-bold text-indigo-700">
                Active: Q{activeQ}
              </span>
            </div>
          )}

          {/* Verification / Click-to-Fix Bubble Grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-slate-800">
                Verify / Tap Bubbles (Q1 – Q{paper.questionCount})
              </h3>
              <button
                type="button"
                onClick={() => {
                  const empty: Record<number, AnswerValue> = {};
                  for (let q = 1; q <= paper.questionCount; q++) empty[q] = '';
                  setAnswers(empty);
                  setStatuses({});
                  setActiveQ(1);
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear all
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
              {Array.from({ length: paper.questionCount }, (_, i) => {
                const q = i + 1;
                const val = answers[q] || '';
                const st = statuses[q];
                const isFlagged = st === 'ambiguous' || st === 'multiple';
                const isActive = tab === 'manual' && activeQ === q;

                return (
                  <div
                    key={q}
                    onClick={() => setActiveQ(q)}
                    className={`rounded-xl px-2 py-1.5 border flex items-center justify-between gap-1 cursor-pointer transition-colors ${
                      st === 'multiple'
                        ? 'bg-rose-50 border-rose-300'
                        : st === 'ambiguous'
                          ? 'bg-amber-50 border-amber-300'
                          : isActive
                            ? 'bg-indigo-50 border-indigo-400 ring-2 ring-indigo-200'
                            : 'bg-slate-50/70 border-slate-200'
                    }`}
                  >
                    <span
                      className={`text-xs font-mono-tabular font-bold w-6 ${
                        isFlagged ? 'text-amber-800' : 'text-slate-600'
                      }`}
                    >
                      {q}
                    </span>
                    <div className="flex items-center gap-1">
                      {OMR_OPTIONS.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleBubble(q, opt);
                          }}
                          className={`w-6 h-6 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                            val === opt
                              ? 'bg-indigo-600 text-white shadow-xs scale-105'
                              : 'bg-white text-slate-500 border border-slate-300 hover:border-indigo-400'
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
        </div>

        {/* Footer */}
        <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-bold text-slate-600">
            Answered: <span className="text-indigo-700 font-mono-tabular">{answeredCount}</span> · Skipped:{' '}
            <span className="text-slate-800 font-mono-tabular">{paper.questionCount - answeredCount}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopWebcam();
                onClose();
              }}
              className="px-4 py-2.5 rounded-2xl border-2 border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                stopWebcam();
                onSubmit(answers, entryMethod);
              }}
              className="btn-3d inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-emerald-500 border-b-4 border-emerald-700 text-white text-sm font-bold hover:bg-emerald-600 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Submit &amp; See Score!
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

