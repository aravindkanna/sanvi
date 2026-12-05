import type {
  AppSettings,
  AttemptRecord,
  PaperRecord,
  StudyPackBundle,
  StudyPackPaperEntry,
} from '../types/olympiad';
import { DEFAULT_ADMIN_PIN, DEFAULT_STUDENT_PIN, hashPin } from './auth';

const DB_NAME = 'olympiad_prep_sanvi_db';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('papers')) {
        db.createObjectStore('papers', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('pdfBlobs')) {
        db.createObjectStore('pdfBlobs', { keyPath: 'paperId' });
      }
      if (!db.objectStoreNames.contains('attempts')) {
        db.createObjectStore('attempts', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function reqPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function getSettings(): Promise<AppSettings> {
  const db = await openDb();
  const tx = db.transaction('settings', 'readonly');
  const row = await reqPromise<{ key: string; value: AppSettings } | undefined>(
    tx.objectStore('settings').get('app')
  );
  if (row?.value) return row.value;

  const initial: AppSettings = {
    studentName: 'Champion',
    studentPinHash: await hashPin(DEFAULT_STUDENT_PIN),
    adminPinHash: await hashPin(DEFAULT_ADMIN_PIN),
    usingDefaultPins: true,
    preferredClass: 'ALL',
  };
  await saveSettings(initial);
  return initial;
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await openDb();
  const tx = db.transaction('settings', 'readwrite');
  tx.objectStore('settings').put({ key: 'app', value: settings });
  await txDone(tx);
}

export async function listPapers(): Promise<PaperRecord[]> {
  const db = await openDb();
  const tx = db.transaction('papers', 'readonly');
  const rows = await reqPromise<PaperRecord[]>(tx.objectStore('papers').getAll());
  return rows.sort((a, b) => {
    if (a.classLevel !== b.classLevel) return a.classLevel - b.classLevel;
    return a.title.localeCompare(b.title);
  });
}

export async function savePaper(paper: PaperRecord, pdfBytes?: ArrayBuffer): Promise<void> {
  const db = await openDb();
  const stores = pdfBytes ? ['papers', 'pdfBlobs'] : ['papers'];
  const tx = db.transaction(stores, 'readwrite');
  tx.objectStore('papers').put(paper);
  if (pdfBytes) {
    tx.objectStore('pdfBlobs').put({ paperId: paper.id, data: pdfBytes });
  }
  await txDone(tx);
}

export async function deletePaper(paperId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(['papers', 'pdfBlobs', 'attempts'], 'readwrite');
  tx.objectStore('papers').delete(paperId);
  tx.objectStore('pdfBlobs').delete(paperId);
  const allAttempts = await reqPromise<AttemptRecord[]>(tx.objectStore('attempts').getAll());
  for (const att of allAttempts) {
    if (att.paperId === paperId) {
      tx.objectStore('attempts').delete(att.id);
    }
  }
  await txDone(tx);
}

export async function getPaperPdfBytes(paper: PaperRecord): Promise<ArrayBuffer> {
  if (paper.hasLocalPdf) {
    const db = await openDb();
    const tx = db.transaction('pdfBlobs', 'readonly');
    const row = await reqPromise<{ paperId: string; data: ArrayBuffer } | undefined>(
      tx.objectStore('pdfBlobs').get(paper.id)
    );
    if (row?.data) return row.data;
  }
  if (paper.staticPdfUrl) {
    const res = await fetch(paper.staticPdfUrl);
    if (!res.ok) throw new Error(`Failed to fetch PDF (${res.status})`);
    return res.arrayBuffer();
  }
  throw new Error('No PDF attached to this paper yet.');
}

export async function listAttempts(): Promise<AttemptRecord[]> {
  const db = await openDb();
  const tx = db.transaction('attempts', 'readonly');
  const rows = await reqPromise<AttemptRecord[]>(tx.objectStore('attempts').getAll());
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveAttempt(attempt: AttemptRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction('attempts', 'readwrite');
  tx.objectStore('attempts').put(attempt);
  await txDone(tx);
}

export async function deleteAttempt(attemptId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction('attempts', 'readwrite');
  tx.objectStore('attempts').delete(attemptId);
  await txDone(tx);
}

/**
 * Hydrates built-in starter papers from public/starter/manifest.json on first load
 * (or adds any newly shipped starter papers without overwriting custom edits).
 */
export async function ensureStarterPapersSeeded(): Promise<void> {
  try {
    const base = import.meta.env.BASE_URL || '/';
    const res = await fetch(`${base}starter/manifest.json?t=${Date.now()}`);
    if (!res.ok) return;
    const starters = (await res.json()) as PaperRecord[];
    const existing = await listPapers();
    const existingMap = new Map(existing.map((p) => [p.id, p]));

    for (const st of starters) {
      const prev = existingMap.get(st.id);
      if (!prev) {
        await savePaper({
          ...st,
          staticPdfUrl: st.staticPdfUrl
            ? `${base}${st.staticPdfUrl.replace(/^\/+/, '')}`
            : undefined,
          isStarter: true,
        });
      } else if ((!prev.questions || prev.questions.length === 0) && st.questions?.length) {
        await savePaper({
          ...prev,
          questions: st.questions,
        });
      }
    }
  } catch (err) {
    console.warn('Starter seed check skipped:', err);
  }
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function exportStudyPack(includeAttempts = true): Promise<StudyPackBundle> {
  const [settings, papers, attempts] = await Promise.all([
    getSettings(),
    listPapers(),
    includeAttempts ? listAttempts() : Promise.resolve([]),
  ]);

  const entries: StudyPackPaperEntry[] = [];
  for (const paper of papers) {
    if (paper.isStarter && !paper.hasLocalPdf) {
      entries.push({ paper });
    } else if (paper.hasLocalPdf) {
      const bytes = await getPaperPdfBytes(paper);
      entries.push({ paper, pdfBase64: arrayBufferToBase64(bytes) });
    } else {
      entries.push({ paper });
    }
  }

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    studentName: settings.studentName,
    papers: entries,
    attempts,
  };
}

export async function importStudyPack(
  bundle: StudyPackBundle
): Promise<{ papersImported: number; attemptsImported: number }> {
  if (!bundle || bundle.version !== 1 || !Array.isArray(bundle.papers)) {
    throw new Error('Invalid Study Pack file format.');
  }

  let papersImported = 0;
  for (const entry of bundle.papers) {
    const bytes = entry.pdfBase64 ? base64ToArrayBuffer(entry.pdfBase64) : undefined;
    await savePaper(entry.paper, bytes);
    papersImported++;
  }

  let attemptsImported = 0;
  const existingAttempts = await listAttempts();
  const existingIds = new Set(existingAttempts.map((a) => a.id));
  for (const att of bundle.attempts || []) {
    if (!existingIds.has(att.id)) {
      await saveAttempt(att);
      attemptsImported++;
    }
  }

  return { papersImported, attemptsImported };
}

