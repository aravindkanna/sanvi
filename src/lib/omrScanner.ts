import type {
  AnswerValue,
  OmrQuestionDetection,
  OmrQuestionStatus,
  OmrScanResult,
  OptionChoice,
  Point2D,
} from '../types/olympiad';
import {
  getBubbleCoord,
  getRowPaperSamples,
  OMR_ASPECT,
  OMR_OPTIONS,
} from './omrLayout';

type Quad = [Point2D, Point2D, Point2D, Point2D]; // TL, TR, BR, BL

interface BlobCandidate {
  cx: number;
  cy: number;
  area: number;
  width: number;
  height: number;
  solidity: number;
}

/** Convert RGBA buffer to Uint8Array grayscale [0..255] */
function toGrayscale(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const gray = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
  }
  return gray;
}

/** Fast O(W*H) summed-area table (Integral Image) for local adaptive thresholding */
function buildIntegralImage(gray: Uint8Array, width: number, height: number): Float64Array {
  const stride = width + 1;
  const sat = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const srcOffset = y * width;
    const dstOffset = (y + 1) * stride;
    const prevOffset = y * stride;
    for (let x = 0; x < width; x++) {
      rowSum += gray[srcOffset + x];
      sat[dstOffset + x + 1] = sat[prevOffset + x + 1] + rowSum;
    }
  }
  return sat;
}

function localMean(
  sat: Float64Array,
  width: number,
  height: number,
  x: number,
  y: number,
  radius: number
): number {
  const stride = width + 1;
  const x0 = Math.max(0, x - radius);
  const y0 = Math.max(0, y - radius);
  const x1 = Math.min(width - 1, x + radius);
  const y1 = Math.min(height - 1, y + radius);
  const area = (x1 - x0 + 1) * (y1 - y0 + 1);
  const sum =
    sat[(y1 + 1) * stride + (x1 + 1)] -
    sat[y0 * stride + (x1 + 1)] -
    sat[(y1 + 1) * stride + x0] +
    sat[y0 * stride + x0];
  return sum / area;
}

/** Local adaptive threshold binary map (1 = dark ink/marker, 0 = paper) */
function adaptiveBinaryMask(
  gray: Uint8Array,
  sat: Float64Array,
  width: number,
  height: number
): Uint8Array {
  const mask = new Uint8Array(width * height);
  const radius = Math.max(12, Math.round(Math.min(width, height) * 0.045));
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const m = localMean(sat, width, height, x, y, radius);
      if (gray[row + x] < m * 0.72 && gray[row + x] < 165) {
        mask[row + x] = 1;
      }
    }
  }
  return mask;
}

/** Connected-component search in a rectangular ROI for solid square fiducials */
function findFiducialsInRoi(
  mask: Uint8Array,
  width: number,
  height: number,
  xStart: number,
  yStart: number,
  xEnd: number,
  yEnd: number
): BlobCandidate[] {
  const visited = new Uint8Array(width * height);
  const minDim = Math.min(width, height);
  const minArea = Math.max(36, (minDim * 0.012) ** 2);
  const maxArea = (minDim * 0.095) ** 2;
  const candidates: BlobCandidate[] = [];
  const queue = new Int32Array(Math.min(width * height, 200000));

  for (let y = yStart; y < yEnd; y++) {
    for (let x = xStart; x < xEnd; x++) {
      const startIdx = y * width + x;
      if (!mask[startIdx] || visited[startIdx]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = startIdx;
      visited[startIdx] = 1;

      let area = 0;
      let sumX = 0;
      let sumY = 0;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;

      while (head < tail) {
        const idx = queue[head++];
        const py = Math.floor(idx / width);
        const px = idx - py * width;
        area++;
        sumX += px;
        sumY += py;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;

        if (px > xStart && mask[idx - 1] && !visited[idx - 1] && tail < queue.length) {
          visited[idx - 1] = 1;
          queue[tail++] = idx - 1;
        }
        if (px + 1 < xEnd && mask[idx + 1] && !visited[idx + 1] && tail < queue.length) {
          visited[idx + 1] = 1;
          queue[tail++] = idx + 1;
        }
        if (py > yStart && mask[idx - width] && !visited[idx - width] && tail < queue.length) {
          visited[idx - width] = 1;
          queue[tail++] = idx - width;
        }
        if (py + 1 < yEnd && mask[idx + width] && !visited[idx + width] && tail < queue.length) {
          visited[idx + width] = 1;
          queue[tail++] = idx + width;
        }
      }

      if (area < minArea || area > maxArea) continue;
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const aspect = bw / bh;
      const solidity = area / (bw * bh);

      if (aspect >= 0.62 && aspect <= 1.62 && solidity >= 0.68) {
        candidates.push({
          cx: sumX / area,
          cy: sumY / area,
          area,
          width: bw,
          height: bh,
          solidity,
        });
      }
    }
  }

  // Sort by highest solidity & reasonable squareness
  return candidates
    .sort((a, b) => b.solidity * b.area - a.solidity * a.area)
    .slice(0, 8);
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Auto-detect the 4 corner fiducials across quadrants with geometric validation */
export function detectFiducialCorners(
  gray: Uint8Array,
  sat: Float64Array,
  width: number,
  height: number
): { corners: Quad; autoDetected: boolean } {
  const mask = adaptiveBinaryMask(gray, sat, width, height);
  const midX = Math.floor(width * 0.5);
  const midY = Math.floor(height * 0.5);

  const qTL = findFiducialsInRoi(mask, width, height, 0, 0, midX, midY);
  const qTR = findFiducialsInRoi(mask, width, height, midX, 0, width, midY);
  const qBR = findFiducialsInRoi(mask, width, height, midX, midY, width, height);
  const qBL = findFiducialsInRoi(mask, width, height, 0, midY, midX, height);

  let bestScore = Infinity;
  let bestQuad: Quad | null = null;

  for (const tl of qTL) {
    for (const tr of qTR) {
      for (const br of qBR) {
        for (const bl of qBL) {
          const areas = [tl.area, tr.area, br.area, bl.area];
          const maxA = Math.max(...areas);
          const minA = Math.min(...areas);
          if (maxA / minA > 2.4) continue;

          const topW = dist({ x: tl.cx, y: tl.cy }, { x: tr.cx, y: tr.cy });
          const botW = dist({ x: bl.cx, y: bl.cy }, { x: br.cx, y: br.cy });
          const leftH = dist({ x: tl.cx, y: tl.cy }, { x: bl.cx, y: bl.cy });
          const rightH = dist({ x: tr.cx, y: tr.cy }, { x: br.cx, y: br.cy });

          if (topW < width * 0.25 || leftH < height * 0.2) continue;

          const avgW = (topW + botW) / 2;
          const avgH = (leftH + rightH) / 2;
          const aspect = avgW / avgH;
          if (aspect < OMR_ASPECT * 0.65 || aspect > OMR_ASPECT * 1.45) continue;

          const widthSym = Math.abs(topW - botW) / avgW;
          const heightSym = Math.abs(leftH - rightH) / avgH;
          if (widthSym > 0.28 || heightSym > 0.28) continue;

          const aspectErr = Math.abs(aspect - OMR_ASPECT) / OMR_ASPECT;
          const areaSpread = (maxA - minA) / maxA;
          const avgSolidity = (tl.solidity + tr.solidity + br.solidity + bl.solidity) / 4;

          // Favor solid squares matching expected OMR frame aspect & area consistency
          const cost =
            aspectErr * 2.2 +
            areaSpread * 1.2 +
            (widthSym + heightSym) * 0.8 +
            (1 - avgSolidity) * 2.0;

          if (cost < bestScore) {
            bestScore = cost;
            bestQuad = [
              { x: tl.cx, y: tl.cy },
              { x: tr.cx, y: tr.cy },
              { x: br.cx, y: br.cy },
              { x: bl.cx, y: bl.cy },
            ];
          }
        }
      }
    }
  }

  if (bestQuad) {
    return { corners: bestQuad, autoDetected: true };
  }

  // Fallback default corners (user can drag corners in manual adjustment UI)
  return {
    autoDetected: false,
    corners: [
      { x: width * 0.08, y: height * 0.14 },
      { x: width * 0.92, y: height * 0.14 },
      { x: width * 0.92, y: height * 0.9 },
      { x: width * 0.08, y: height * 0.9 },
    ],
  };
}

/** Solve 8x8 linear system Ax = b via Gaussian elimination with partial pivoting */
function solveLinear8(A: number[][], b: number[]): number[] {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = r;
      }
    }
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col] || 1e-12;
    for (let j = col; j <= n; j++) M[col][j] /= pivot;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j++) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

/** Compute 3x3 homography mapping normalized (u, v) in [0,1]^2 to image (x, y) */
export function computeHomographyFromUnitSquare(corners: Quad): number[] {
  const src: Quad = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];

  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const u = src[i].x;
    const v = src[i].y;
    const x = corners[i].x;
    const y = corners[i].y;

    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }

  const h = solveLinear8(A, b);
  return [...h, 1];
}

export function projectPoint(H: number[], u: number, v: number): Point2D {
  const denom = H[6] * u + H[7] * v + H[8];
  return {
    x: (H[0] * u + H[1] * v + H[2]) / denom,
    y: (H[3] * u + H[4] * v + H[5]) / denom,
  };
}

function sampleGrayBilinear(
  gray: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number
): number {
  const cx = Math.max(0, Math.min(width - 1.001, x));
  const cy = Math.max(0, Math.min(height - 1.001, y));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const fx = cx - x0;
  const fy = cy - y0;
  const idx = y0 * width + x0;
  const v00 = gray[idx];
  const v10 = gray[idx + 1];
  const v01 = gray[idx + width];
  const v11 = gray[idx + width + 1];
  return (
    v00 * (1 - fx) * (1 - fy) +
    v10 * fx * (1 - fy) +
    v01 * (1 - fx) * fy +
    v11 * fx * fy
  );
}

/**
 * Sample strictly inside r <= 0.54 R of each bubble using polar rings to ignore
 * the printed outer circle outline, normalized by local paper brightness.
 */
function measureBubbleDarkness(
  gray: Uint8Array,
  width: number,
  height: number,
  H: number[],
  u: number,
  v: number,
  rU: number,
  rV: number,
  paperWhite: number
): number {
  const rings = [0.0, 0.24, 0.44, 0.54];
  const angles = 8;
  let darkSum = 0;
  let count = 0;

  for (const frac of rings) {
    if (frac === 0) {
      const pt = projectPoint(H, u, v);
      const val = sampleGrayBilinear(gray, width, height, pt.x, pt.y);
      darkSum += Math.max(0, (paperWhite - val) / Math.max(40, paperWhite));
      count++;
    } else {
      for (let a = 0; a < angles; a++) {
        const theta = (a * Math.PI * 2) / angles;
        const pt = projectPoint(
          H,
          u + Math.cos(theta) * rU * frac,
          v + Math.sin(theta) * rV * frac
        );
        const val = sampleGrayBilinear(gray, width, height, pt.x, pt.y);
        darkSum += Math.max(0, (paperWhite - val) / Math.max(40, paperWhite));
        count++;
      }
    }
  }

  return darkSum / count;
}

/** Pure pixel-buffer OMR scan (works identically in browser and Node.js automated tests) */
export function scanOmrBuffer(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  questionCount: 35 | 50,
  manualCorners?: Quad
): OmrScanResult {
  const gray = toGrayscale(rgba, width, height);
  const sat = buildIntegralImage(gray, width, height);

  const detected = manualCorners
    ? { corners: manualCorners, autoDetected: true }
    : detectFiducialCorners(gray, sat, width, height);

  const H = computeHomographyFromUnitSquare(detected.corners);

  // Measure raw darkness for every bubble
  const rawRows: Array<Record<OptionChoice, number>> = [];
  const allUnfilledSamples: number[] = [];

  for (let q = 1; q <= questionCount; q++) {
    const paperPts = getRowPaperSamples(q);
    const paperVals = paperPts
      .map((pt) => {
        const p = projectPoint(H, pt.u, pt.v);
        return sampleGrayBilinear(gray, width, height, p.x, p.y);
      })
      .sort((a, b) => a - b);
    // Use 75th percentile as clean local paper brightness
    const paperWhite = paperVals[Math.min(paperVals.length - 1, 2)] || 220;

    const rowScores = {} as Record<OptionChoice, number>;
    const vals: number[] = [];
    for (let o = 0; o < 4; o++) {
      const b = getBubbleCoord(q, o);
      const d = measureBubbleDarkness(gray, width, height, H, b.u, b.v, b.rU, b.rV, paperWhite);
      rowScores[b.option] = d;
      vals.push(d);
    }
    rawRows.push(rowScores);

    // Lowest 3 bubbles in a row represent the empty-bubble printed-letter baseline
    vals.sort((a, b) => a - b);
    allUnfilledSamples.push(vals[0], vals[1], vals[2]);
  }

  allUnfilledSamples.sort((a, b) => a - b);
  const emptyBaseline =
    allUnfilledSamples[Math.floor(allUnfilledSamples.length * 0.55)] ?? 0.08;

  const detections: OmrQuestionDetection[] = [];

  for (let q = 1; q <= questionCount; q++) {
    const row = rawRows[q - 1];
    const netScores = {} as Record<OptionChoice, number>;
    const ranked = OMR_OPTIONS.map((opt) => {
      const net = Math.max(0, row[opt] - emptyBaseline);
      netScores[opt] = Number(net.toFixed(3));
      return { opt, net };
    }).sort((a, b) => b.net - a.net);

    const top = ranked[0];
    const second = ranked[1];

    let selected: AnswerValue = '';
    let status: OmrQuestionStatus = 'blank';

    if (top.net >= 0.2) {
      if (second.net >= 0.18 && second.net >= top.net * 0.62) {
        selected = top.opt;
        status = 'multiple';
      } else if (top.net >= 0.27 && top.net - second.net >= 0.12) {
        selected = top.opt;
        status = 'confident';
      } else {
        selected = top.opt;
        status = 'ambiguous';
      }
    } else if (top.net >= 0.13 && top.net - second.net >= 0.07) {
      selected = top.opt;
      status = 'ambiguous';
    } else {
      selected = '';
      status = 'blank';
    }

    detections.push({
      question: q,
      selected,
      status,
      scores: netScores,
    });
  }

  return {
    corners: detected.corners,
    autoDetected: detected.autoDetected,
    detections,
    warpedWidth: 900,
    warpedHeight: Math.round(900 / OMR_ASPECT),
  };
}

/** Browser helper: scans an HTMLImageElement / HTMLCanvasElement and produces a straightened overlay preview */
export function scanOmrInBrowser(
  source: HTMLImageElement | HTMLCanvasElement,
  questionCount: 35 | 50,
  manualCorners?: Quad
): OmrScanResult {
  const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;

  // Downscale very large phone photos to ~1400px max side for fast < 120ms scanning
  const maxSide = 1400;
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = w;
  workCanvas.height = h;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(source, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const scaledManual: Quad | undefined = manualCorners
    ? [
        { x: manualCorners[0].x * scale, y: manualCorners[0].y * scale },
        { x: manualCorners[1].x * scale, y: manualCorners[1].y * scale },
        { x: manualCorners[2].x * scale, y: manualCorners[2].y * scale },
        { x: manualCorners[3].x * scale, y: manualCorners[3].y * scale },
      ]
    : undefined;

  const result = scanOmrBuffer(imgData.data, w, h, questionCount, scaledManual);

  // Render straightened perspective-warped preview with color-coded detection rings
  const outW = 840;
  const outH = Math.round(outW / OMR_ASPECT);
  const pad = 28;
  const warpCanvas = document.createElement('canvas');
  warpCanvas.width = outW + pad * 2;
  warpCanvas.height = outH + pad * 2;
  const wctx = warpCanvas.getContext('2d');

  if (wctx) {
    const H = computeHomographyFromUnitSquare(result.corners);
    const outImg = wctx.createImageData(warpCanvas.width, warpCanvas.height);
    const dst = outImg.data;
    const src = imgData.data;

    for (let py = 0; py < warpCanvas.height; py++) {
      const v = (py - pad) / outH;
      for (let px = 0; px < warpCanvas.width; px++) {
        const u = (px - pad) / outW;
        const sp = projectPoint(H, u, v);
        const sx = Math.round(sp.x);
        const sy = Math.round(sp.y);
        const dIdx = (py * warpCanvas.width + px) * 4;
        if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
          const sIdx = (sy * w + sx) * 4;
          dst[dIdx] = src[sIdx];
          dst[dIdx + 1] = src[sIdx + 1];
          dst[dIdx + 2] = src[sIdx + 2];
          dst[dIdx + 3] = 255;
        } else {
          dst[dIdx] = 241;
          dst[dIdx + 1] = 245;
          dst[dIdx + 2] = 249;
          dst[dIdx + 3] = 255;
        }
      }
    }
    wctx.putImageData(outImg, 0, 0);

    // Draw overlay rings for detected bubbles
    for (const det of result.detections) {
      if (!det.selected) continue;
      const optIdx = OMR_OPTIONS.indexOf(det.selected);
      if (optIdx < 0) continue;
      const b = getBubbleCoord(det.question, optIdx);
      const cx = pad + b.u * outW;
      const cy = pad + b.v * outH;
      const rad = b.rU * outW * 1.15;

      wctx.beginPath();
      wctx.arc(cx, cy, rad, 0, Math.PI * 2);
      wctx.lineWidth = 3;
      wctx.strokeStyle =
        det.status === 'confident'
          ? '#10b981'
          : det.status === 'ambiguous'
            ? '#f59e0b'
            : '#ef4444';
      wctx.stroke();
    }
    result.warpedImageDataUrl = warpCanvas.toDataURL('image/jpeg', 0.88);
  }

  // Convert corners back to original source image pixel coordinates
  result.corners = [
    { x: result.corners[0].x / scale, y: result.corners[0].y / scale },
    { x: result.corners[1].x / scale, y: result.corners[1].y / scale },
    { x: result.corners[2].x / scale, y: result.corners[2].y / scale },
    { x: result.corners[3].x / scale, y: result.corners[3].y / scale },
  ];
  result.warpedWidth = warpCanvas.width;
  result.warpedHeight = warpCanvas.height;

  return result;
}

