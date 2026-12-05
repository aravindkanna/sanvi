import {
  BUBBLE_RADIUS_U,
  BUBBLE_RADIUS_V,
  FIDUCIAL_SIZE_U,
  FIDUCIAL_SIZE_V,
  getBubbleCoord,
  OMR_OPTIONS,
} from '../src/lib/omrLayout';
import {
  computeHomographyFromUnitSquare,
  projectPoint,
  scanOmrBuffer,
} from '../src/lib/omrScanner';
import type { AnswerValue, Point2D } from '../src/types/olympiad';

/**
 * Automated CV OMR Scanner Verification Test
 *
 * Synthesizes a realistic tilted, perspective-skewed, unevenly lit 50-question
 * OMR sheet photo with:
 *   - 4 solid black corner fiducials
 *   - Thin printed circle borders + faint printed letters inside every bubble
 *   - 47 realistic pencil-shaded answers + 3 intentionally blank questions
 *   - Strong diagonal lighting shadow gradient (simulating desk lamp + phone shadow)
 *
 * Asserts:
 *   1. autoDetected === true (all 4 corner fiducials located accurately)
 *   2. 50/50 (100%) exact answer match including all 3 blanks
 */
const WIDTH = 1200;
const HEIGHT = 1000;
const rgba = new Uint8ClampedArray(WIDTH * HEIGHT * 4);

// Perspective-tilted sheet corners inside camera frame
const TRUE_CORNERS: [Point2D, Point2D, Point2D, Point2D] = [
  { x: 155, y: 120 }, // TL
  { x: 1050, y: 155 }, // TR
  { x: 1015, y: 885 }, // BR
  { x: 120, y: 845 }, // BL
];

const H = computeHomographyFromUnitSquare(TRUE_CORNERS);

// Ground truth: 47 shaded answers + 3 blanks (Q12, Q29, Q47)
const expected: Record<number, AnswerValue> = {};
for (let q = 1; q <= 50; q++) {
  if (q === 12 || q === 29 || q === 47) {
    expected[q] = '';
  } else {
    expected[q] = OMR_OPTIONS[(q * 3 + 1) % 4];
  }
}

// Fill paper background with uneven diagonal shadow + slight sensor noise
for (let y = 0; y < HEIGHT; y++) {
  for (let x = 0; x < WIDTH; x++) {
    // Desk border outside paper
    const shade = 242 - 48 * (x / WIDTH) - 34 * (y / HEIGHT);
    const noise = ((x * 37 + y * 17) % 7) - 3;
    const v = Math.max(90, Math.min(250, Math.round(shade + noise)));
    const idx = (y * WIDTH + x) * 4;
    rgba[idx] = v;
    rgba[idx + 1] = v;
    rgba[idx + 2] = v;
    rgba[idx + 3] = 255;
  }
}

function setDarkPixel(x: number, y: number, darkness: number) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= WIDTH || iy < 0 || iy >= HEIGHT) return;
  const idx = (iy * WIDTH + ix) * 4;
  const v = Math.max(12, Math.round(rgba[idx] * (1 - darkness)));
  rgba[idx] = v;
  rgba[idx + 1] = v;
  rgba[idx + 2] = v;
}

function fillProjectedQuad(u0: number, v0: number, u1: number, v1: number, darkness: number) {
  const stepsU = 70;
  const stepsV = 70;
  for (let iu = 0; iu <= stepsU; iu++) {
    const u = u0 + ((u1 - u0) * iu) / stepsU;
    for (let iv = 0; iv <= stepsV; iv++) {
      const v = v0 + ((v1 - v0) * iv) / stepsV;
      const pt = projectPoint(H, u, v);
      setDarkPixel(pt.x, pt.y, darkness);
    }
  }
}

// Draw 4 solid black fiducial squares centered at (0,0), (1,0), (1,1), (0,1)
const halfFU = FIDUCIAL_SIZE_U / 2;
const halfFV = FIDUCIAL_SIZE_V / 2;
for (const [cu, cv] of [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
]) {
  fillProjectedQuad(cu - halfFU, cv - halfFV, cu + halfFU, cv + halfFV, 0.92);
}

// Draw all 200 bubbles: outer printed circle ring + faint center letter + pencil shading if marked
for (let q = 1; q <= 50; q++) {
  for (let o = 0; o < 4; o++) {
    const b = getBubbleCoord(q, o);
    const isShaded = expected[q] === b.option;

    // Printed circular outline
    for (let a = 0; a < 48; a++) {
      const th = (a * Math.PI * 2) / 48;
      for (const rf of [0.95, 1.0, 1.05]) {
        const pt = projectPoint(H, b.u + Math.cos(th) * BUBBLE_RADIUS_U * rf, b.v + Math.sin(th) * BUBBLE_RADIUS_V * rf);
        setDarkPixel(pt.x, pt.y, 0.72);
      }
    }

    // Faint printed letter inside empty bubble (small center strokes)
    for (let dy = -2; dy <= 2; dy++) {
      const pt = projectPoint(H, b.u, b.v + dy * 0.0012);
      setDarkPixel(pt.x, pt.y, 0.22);
    }

    // Pencil shading inside marked bubble
    if (isShaded) {
      for (let r = 0; r <= 12; r++) {
        const rf = (r / 12) * 0.85;
        const steps = Math.max(8, r * 6);
        for (let a = 0; a < steps; a++) {
          const th = (a * Math.PI * 2) / steps;
          const pt = projectPoint(
            H,
            b.u + Math.cos(th) * BUBBLE_RADIUS_U * rf,
            b.v + Math.sin(th) * BUBBLE_RADIUS_V * rf
          );
          // Realistic graphite pencil darkness (~68% darkening)
          setDarkPixel(pt.x, pt.y, 0.68);
        }
      }
    }
  }
}

const result = scanOmrBuffer(rgba, WIDTH, HEIGHT, 50);

if (!result.autoDetected) {
  throw new Error('FAILED: Auto-detection of 4 corner fiducials failed.');
}

const cornerErrors = TRUE_CORNERS.map((tc, i) =>
  Math.hypot(tc.x - result.corners[i].x, tc.y - result.corners[i].y)
);
const maxCornerErr = Math.max(...cornerErrors);

let matches = 0;
const mismatches: string[] = [];
for (const det of result.detections) {
  if (det.selected === expected[det.question]) {
    matches++;
  } else {
    mismatches.push(
      `Q${det.question}: expected="${expected[det.question] || 'BLANK'}" got="${det.selected || 'BLANK'}" (${det.status})`
    );
  }
}

console.log(`Auto-detected 4 fiducials: YES (max corner error = ${maxCornerErr.toFixed(2)} px)`);
console.log(`OMR Accuracy: ${matches}/50 (${((matches / 50) * 100).toFixed(1)}%)`);

if (matches !== 50) {
  console.error('Mismatches:', mismatches);
  process.exit(1);
}
console.log('PASS: 50/50 (100%) accuracy on tilted, unevenly lit synthetic OMR sheet!');

