import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { StructuredQuestion } from '../types/olympiad';
import { parseQuestionsFromPlainText } from './pdfTextParser';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export { parseQuestionsFromPlainText };

/**
 * Extracts text from a browser-uploaded PDF using pdfjs-dist.
 * Preserves visual line breaks by Y-coordinate so two-column options parse cleanly.
 */
export async function extractQuestionsFromDigitalPdf(
  file: File
): Promise<{ questions: StructuredQuestion[]; pageCount: number }> {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
  let fullText = '';

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const items = content.items as Array<{ str?: string; transform?: number[] }>;

    const lines: Array<{ y: number; parts: Array<{ x: number; text: string }> }> = [];
    for (const item of items) {
      const str = (item.str || '').trim();
      if (!str || !item.transform) continue;
      const x = item.transform[4];
      const y = item.transform[5];
      let line = lines.find((l) => Math.abs(l.y - y) < 4);
      if (!line) {
        line = { y, parts: [] };
        lines.push(line);
      }
      line.parts.push({ x, text: str });
    }

    lines.sort((a, b) => b.y - a.y);
    for (const line of lines) {
      line.parts.sort((a, b) => a.x - b.x);
      fullText += `${line.parts.map((pt) => pt.text).join(' ')}\n`;
    }
    fullText += '\n';
  }

  const questions = parseQuestionsFromPlainText(fullText);
  return { questions, pageCount: pdf.numPages };
}

/**
 * Renders every page of a scanned PDF (no selectable text) into JPEG File objects
 * so Gemini 2.5 Flash Vision can read questions and crop diagrams automatically.
 */
export async function renderPdfPagesToImages(
  file: File,
  onProgress?: (done: number, total: number) => void
): Promise<File[]> {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
  const maxPages = Math.min(pdf.numPages, 15);
  const files: File[] = [];

  for (let p = 1; p <= maxPages; p++) {
    onProgress?.(p - 1, maxPages);
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 1.8 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.88)
    );
    if (blob) {
      files.push(
        new File([blob], `${file.name.replace(/\.pdf$/i, '')}-page-${p}.jpg`, {
          type: 'image/jpeg',
        })
      );
    }
    onProgress?.(p, maxPages);
  }

  return files;
}
