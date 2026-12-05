import type { OptionChoice } from '../types/olympiad';

/**
 * Single Source of Truth OMR Geometry.
 *
 * Normalized coordinates (u, v) in [0, 1]^2 are measured strictly between the
 * CENTERS of the 4 solid black corner fiducial squares:
 *   TL = (0, 0), TR = (1, 0), BR = (1, 1), BL = (0, 1)
 *
 * Both PrintableOmr.tsx (SVG) and omrScanner.ts (CV homography) read directly
 * from this geometry so printed sheets and camera scans match to sub-millimeter precision.
 */
export const OMR_OPTIONS: OptionChoice[] = ['A', 'B', 'C', 'D'];

/** Fiducial-center bounding rectangle dimensions in SVG units (aspect = 1.25) */
export const OMR_FRAME_WIDTH = 750;
export const OMR_FRAME_HEIGHT = 600;
export const OMR_ASPECT = OMR_FRAME_WIDTH / OMR_FRAME_HEIGHT;

/** Solid black corner fiducial square size in normalized u / v units */
export const FIDUCIAL_SIZE_U = 0.036; // 27 units in 750
export const FIDUCIAL_SIZE_V = FIDUCIAL_SIZE_U * OMR_ASPECT; // 27 units in 600

/** 5 columns x 10 rows = 50 spacious bubbles */
export const OMR_COLS = 5;
export const OMR_ROWS_PER_COL = 10;

export interface BubbleCoord {
  question: number;
  option: OptionChoice;
  col: number;
  row: number;
  u: number;
  v: number;
  rU: number;
  rV: number;
}

export interface RowLabelCoord {
  question: number;
  col: number;
  row: number;
  u: number;
  v: number;
}

const LEFT_MARGIN_U = 0.058;
const RIGHT_MARGIN_U = 0.042;
const COL_GAP_U = 0.022;
const USABLE_W_U = 1 - LEFT_MARGIN_U - RIGHT_MARGIN_U;
const COL_STRIDE_U = (USABLE_W_U + COL_GAP_U) / OMR_COLS;
const COL_INNER_W_U = COL_STRIDE_U - COL_GAP_U;

const TOP_MARGIN_V = 0.095;
const BOTTOM_MARGIN_V = 0.065;
const ROW_STEP_V = (1 - TOP_MARGIN_V - BOTTOM_MARGIN_V) / (OMR_ROWS_PER_COL - 1);

/** Bubble radius in SVG units (11.2 units out of 750x600 => spacious ~6.5mm printed circles) */
export const BUBBLE_RADIUS_SVG = 11.2;
export const BUBBLE_RADIUS_U = BUBBLE_RADIUS_SVG / OMR_FRAME_WIDTH;
export const BUBBLE_RADIUS_V = BUBBLE_RADIUS_SVG / OMR_FRAME_HEIGHT;

/** Horizontal offsets inside each column for Q-number label and A/B/C/D bubbles */
const LABEL_OFFSET_FRAC = 0.11;
const OPTION_OFFSET_FRACS = [0.34, 0.54, 0.74, 0.94];

export function getColumnBoundsU(col: number): { startU: number; endU: number } {
  const startU = LEFT_MARGIN_U + col * COL_STRIDE_U;
  return { startU, endU: startU + COL_INNER_W_U };
}

export function getRowV(row: number): number {
  return TOP_MARGIN_V + row * ROW_STEP_V;
}

export function getRowLabelCoord(question: number): RowLabelCoord {
  const idx = question - 1;
  const col = Math.floor(idx / OMR_ROWS_PER_COL);
  const row = idx % OMR_ROWS_PER_COL;
  const { startU } = getColumnBoundsU(col);
  return {
    question,
    col,
    row,
    u: startU + COL_INNER_W_U * LABEL_OFFSET_FRAC,
    v: getRowV(row),
  };
}

export function getBubbleCoord(question: number, optionIndex: number): BubbleCoord {
  const idx = question - 1;
  const col = Math.floor(idx / OMR_ROWS_PER_COL);
  const row = idx % OMR_ROWS_PER_COL;
  const { startU } = getColumnBoundsU(col);
  return {
    question,
    option: OMR_OPTIONS[optionIndex],
    col,
    row,
    u: startU + COL_INNER_W_U * OPTION_OFFSET_FRACS[optionIndex],
    v: getRowV(row),
    rU: BUBBLE_RADIUS_U,
    rV: BUBBLE_RADIUS_V,
  };
}

export function getAllBubbles(questionCount: 35 | 50): BubbleCoord[] {
  const list: BubbleCoord[] = [];
  for (let q = 1; q <= questionCount; q++) {
    for (let o = 0; o < 4; o++) {
      list.push(getBubbleCoord(q, o));
    }
  }
  return list;
}

/** Sample points of clean white paper near a question row (for local shadow normalization) */
export function getRowPaperSamples(question: number): Array<{ u: number; v: number }> {
  const idx = question - 1;
  const col = Math.floor(idx / OMR_ROWS_PER_COL);
  const row = idx % OMR_ROWS_PER_COL;
  const { startU, endU } = getColumnBoundsU(col);
  const v = getRowV(row);
  const aboveV = Math.max(0.035, v - ROW_STEP_V * 0.48);
  const belowV = Math.min(0.965, v + ROW_STEP_V * 0.48);
  const midU = (startU + endU) * 0.55;
  return [
    { u: midU - 0.03, v: aboveV },
    { u: midU + 0.03, v: aboveV },
    { u: midU - 0.03, v: belowV },
    { u: midU + 0.03, v: belowV },
  ];
}

