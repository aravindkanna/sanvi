import type { StructuredQuestion } from '../types/olympiad';

/**
 * Pure text parser for SOF Olympiad digital PDFs (or pasted paper text).
 * Handles Q1., 1., (A)/(B)/(C)/(D), A)/B)/C)/D) formats cleanly without needing an API key.
 */
export function parseQuestionsFromPlainText(rawText: string): StructuredQuestion[] {
  const text = rawText
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n');

  const qHeaderRegex = /(?:^|\n)\s*(?:Q\.?\s*)?(\d{1,2})\.\s+/g;
  const matches: Array<{ q: number; index: number; contentStart: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = qHeaderRegex.exec(text)) !== null) {
    const qNum = Number(m[1]);
    if (qNum >= 1 && qNum <= 50) {
      matches.push({
        q: qNum,
        index: m.index,
        contentStart: m.index + m[0].length,
      });
    }
  }

  const byQ = new Map<number, StructuredQuestion>();

  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const nextStart = i + 1 < matches.length ? matches[i + 1].index : text.length;
    let block = text.slice(cur.contentStart, nextStart).trim();

    block = block
      .replace(
        /\n(?:LOGICAL REASONING|MATHEMATICAL REASONING|EVERYDAY MATHEMATICS|ACHIEVERS SECTION|SCIENCE|COMPUTERS|GENERAL AWARENESS|SOF (?:IMO|NSO|IEO|IGKO|ICSO)|Page \d+ of \d+)[\s\S]*$/i,
        ''
      )
      .trim();

    const optRegex = /(?:^|[\s\n])(?:\(([A-D])\)|([A-D])\))\s*/g;
    const optMarks: Array<{ letter: string; start: number; textStart: number }> = [];
    let om: RegExpExecArray | null;
    while ((om = optRegex.exec(block)) !== null) {
      optMarks.push({
        letter: (om[1] || om[2]).toUpperCase(),
        start: om.index,
        textStart: om.index + om[0].length,
      });
    }

    const idxA = optMarks.findIndex((o) => o.letter === 'A');
    if (idxA === -1 || idxA + 3 >= optMarks.length) continue;

    const seq = optMarks.slice(idxA, idxA + 4);
    if (
      seq[0].letter !== 'A' ||
      seq[1].letter !== 'B' ||
      seq[2].letter !== 'C' ||
      seq[3].letter !== 'D'
    ) {
      continue;
    }

    const prompt = block
      .slice(0, seq[0].start)
      .replace(/\s*\n\s*/g, ' ')
      .trim();
    const opts: [string, string, string, string] = [
      block.slice(seq[0].textStart, seq[1].start).replace(/\s*\n\s*/g, ' ').trim(),
      block.slice(seq[1].textStart, seq[2].start).replace(/\s*\n\s*/g, ' ').trim(),
      block.slice(seq[2].textStart, seq[3].start).replace(/\s*\n\s*/g, ' ').trim(),
      block.slice(seq[3].textStart).replace(/\s*\n\s*/g, ' ').trim(),
    ];

    if (prompt && opts.every((o) => o.length > 0)) {
      byQ.set(cur.q, { q: cur.q, prompt, options: opts });
    }
  }

  return Array.from(byQ.values()).sort((a, b) => a.q - b.q);
}

