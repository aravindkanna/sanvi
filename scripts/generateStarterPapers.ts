import fs from 'node:fs';
import path from 'node:path';
import { getDefaultSofSections, getMaxMarks } from '../src/constants/sofSchemes';
import type { OptionChoice, PaperRecord, SubjectCode } from '../src/types/olympiad';
import { buildOlympiadPdf, type StarterQuestion } from './pdfBuilder';
import { IMO_CLASS_5_QUESTIONS } from './starterContent/imoClass5';
import { IMO_CLASS_6_QUESTIONS } from './starterContent/imoClass6';
import { NSO_CLASS_5_QUESTIONS } from './starterContent/nsoClass5';
import { NSO_CLASS_6_QUESTIONS } from './starterContent/nsoClass6';

interface StarterSpec {
  id: string;
  filename: string;
  title: string;
  subtitle: string;
  subject: SubjectCode;
  classLevel: number;
  year: string;
  questions: StarterQuestion[];
}

const SPECS: StarterSpec[] = [
  {
    id: 'starter-imo-c5-mock1',
    filename: 'imo-class-5-starter-mock-1.pdf',
    title: 'SOF IMO Class 5 - Starter Practice Mock #1',
    subtitle: 'Original 50-Question Exam-Hall Practice Booklet (Class 5 Mathematics Olympiad)',
    subject: 'IMO',
    classLevel: 5,
    year: '2026 Starter',
    questions: IMO_CLASS_5_QUESTIONS,
  },
  {
    id: 'starter-imo-c6-mock1',
    filename: 'imo-class-6-starter-mock-1.pdf',
    title: 'SOF IMO Class 6 - Starter Practice Mock #1',
    subtitle: 'Original 50-Question Exam-Hall Practice Booklet (Class 6 Mathematics Olympiad)',
    subject: 'IMO',
    classLevel: 6,
    year: '2026 Starter',
    questions: IMO_CLASS_6_QUESTIONS,
  },
  {
    id: 'starter-nso-c5-mock1',
    filename: 'nso-class-5-starter-mock-1.pdf',
    title: 'SOF NSO Class 5 - Starter Practice Mock #1',
    subtitle: 'Original 50-Question Exam-Hall Practice Booklet (Class 5 Science Olympiad)',
    subject: 'NSO',
    classLevel: 5,
    year: '2026 Starter',
    questions: NSO_CLASS_5_QUESTIONS,
  },
  {
    id: 'starter-nso-c6-mock1',
    filename: 'nso-class-6-starter-mock-1.pdf',
    title: 'SOF NSO Class 6 - Starter Practice Mock #1',
    subtitle: 'Original 50-Question Exam-Hall Practice Booklet (Class 6 Science Olympiad)',
    subject: 'NSO',
    classLevel: 6,
    year: '2026 Starter',
    questions: NSO_CLASS_6_QUESTIONS,
  },
];

const outDir = path.resolve(process.cwd(), 'public/starter');
fs.mkdirSync(outDir, { recursive: true });

const manifest: PaperRecord[] = [];

for (const spec of SPECS) {
  if (spec.questions.length !== 50) {
    throw new Error(`${spec.id} expected 50 questions, got ${spec.questions.length}`);
  }

  const sections = getDefaultSofSections(spec.subject, 50);
  const maxMarks = getMaxMarks(sections);
  const pdfBuffer = buildOlympiadPdf({
    title: spec.title,
    subtitle: spec.subtitle,
    durationMinutes: 60,
    maxMarks,
    sections,
    questions: spec.questions,
  });

  if (!pdfBuffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
    throw new Error(`Invalid PDF header generated for ${spec.id}`);
  }

  const pdfPath = path.join(outDir, spec.filename);
  fs.writeFileSync(pdfPath, pdfBuffer);

  const answerKey: Record<number, OptionChoice> = {};
  const explanations: Record<number, string> = {};
  for (const item of spec.questions) {
    answerKey[item.q] = item.answer;
    explanations[item.q] = item.explanation;
  }

  manifest.push({
    id: spec.id,
    title: spec.title,
    subject: spec.subject,
    classLevel: spec.classLevel,
    year: spec.year,
    level: 'Practice',
    questionCount: 50,
    durationMinutes: 60,
    sections,
    answerKey,
    explanations,
    questions: spec.questions.map((item) => ({
      q: item.q,
      prompt: item.prompt,
      options: item.options,
    })),
    staticPdfUrl: `starter/${spec.filename}`,
    sourceNote: 'Built-in original Olympiad Prep Studio practice mock (100% verified solutions).',
    isStarter: true,
    createdAt: '2026-12-05T00:00:00.000Z',
  });

  console.log(`Generated ${spec.filename} (${(pdfBuffer.length / 1024).toFixed(1)} KB, 50Q, ${maxMarks} marks)`);
}

fs.writeFileSync(
  path.join(outDir, 'manifest.json'),
  JSON.stringify(manifest, null, 2),
  'utf8'
);
console.log(`Wrote public/starter/manifest.json with ${manifest.length} starter papers.`);

