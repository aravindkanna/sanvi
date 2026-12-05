import React from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import {
  BUBBLE_RADIUS_SVG,
  FIDUCIAL_SIZE_U,
  FIDUCIAL_SIZE_V,
  getBubbleCoord,
  getColumnBoundsU,
  getRowLabelCoord,
  OMR_COLS,
  OMR_FRAME_HEIGHT,
  OMR_FRAME_WIDTH,
  OMR_OPTIONS,
} from '../lib/omrLayout';
import type { PaperRecord } from '../types/olympiad';

interface PrintableOmrProps {
  paper: PaperRecord;
  studentName: string;
  onBack: () => void;
}

export const PrintableOmr: React.FC<PrintableOmrProps> = ({
  paper,
  studentName,
  onBack,
}) => {
  const padX = 28;
  const padY = 26;
  const vbW = OMR_FRAME_WIDTH + padX * 2;
  const vbH = OMR_FRAME_HEIGHT + padY * 2;

  const fidW = FIDUCIAL_SIZE_U * OMR_FRAME_WIDTH;
  const fidH = FIDUCIAL_SIZE_V * OMR_FRAME_HEIGHT;

  const achieversSec = paper.sections.find((s) => s.isAchievers);
  const achieversStart = achieversSec?.startQ ?? (paper.questionCount === 50 ? 46 : 31);
  const achieversEnd = achieversSec?.endQ ?? paper.questionCount;

  const colsUsed = Math.ceil(paper.questionCount / 10);

  return (
    <div className="min-h-screen py-6 px-4">
      {/* Screen-only Action Bar */}
      <div className="max-w-3xl mx-auto mb-5 flex flex-wrap items-center justify-between gap-3 no-print">
        <button
          type="button"
          onClick={onBack}
          className="btn-3d inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white border-2 border-indigo-100 border-b-4 text-sm font-bold text-slate-700 hover:bg-indigo-50 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-slate-500 hidden sm:inline">
            Prints cleanly on 1 single A4 / Letter page (Black &amp; White)
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-3d inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-sm font-bold hover:bg-indigo-700 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print OMR Sheet
          </button>
        </div>
      </div>

      {/* Crisp Black & White Printable Sheet */}
      <div className="print-only-sheet max-w-[780px] mx-auto bg-white border-2 border-slate-200 rounded-3xl p-6 sm:p-8 shadow-lg text-black">
        {/* Header Metadata ABOVE the fiducial box */}
        <div className="border-b-2 border-black pb-3 mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest">
              OLYMPIAD PREP STUDIO · OFFICIAL OMR RESPONSE SHEET
            </div>
            <h1 className="text-lg font-extrabold mt-0.5 text-black" style={{ fontFamily: 'Nunito, sans-serif' }}>
              {paper.title}
            </h1>
            <div className="text-xs mt-1">
              Subject: <strong>{paper.subject}</strong> · Class <strong>{paper.classLevel}</strong> ·{' '}
              <strong>{paper.questionCount} Questions</strong> · Time: <strong>{paper.durationMinutes} min</strong>
            </div>
          </div>

          <div className="text-xs border border-black rounded-md px-3 py-2 space-y-1 min-w-[205px]">
            <div>
              Student: <strong>{studentName}</strong>
            </div>
            <div>Date: _____________________</div>
            <div>Attempt #: ______ &nbsp; Time: ______</div>
          </div>
        </div>

        {/* Shading Instructions */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] mb-3 px-2.5 py-1.5 border border-black rounded bg-neutral-100">
          <span>
            <strong>HOW TO MARK:</strong> Use a dark HB/2B pencil or black pen. Fill the circle completely. Do not fold the 4 black corner squares.
          </span>
          <span className="font-bold">
            ★ Q{achieversStart}–Q{achieversEnd}: Achievers ({achieversSec?.marksPerQ ?? 3} marks each)
          </span>
        </div>

        {/* Exact SVG Geometry shared 1:1 with omrLayout.ts & omrScanner.ts */}
        <svg
          viewBox={`0 0 ${vbW} ${vbH}`}
          className="w-full h-auto block"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Outer faint guide border connecting fiducial centers */}
          <rect
            x={padX}
            y={padY}
            width={OMR_FRAME_WIDTH}
            height={OMR_FRAME_HEIGHT}
            fill="none"
            stroke="#d4d4d4"
            strokeWidth="1"
            strokeDasharray="4 4"
          />

          {/* 4 Solid Black Corner Fiducial Squares centered at (0,0), (1,0), (1,1), (0,1) */}
          {[
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ].map(([u, v], idx) => (
            <rect
              key={idx}
              x={padX + u * OMR_FRAME_WIDTH - fidW / 2}
              y={padY + v * OMR_FRAME_HEIGHT - fidH / 2}
              width={fidW}
              height={fidH}
              fill="#000000"
            />
          ))}

          {/* Column headers A B C D */}
          {Array.from({ length: Math.min(OMR_COLS, colsUsed) }, (_, col) => {
            const firstQ = col * 10 + 1;
            const { startU, endU } = getColumnBoundsU(col);
            const x1 = padX + startU * OMR_FRAME_WIDTH;
            const x2 = padX + endU * OMR_FRAME_WIDTH;
            return (
              <g key={col}>
                {/* Subtle vertical column divider */}
                {col > 0 && (
                  <line
                    x1={x1 - 7}
                    y1={padY + 26}
                    x2={x1 - 7}
                    y2={padY + OMR_FRAME_HEIGHT - 20}
                    stroke="#cccccc"
                    strokeWidth="0.9"
                  />
                )}
                <line
                  x1={x1}
                  y1={padY + 34}
                  x2={x2}
                  y2={padY + 34}
                  stroke="#000000"
                  strokeWidth="1"
                />
                {OMR_OPTIONS.map((opt, oi) => {
                  const b = getBubbleCoord(firstQ, oi);
                  return (
                    <text
                      key={opt}
                      x={padX + b.u * OMR_FRAME_WIDTH}
                      y={padY + 27}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill="#000000"
                    >
                      {opt}
                    </text>
                  );
                })}
              </g>
            );
          })}

          {/* Question Rows & Bubbles */}
          {Array.from({ length: paper.questionCount }, (_, i) => {
            const q = i + 1;
            const label = getRowLabelCoord(q);
            const isAch = q >= achieversStart && q <= achieversEnd;
            const { startU, endU } = getColumnBoundsU(label.col);
            const cy = padY + label.v * OMR_FRAME_HEIGHT;

            return (
              <g key={q}>
                {/* Subtle band highlight for Achievers Section (kept light so CV paper white stays high) */}
                {isAch && (
                  <rect
                    x={padX + startU * OMR_FRAME_WIDTH - 2}
                    y={cy - 18}
                    width={(endU - startU) * OMR_FRAME_WIDTH + 6}
                    height={36}
                    rx="4"
                    fill="none"
                    stroke="#404040"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                )}

                <text
                  x={padX + label.u * OMR_FRAME_WIDTH}
                  y={cy + 4}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight={isAch ? '800' : '700'}
                  fill="#000000"
                >
                  {isAch ? `${q}*` : q}
                </text>

                {OMR_OPTIONS.map((opt, oi) => {
                  const b = getBubbleCoord(q, oi);
                  const cx = padX + b.u * OMR_FRAME_WIDTH;
                  return (
                    <g key={opt}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r={BUBBLE_RADIUS_SVG}
                        fill="#ffffff"
                        stroke="#111111"
                        strokeWidth="1.5"
                      />
                      <text
                        x={cx}
                        y={cy + 3.5}
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="600"
                        fill="#999999"
                      >
                        {opt}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>

        <div className="mt-2 flex items-center justify-between text-[10px] text-neutral-600">
          <span>* Marked rows belong to the Achievers Section (higher weightage, rank tie-breaker).</span>
          <span>Olympiad Prep Studio · aravindkanna.github.io/sanvi</span>
        </div>
      </div>
    </div>
  );
};

