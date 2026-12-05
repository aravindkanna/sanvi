import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfCanvasViewerProps {
  pdfBytes: ArrayBuffer;
  title: string;
}

export const PdfCanvasViewer: React.FC<PdfCanvasViewerProps> = ({ pdfBytes, title }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasHolderRef = useRef<HTMLDivElement>(null);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [viewMode, setViewMode] = useState<'all' | 'single'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1.15);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Load PDF document from ArrayBuffer copy (pdfjs transfers/detaches buffers)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    const copy = pdfBytes.slice(0);
    const task = pdfjsLib.getDocument({ data: copy });
    task.promise
      .then((doc) => {
        if (cancelled) {
          void doc.destroy();
          return;
        }
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setCurrentPage(1);
        setLoading(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to open PDF document.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      void task.destroy();
    };
  }, [pdfBytes]);

  // Render pages onto crisp Retina HTML <canvas> elements (iPad Safari friendly!)
  useEffect(() => {
    if (!pdfDoc || !canvasHolderRef.current) return;
    let cancelled = false;
    const holder = canvasHolderRef.current;
    holder.innerHTML = '';

    const pagesToRender =
      viewMode === 'single'
        ? [currentPage]
        : Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    (async () => {
      for (const pageNum of pagesToRender) {
        if (cancelled) return;
        const page = await pdfDoc.getPage(pageNum);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const containerW = Math.max(300, (holder.clientWidth || 720) - 24);
        const fitScale = Math.min(1.5, containerW / baseViewport.width);
        const displayScale = fitScale * zoom;

        const viewport = page.getViewport({ scale: displayScale * dpr });
        const wrapper = document.createElement('div');
        wrapper.className = 'flex flex-col items-center gap-1.5 w-full';

        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;
        canvas.className = 'rounded-2xl shadow-md border border-slate-200 bg-white max-w-full h-auto';

        const badge = document.createElement('div');
        badge.className = 'text-xs font-bold text-slate-400';
        badge.textContent = `Page ${pageNum} of ${pdfDoc.numPages}`;

        wrapper.appendChild(canvas);
        wrapper.appendChild(badge);
        holder.appendChild(wrapper);

        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      }
    })().catch((err) => {
      if (!cancelled) {
        console.error('PDF render warning:', err);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, viewMode, currentPage, zoom]);

  const handleDownload = () => {
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // iOS Safari may disallow fullscreen on non-video elements
    }
  };

  return (
    <div
      ref={containerRef}
      className="rounded-3xl bg-white border-2 border-indigo-100 shadow-sm overflow-hidden flex flex-col"
    >
      {/* Viewer Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-indigo-50/70 border-b border-indigo-100">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              viewMode === 'all'
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            All Pages ({numPages || '…'})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('single')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              viewMode === 'single'
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            Single Page
          </button>
        </div>

        {viewMode === 'single' && numPages > 0 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-xl bg-white border border-slate-200 disabled:opacity-40 cursor-pointer"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-slate-700 font-mono-tabular px-1">
              {currentPage} / {numPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= numPages}
              onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
              className="p-1.5 rounded-xl bg-white border border-slate-200 disabled:opacity-40 cursor-pointer"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
            className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold font-mono-tabular text-slate-600 w-11 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
            className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer hidden sm:inline-flex"
            title="Toggle fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            title="Download PDF"
          >
            <Download className="w-3.5 h-3.5" />
            PDF
          </button>
        </div>
      </div>

      {/* Canvas Container */}
      <div className="p-3 sm:p-5 bg-slate-100/80 overflow-x-auto min-h-[420px]">
        {loading && (
          <div className="py-20 text-center text-sm font-bold text-indigo-600">
            Rendering crisp question paper pages…
          </div>
        )}
        {error && (
          <div className="py-12 text-center text-sm font-bold text-rose-600">{error}</div>
        )}
        <div ref={canvasHolderRef} className="flex flex-col items-center gap-5 w-full" />
      </div>
    </div>
  );
};
