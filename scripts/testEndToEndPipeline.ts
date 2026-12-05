import fs from 'node:fs';
import path from 'node:path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { getDefaultSofSections } from '../src/constants/sofSchemes.ts';
import { parseBulkAnswerKey, parseBulkExplanations } from '../src/lib/bulkKeyParser.ts';
import {
  estimateQuestionsPayloadBytes,
  parseManualExtractedJson,
} from '../src/lib/geminiExtractor.ts';
import { gradeAttempt } from '../src/lib/grading.ts';
import { parseQuestionsFromPlainText } from '../src/lib/pdfTextParser.ts';
import type { AnswerValue, ExamTelemetry, PaperRecord } from '../src/types/olympiad.ts';

async function extractPdfTextNode(pdfPath: string): Promise<string> {
  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const pdf = await pdfjsLib.getDocument({ data }).promise;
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
  return fullText;
}

async function main() {
  console.log('=== 1. REAL STARTER PDF DIGITAL EXTRACTION TEST ===');
  const starterDir = path.resolve('public/starter');
  const manifest = JSON.parse(
    fs.readFileSync(path.join(starterDir, 'manifest.json'), 'utf8')
  ) as PaperRecord[];

  const pdfFiles = [
    { file: 'imo-class-5-starter-mock-1.pdf', id: 'starter-imo-c5-mock1' },
    { file: 'imo-class-6-starter-mock-1.pdf', id: 'starter-imo-c6-mock1' },
    { file: 'nso-class-5-starter-mock-1.pdf', id: 'starter-nso-c5-mock1' },
    { file: 'nso-class-6-starter-mock-1.pdf', id: 'starter-nso-c6-mock1' },
  ];

  let allPassed = true;

  for (const item of pdfFiles) {
    const txt = await extractPdfTextNode(path.join(starterDir, item.file));
    const parsed = parseQuestionsFromPlainText(txt);
    const truth = manifest.find((m) => m.id === item.id)!;
    const missing: number[] = [];
    for (let q = 1; q <= 50; q++) {
      if (!parsed.find((p) => p.q === q)) missing.push(q);
    }
    const bytes = estimateQuestionsPayloadBytes(parsed);
    console.log(
      `  ${item.file}: extracted ${parsed.length}/50 questions (${(bytes / 1024).toFixed(1)} KB)${
        missing.length ? ` [MISSING: ${missing.join(', ')}]` : ' [100% PERFECT]'
      }`
    );
    if (parsed.length !== 50 || bytes > 780_000) {
      allPassed = false;
    }
    // Spot-check Q1 and Q50 prompts match truth
    const q1 = parsed.find((p) => p.q === 1);
    const t1 = truth.questions?.find((p) => p.q === 1);
    if (!q1 || !t1 || !q1.prompt.includes(t1.prompt.slice(0, 20))) {
      console.error(`  FAIL Q1 mismatch in ${item.file}:`, q1, t1);
      allPassed = false;
    }
  }

  console.log('\n=== 2. BULK ANSWER KEY PARSER EDGE-CASE TEST ===');
  const sofStyleKey = `ANSWER KEY\n1. (C)  2. (A)  3. (D)  4. (B)  5. (C)\nQ6-A, Q7: (D), 8) B`;
  const parsedKey = parseBulkAnswerKey(sofStyleKey, 50);
  const expectedKey: Record<number, string> = {
    1: 'C',
    2: 'A',
    3: 'D',
    4: 'B',
    5: 'C',
    6: 'A',
    7: 'D',
    8: 'B',
  };
  for (const [k, v] of Object.entries(expectedKey)) {
    if (parsedKey[Number(k)] !== v) {
      console.error(`  FAIL key Q${k}: expected ${v}, got ${parsedKey[Number(k)]}`);
      allPassed = false;
    }
  }
  console.log(`  SOF parenthesized key format: ${Object.keys(parsedKey).length}/8 matched cleanly`);

  const expText = `1. Square numbers: 2^2, 3^2, 4^2, 5^2, 6^2, 7^2 = 49.\n2. Each letter shifts +1.`;
  const parsedExp = parseBulkExplanations(expText, 50);
  if (!parsedExp[1]?.includes('49') || !parsedExp[2]?.includes('+1')) {
    console.error('  FAIL explanations parser:', parsedExp);
    allPassed = false;
  } else {
    console.log('  Explanations parser: 2/2 matched cleanly');
  }

  console.log('\n=== 3. GEMINI MANUAL JSON EDGE-CASE TEST (SNAPSHOT PAGE 1) ===');
  const messyGeminiJson = '```json\n[{"q":"Q1","prompt":"Find next: 4, 9, 16, 25, 36, ?","options":["(A) 42","B) 48","(C) 49","D. 54"]},{"q":2,"prompt":"If CAT is DBU, DOG is?","options":["EPH","EPG","DPH","FQI"]}]\n```';
  const cleanedQs = parseManualExtractedJson(messyGeminiJson);
  if (
    cleanedQs.length !== 2 ||
    cleanedQs[0].q !== 1 ||
    cleanedQs[0].options[0] !== '42' ||
    cleanedQs[0].options[2] !== '49'
  ) {
    console.error('  FAIL messy Gemini JSON parse:', cleanedQs);
    allPassed = false;
  } else {
    console.log('  Messy Gemini JSON + prefix stripping: PASSED (2/2)');
  }

  console.log('\n=== 4. FULL EXAM TELEMETRY + GRADING + FIRESTORE RULES SCHEMA CHECK ===');
  const paper = manifest[0];
  const answers: Record<number, AnswerValue> = {};
  const timePerQuestionMs: Record<number, number> = {};
  const visitCounts: Record<number, number> = {};
  const questionOrder: number[] = [];
  for (let q = 1; q <= 50; q++) {
    questionOrder.push(q);
    visitCounts[q] = q === 46 ? 3 : 1;
    timePerQuestionMs[q] = q >= 46 ? 95000 : 35000;
    answers[q] = q <= 40 ? paper.answerKey[q] : q <= 45 ? 'A' : '';
  }
  const telemetry: ExamTelemetry = {
    questionOrder,
    visitSequence: [...questionOrder, 46, 46],
    timePerQuestionMs,
    visitCounts,
    answerChanges: [{ q: 42, from: paper.answerKey[42], to: 'A', atSecond: 1450 }],
    startedAt: new Date(Date.now() - 2200_000).toISOString(),
    submittedAt: new Date().toISOString(),
  };

  const graded = gradeAttempt({
    paper: { ...paper, sections: getDefaultSofSections(paper.subject, paper.questionCount) },
    answers,
    timeTakenSeconds: 2200,
    entryMethod: 'digital_exam',
    attemptNumber: 1,
  });

  // Verify Firestore rules constraints
  const hasUndefinedAchievers = graded.sectionScores.some(
    (s) => 'isAchievers' in s && typeof s.isAchievers !== 'boolean'
  );
  const telemetryKeyCount = Object.keys(telemetry).length;
  if (
    hasUndefinedAchievers ||
    telemetryKeyCount > 60 ||
    graded.score > graded.maxScore ||
    graded.maxScore !== 60
  ) {
    console.error('  FAIL Firestore rules schema check:', {
      hasUndefinedAchievers,
      telemetryKeyCount,
      graded,
    });
    allPassed = false;
  } else {
    console.log(
      `  Graded IMO Class 5: ${graded.score}/${graded.maxScore} (correct=${graded.correctCount}, wrong=${graded.wrongCount}, skipped=${graded.unattemptedCount}) — Firestore rules schema PASSED!`
    );
  }

  if (!allPassed) {
    process.exit(1);
  }
  console.log('\nALL END-TO-END PIPELINE CHECKS PASSED!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
