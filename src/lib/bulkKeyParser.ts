import type { OptionChoice } from '../types/olympiad';

const VALID_OPTIONS = new Set<OptionChoice>(['A', 'B', 'C', 'D']);

/**
 * Parses bulk answer keys from formats like:
 *  - "1.A 2.C 3.B 4.D"
 *  - "1) A, 2) C, 3: B"
 *  - "A C B D A B ..."
 *  - Tabular or newline-separated keys
 */
export function parseBulkAnswerKey(
  raw: string,
  maxQuestions: number
): Record<number, OptionChoice> {
  const result: Record<number, OptionChoice> = {};
  const cleaned = raw.trim();
  if (!cleaned) return result;

  // Try numbered format first: 1.A, 1.(A), 1) A, 1: (A), Q1-A, 1 A
  const numberedRegex = /(?:Q\s*)?(\d{1,2})\s*[.):\-–\s]+\s*\(?([A-Da-d])\)?(?![A-Za-z])/g;
  let match: RegExpExecArray | null;
  let numberedCount = 0;

  while ((match = numberedRegex.exec(cleaned)) !== null) {
    const q = Number(match[1]);
    const opt = match[2].toUpperCase() as OptionChoice;
    if (q >= 1 && q <= maxQuestions && VALID_OPTIONS.has(opt)) {
      result[q] = opt;
      numberedCount++;
    }
  }

  if (numberedCount >= 3) {
    return result;
  }

  // Fallback: strip common header words like "ANSWER KEY" before sequential token parsing
  const strippedHeaders = cleaned
    .replace(/\b(?:ANSWER\s*KEY|SOLUTIONS?|HINTS?|SECTION|ACHIEVERS?)\b/gi, ' ');
  const sequential: Record<number, OptionChoice> = {};
  const tokens = strippedHeaders
    .toUpperCase()
    .replace(/[^A-D\s,;|\n\r]/g, ' ')
    .split(/[\s,;|\n\r]+/)
    .filter(Boolean);

  let qNum = 1;
  for (const tok of tokens) {
    if (tok.length === 1 && VALID_OPTIONS.has(tok as OptionChoice)) {
      if (qNum <= maxQuestions) sequential[qNum++] = tok as OptionChoice;
    } else if (/^[A-D]+$/.test(tok)) {
      for (const ch of tok) {
        if (qNum <= maxQuestions) sequential[qNum++] = ch as OptionChoice;
      }
    }
  }

  return sequential;
}

/**
 * Parses numbered explanations like:
 *  1. The pattern adds 4 each step...
 *  2) Plants make food using chlorophyll...
 */
export function parseBulkExplanations(
  raw: string,
  maxQuestions: number
): Record<number, string> {
  const result: Record<number, string> = {};
  const lines = raw.split(/\r?\n/);
  let currentQ: number | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const m = /^(?:Q\s*)?(\d{1,2})\s*[.):\-–]\s*(.+)$/.exec(trimmed);
    if (m) {
      const q = Number(m[1]);
      if (q >= 1 && q <= maxQuestions) {
        currentQ = q;
        result[q] = m[2].trim();
        continue;
      }
    }
    if (currentQ !== null) {
      result[currentQ] = `${result[currentQ]} ${trimmed}`;
    }
  }

  return result;
}

