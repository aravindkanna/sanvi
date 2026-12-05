import type { OptionChoice, SectionRule } from '../src/types/olympiad';

export interface StarterQuestion {
  q: number;
  prompt: string;
  options: [string, string, string, string];
  answer: OptionChoice;
  explanation: string;
}

export interface PdfPaperInput {
  title: string;
  subtitle: string;
  durationMinutes: number;
  maxMarks: number;
  sections: SectionRule[];
  questions: StarterQuestion[];
}

function escapePdfText(text: string): string {
  // Keep strictly ASCII-safe for Helvetica built-in PDF font
  const ascii = text
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/×/g, 'x')
    .replace(/÷/g, '/')
    .replace(/°/g, ' deg')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/½/g, '1/2')
    .replace(/¼/g, '1/4')
    .replace(/¾/g, '3/4')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/→/g, '->')
    .replace(/[^\x20-\x7E]/g, '');
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

/**
 * Pure TypeScript PDF 1.4 generator creating crisp, readable, multi-page A4
 * Olympiad question paper booklets with exact xref tables.
 */
export function buildOlympiadPdf(input: PdfPaperInput): Buffer {
  const PAGE_W = 595; // A4 pt
  const PAGE_H = 842;
  const MARGIN_X = 48;
  const TOP_Y = 790;
  const BOTTOM_Y = 58;

  const pageStreams: string[][] = [];
  let currentOps: string[] = [];
  let y = TOP_Y;

  const pushPage = () => {
    if (currentOps.length > 0) pageStreams.push(currentOps);
    currentOps = [];
    y = TOP_Y;
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < BOTTOM_Y) {
      pushPage();
    }
  };

  const drawText = (
    text: string,
    x: number,
    yPos: number,
    size: number,
    font: 'F1' | 'F2' = 'F1',
    gray = 0.08
  ) => {
    currentOps.push(
      `BT /${font} ${size} Tf ${gray.toFixed(2)} g 1 0 0 1 ${x.toFixed(1)} ${yPos.toFixed(1)} Tm (${escapePdfText(
        text
      )}) Tj ET`
    );
  };

  const drawRectFill = (x: number, yPos: number, w: number, h: number, gray: number) => {
    currentOps.push(
      `q ${gray.toFixed(2)} g ${x.toFixed(1)} ${yPos.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f Q`
    );
  };

  const drawLine = (x1: number, y1: number, x2: number, y2: number, gray = 0.78) => {
    currentOps.push(
      `q 0.7 w ${gray.toFixed(2)} G ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(
        1
      )} ${y2.toFixed(1)} l S Q`
    );
  };

  // Cover Header Banner on Page 1
  drawRectFill(MARGIN_X, y - 62, PAGE_W - MARGIN_X * 2, 70, 0.94);
  drawText(input.title, MARGIN_X + 14, y - 18, 16, 'F2', 0.06);
  drawText(input.subtitle, MARGIN_X + 14, y - 36, 10.5, 'F1', 0.25);
  drawText(
    `Questions: ${input.questions.length}   |   Time: ${input.durationMinutes} Minutes   |   Max Marks: ${input.maxMarks}   |   No Negative Marking`,
    MARGIN_X + 14,
    y - 53,
    9.5,
    'F2',
    0.18
  );
  y -= 82;

  drawText(
    'Instructions: Darken only ONE bubble (A, B, C, or D) per question on your OMR sheet. Achievers questions carry higher marks.',
    MARGIN_X,
    y,
    8.8,
    'F1',
    0.32
  );
  y -= 16;
  drawLine(MARGIN_X, y, PAGE_W - MARGIN_X, y, 0.75);
  y -= 18;

  const sectionByStart = new Map<number, SectionRule>();
  for (const s of input.sections) sectionByStart.set(s.startQ, s);

  for (const item of input.questions) {
    const sec = sectionByStart.get(item.q);
    if (sec) {
      ensureSpace(95);
      y -= 4;
      drawRectFill(MARGIN_X, y - 18, PAGE_W - MARGIN_X * 2, 22, sec.isAchievers ? 0.88 : 0.93);
      const secLabel = `${sec.name.toUpperCase()}  (Q${sec.startQ} - Q${sec.endQ}  |  ${sec.marksPerQ} ${
        sec.marksPerQ === 1 ? 'Mark' : 'Marks'
      } each${sec.isAchievers ? ' - Tie-Breaker Section' : ''})`;
      drawText(secLabel, MARGIN_X + 10, y - 11, 10, 'F2', 0.08);
      y -= 32;
    }

    const promptLines = wrapText(`Q${item.q}. ${item.prompt}`, 86);
    const optLabels = ['(A)', '(B)', '(C)', '(D)'];
    const maxOptLen = Math.max(...item.options.map((o) => o.length));
    const twoColumnOpts = maxOptLen <= 34;

    const optionLinesCount = twoColumnOpts
      ? 2
      : item.options.reduce((acc, o) => acc + wrapText(o, 78).length, 0);

    const blockHeight = promptLines.length * 14 + optionLinesCount * 14 + 14;
    ensureSpace(blockHeight);

    for (let li = 0; li < promptLines.length; li++) {
      drawText(promptLines[li], MARGIN_X, y, 10.2, li === 0 ? 'F2' : 'F1', 0.08);
      y -= 14;
    }

    if (twoColumnOpts) {
      drawText(`${optLabels[0]} ${item.options[0]}`, MARGIN_X + 16, y, 9.8, 'F1', 0.16);
      drawText(`${optLabels[1]} ${item.options[1]}`, MARGIN_X + 265, y, 9.8, 'F1', 0.16);
      y -= 14;
      drawText(`${optLabels[2]} ${item.options[2]}`, MARGIN_X + 16, y, 9.8, 'F1', 0.16);
      drawText(`${optLabels[3]} ${item.options[3]}`, MARGIN_X + 265, y, 9.8, 'F1', 0.16);
      y -= 14;
    } else {
      for (let oi = 0; oi < 4; oi++) {
        const wrapped = wrapText(`${optLabels[oi]} ${item.options[oi]}`, 82);
        for (const wl of wrapped) {
          drawText(wl, MARGIN_X + 16, y, 9.8, 'F1', 0.16);
          y -= 13.5;
        }
      }
    }

    y -= 9;
  }

  pushPage();

  // Add subtle page footer to every page
  const totalPages = pageStreams.length;
  pageStreams.forEach((ops, idx) => {
    ops.push(`q 0.5 w 0.82 G ${MARGIN_X} 42 m ${PAGE_W - MARGIN_X} 42 l S Q`);
    ops.push(
      `BT /F1 8.5 Tf 0.42 g 1 0 0 1 ${MARGIN_X} 29 Tm (${escapePdfText(
        `${input.title}  -  Olympiad Prep Studio`
      )}) Tj ET`
    );
    ops.push(
      `BT /F1 8.5 Tf 0.42 g 1 0 0 1 ${PAGE_W - MARGIN_X - 56} 29 Tm (Page ${idx + 1} of ${totalPages}) Tj ET`
    );
  });

  // Assemble PDF objects
  // 1: Catalog, 2: Pages, 3: Helvetica Regular, 4: Helvetica Bold
  // Page i -> Page object (5 + 2*i), Content stream (6 + 2*i)
  const objects: string[] = [];
  const pageObjIds = pageStreams.map((_, i) => 5 + i * 2);

  objects.push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);
  objects.push(
    `2 0 obj\n<< /Type /Pages /Count ${totalPages} /Kids [${pageObjIds
      .map((id) => `${id} 0 R`)
      .join(' ')}] >>\nendobj\n`
  );
  objects.push(
    `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`
  );
  objects.push(
    `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n`
  );

  pageStreams.forEach((ops, i) => {
    const pageId = 5 + i * 2;
    const contentId = 6 + i * 2;
    const stream = ops.join('\n');
    const byteLen = Buffer.byteLength(stream, 'utf8');

    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${byteLen} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  });

  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'binary')];
  const offsets: number[] = [0];
  let cursor = chunks[0].length;

  for (const obj of objects) {
    offsets.push(cursor);
    const buf = Buffer.from(obj, 'utf8');
    chunks.push(buf);
    cursor += buf.length;
  }

  const xrefOffset = cursor;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(Buffer.from(xref + trailer, 'utf8'));

  return Buffer.concat(chunks);
}

