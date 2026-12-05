import type { OptionChoice, StructuredQuestion } from '../types/olympiad';

const GEMINI_MODEL = 'gemini-2.5-flash';

export const MANUAL_EXTRACTOR_PROMPT = `You are an expert Olympiad exam digitizer. Extract EVERY multiple-choice question visible on these book page photo(s) into a strict JSON array:
[
  {
    "q": 1,
    "prompt": "Clean full question text (write fractions as 3/4, powers as x^2, degrees as deg)",
    "options": ["Option A text", "Option B text", "Option C text", "Option D text"],
    "diagramBox": [ymin, xmin, ymax, xmax] or null
  }
]
Rules:
- Preserve exact question numbers printed on the page.
- Remove "(A)", "(B)", "(C)", "(D)" prefixes inside each option string.
- If a question has a figure, geometry diagram, clock, circuit, chart, or visual picture options, set "diagramBox" to the tight bounding box [ymin, xmin, ymax, xmax] normalized 0-1000 around that visual figure; otherwise null.
- Return ONLY valid JSON with no markdown fences.`;

interface RawExtractedQuestion {
  q: number;
  prompt: string;
  options: string[];
  diagramBox?: [number, number, number, number] | null;
}

function loadImageFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Unable to load image ${file.name}`));
    };
    img.src = url;
  });
}

function imageToResizedJpegBase64(img: HTMLImageElement, maxSide = 1600): string {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(img, 0, 0, w, h);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
  return dataUrl.split(',')[1];
}

/**
 * Crops a diagram region [ymin, xmin, ymax, xmax] (0..1000 normalized) out of
 * the book photo and applies gentle contrast cleanup so paper backgrounds look crisp.
 */
function cropDiagramFromImage(
  img: HTMLImageElement,
  box: [number, number, number, number]
): string | undefined {
  const [ymin, xmin, ymax, xmax] = box;
  if (
    !Number.isFinite(ymin) ||
    !Number.isFinite(xmin) ||
    !Number.isFinite(ymax) ||
    !Number.isFinite(xmax) ||
    ymax <= ymin ||
    xmax <= xmin
  ) {
    return undefined;
  }

  const pad = 12; // 1.2% padding in 0..1000 space
  const x0 = Math.max(0, Math.floor(((xmin - pad) / 1000) * img.naturalWidth));
  const y0 = Math.max(0, Math.floor(((ymin - pad) / 1000) * img.naturalHeight));
  const x1 = Math.min(img.naturalWidth, Math.ceil(((xmax + pad) / 1000) * img.naturalWidth));
  const y1 = Math.min(img.naturalHeight, Math.ceil(((ymax + pad) / 1000) * img.naturalHeight));
  const sw = x1 - x0;
  const sh = y1 - y0;
  if (sw < 24 || sh < 24) return undefined;

  // Cap cropped diagram to max 560px wide so multiple diagrams fit cleanly inside Firestore 1MB docs
  const scale = Math.min(1, 560 / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return undefined;

  ctx.drawImage(img, x0, y0, sw, sh, 0, 0, dw, dh);

  // Subtle paper-whitening & ink contrast enhancement
  const imgData = ctx.getImageData(0, 0, dw, dh);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    if (lum > 188) {
      d[i] = Math.min(255, d[i] + 24);
      d[i + 1] = Math.min(255, d[i + 1] + 24);
      d[i + 2] = Math.min(255, d[i + 2] + 24);
    } else if (lum < 110) {
      d[i] = Math.max(0, d[i] - 18);
      d[i + 1] = Math.max(0, d[i + 1] - 18);
      d[i + 2] = Math.max(0, d[i + 2] - 18);
    }
  }
  ctx.putImageData(imgData, 0, 0);

  return canvas.toDataURL('image/jpeg', 0.78);
}

function stripJsonFences(text: string): string {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function parseQuestionNumber(raw: unknown): number {
  if (typeof raw === 'number' && Number.isInteger(raw)) return raw;
  const cleaned = String(raw ?? '').trim().replace(/^Q\.?\s*/i, '').replace(/\.$/, '');
  const n = Number(cleaned);
  return Number.isInteger(n) ? n : NaN;
}

function cleanOptionText(raw: unknown, fallback: string): string {
  const s = String(raw ?? '')
    .trim()
    .replace(/^(?:\([A-Da-d]\)|[A-Da-d][).:\-])\s*/, '')
    .trim();
  return s || fallback;
}

/**
 * Ensures extracted questions + inline diagram data URLs stay comfortably under
 * Firestore's 1 MiB document size limit (~780 KB budget).
 */
export function estimateQuestionsPayloadBytes(questions: StructuredQuestion[]): number {
  return new TextEncoder().encode(JSON.stringify(questions)).length;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callGeminiVision(
  apiKey: string,
  base64Jpeg: string,
  prompt: string
): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(
    apiKey.trim()
  )}`;

  let lastError = 'Gemini request failed.';
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: 'image/jpeg', data: base64Jpeg } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error('Gemini returned an empty response.');
      return stripJsonFences(text);
    }

    const errText = await res.text().catch(() => '');
    if (res.status === 400 && errText.toLowerCase().includes('api key')) {
      throw new Error('Your Gemini API key looks invalid. Please double-check and save it again.');
    }
    if ((res.status === 429 || res.status === 503) && attempt < 2) {
      await sleep(2500 * (attempt + 1));
      continue;
    }
    lastError = `Gemini API error (${res.status}): ${errText.slice(0, 180) || res.statusText}`;
    break;
  }

  throw new Error(lastError);
}

export async function extractQuestionsFromBookPhotos(
  files: File[],
  apiKey: string,
  onProgress?: (done: number, total: number, message: string) => void
): Promise<StructuredQuestion[]> {
  if (!apiKey.trim()) {
    throw new Error('Please save your free Gemini API key first.');
  }

  const byQuestion = new Map<number, StructuredQuestion>();

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    onProgress?.(i, files.length, `Reading book page ${i + 1} of ${files.length}…`);
    const img = await loadImageFile(file);
    const b64 = imageToResizedJpegBase64(img);
    const rawJson = await callGeminiVision(apiKey, b64, MANUAL_EXTRACTOR_PROMPT);

    let parsed: RawExtractedQuestion[] = [];
    try {
      const obj = JSON.parse(rawJson);
      parsed = Array.isArray(obj) ? obj : Array.isArray(obj.questions) ? obj.questions : [];
    } catch {
      throw new Error(`Page ${i + 1} returned non-JSON output. Try a clearer photo.`);
    }

    for (const item of parsed) {
      const qNum = parseQuestionNumber(item.q);
      if (!Number.isInteger(qNum) || qNum < 1 || qNum > 50) continue;
      const opts: [string, string, string, string] = [
        cleanOptionText(item.options?.[0], 'Option A'),
        cleanOptionText(item.options?.[1], 'Option B'),
        cleanOptionText(item.options?.[2], 'Option C'),
        cleanOptionText(item.options?.[3], 'Option D'),
      ];
      let diagramDataUrl: string | undefined;
      if (Array.isArray(item.diagramBox) && item.diagramBox.length === 4) {
        diagramDataUrl = cropDiagramFromImage(img, item.diagramBox);
      }
      byQuestion.set(qNum, {
        q: qNum,
        prompt: String(item.prompt || '').trim(),
        options: opts,
        diagramDataUrl,
      });
    }
    onProgress?.(i + 1, files.length, `Extracted ${byQuestion.size} questions so far…`);
  }

  return Array.from(byQuestion.values()).sort((a, b) => a.q - b.q);
}

export async function extractAnswerKeyFromPhoto(
  file: File,
  apiKey: string,
  maxQuestions: 35 | 50
): Promise<{
  answerKey: Record<number, OptionChoice>;
  explanations: Record<number, string>;
}> {
  if (!apiKey.trim()) {
    throw new Error('Please save your free Gemini API key first.');
  }

  const prompt = `Extract the official answer key (and short explanations if printed) from this Olympiad answer key page into strict JSON:
{
  "answers": { "1": "A", "2": "C" },
  "explanations": { "1": "Optional short explanation if shown on page" }
}
Rules:
- Only include question numbers 1 to ${maxQuestions}.
- Each answer value MUST be strictly one of "A", "B", "C", or "D".
- Return ONLY valid JSON.`;

  const img = await loadImageFile(file);
  const b64 = imageToResizedJpegBase64(img);
  const rawJson = await callGeminiVision(apiKey, b64, prompt);
  const parsed = JSON.parse(rawJson) as {
    answers?: Record<string, string>;
    explanations?: Record<string, string>;
  };

  const answerKey: Record<number, OptionChoice> = {};
  const explanations: Record<number, string> = {};
  const valid = new Set<OptionChoice>(['A', 'B', 'C', 'D']);

  for (const [k, v] of Object.entries(parsed.answers || {})) {
    const q = Number(k);
    const opt = String(v).trim().toUpperCase().replace(/[^A-D]/g, '') as OptionChoice;
    if (q >= 1 && q <= maxQuestions && valid.has(opt)) {
      answerKey[q] = opt;
    }
  }

  for (const [k, v] of Object.entries(parsed.explanations || {})) {
    const q = Number(k);
    if (q >= 1 && q <= maxQuestions && typeof v === 'string' && v.trim()) {
      explanations[q] = v.trim();
    }
  }

  return { answerKey, explanations };
}

export function parseManualExtractedJson(raw: string): StructuredQuestion[] {
  const cleaned = stripJsonFences(raw);
  const obj = JSON.parse(cleaned);
  const arr = Array.isArray(obj) ? obj : Array.isArray(obj.questions) ? obj.questions : [];
  const byQ = new Map<number, StructuredQuestion>();
  for (const item of arr) {
    const q = parseQuestionNumber(item.q);
    if (!Number.isInteger(q) || q < 1 || q > 50) continue;
    byQ.set(q, {
      q,
      prompt: String(item.prompt || '').trim(),
      options: [
        cleanOptionText(item.options?.[0], 'Option A'),
        cleanOptionText(item.options?.[1], 'Option B'),
        cleanOptionText(item.options?.[2], 'Option C'),
        cleanOptionText(item.options?.[3], 'Option D'),
      ],
    });
  }
  return Array.from(byQ.values()).sort((a, b) => a.q - b.q);
}

