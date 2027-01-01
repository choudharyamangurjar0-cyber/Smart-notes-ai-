import type { PracticePaper, QuizQuestion, StudySection } from '../services/geminiService';

export type HistoryMode = 1 | 2 | 3 | 4;

export interface ChatMessage {
  role: 'user' | 'model';
  content: string;
}

export interface HistoryInputs {
  topic: string;
  university: string;
  subject: string;
  subjectCode: string;
  years: string;
  course: string;
  marks: string;
  duration: string;
  timeAvailable: string;
  hasPapers: string;
  paperText: string;
  sections?: StudySection[];
}

export interface HistoryItem {
  id: string;
  mode: HistoryMode;
  requestKey: string;
  title: string;
  subtitle: string;
  inputs: HistoryInputs;
  notes: string;
  quizQuestions: QuizQuestion[];
  practicePaper: PracticePaper | null;
  chatMessages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

const DB_NAME = 'smart-notes-ai-history';
const DB_VERSION = 1;
const STORE_NAME = 'items';

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function simpleHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function buildRequestKey(mode: HistoryMode, inputs: HistoryInputs): string {
  if (mode === 1) {
    const sectionsSig = (inputs.sections || [])
      .filter((s) => s.enabled)
      .map((s) => `${s.id}:${normalize(s.title)}`)
      .join('|');
    return `m1::${normalize(inputs.topic || inputs.subject)}::${simpleHash(sectionsSig)}`;
  }
  if (mode === 2) {
    const paperSig = `${inputs.paperText.trim().length}:${simpleHash(normalize(inputs.paperText))}`;
    return `m2::${normalize(inputs.university)}::${normalize(inputs.subject)}::${normalize(inputs.subjectCode)}::${normalize(inputs.years)}::${paperSig}`;
  }
  if (mode === 3) {
    return `m3::${normalize(inputs.university)}::${normalize(inputs.course)}::${normalize(inputs.subject)}::${normalize(inputs.subjectCode)}::${normalize(inputs.years)}::${normalize(inputs.marks)}::${normalize(inputs.duration)}`;
  }
  return `m4::${normalize(inputs.university)}::${normalize(inputs.subject)}::${normalize(inputs.hasPapers)}::${normalize(inputs.timeAvailable)}`;
}

export function getHistoryModeLabel(mode: HistoryMode): string {
  switch (mode) {
    case 1:
      return 'Study Notes';
    case 2:
      return 'PYQ Analysis';
    case 3:
      return 'Mock Paper';
    case 4:
      return 'Revision Pack';
  }
}

export function buildHistoryMeta(mode: HistoryMode, inputs: HistoryInputs): { title: string; subtitle: string } {
  if (mode === 1) {
    return {
      title: inputs.topic.trim() || inputs.subject.trim() || 'Study Notes',
      subtitle: 'Mode 1 — Comprehensive Study Notes',
    };
  }
  if (mode === 2) {
    const parts = [inputs.university, inputs.subjectCode, inputs.years].filter((p) => p.trim());
    return {
      title: inputs.subject.trim() || 'PYQ Analysis Report',
      subtitle: parts.length > 0 ? parts.join(' • ') : 'Mode 2 — PYQ Analysis Report',
    };
  }
  if (mode === 3) {
    const parts = [inputs.university, inputs.course, inputs.marks ? `${inputs.marks} Marks` : ''].filter((p) => p.trim());
    return {
      title: inputs.subject.trim() || 'Mock Paper',
      subtitle: parts.length > 0 ? parts.join(' • ') : 'Mode 3 — Examination Simulator',
    };
  }
  const parts = [inputs.university, inputs.timeAvailable].filter((p) => p.trim());
  return {
    title: inputs.subject.trim() || 'Strategic Revision Pack',
    subtitle: parts.length > 0 ? parts.join(' • ') : 'Mode 4 — Strategic Revision Pack',
  };
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('requestKey', 'requestKey', { unique: false });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open history database.'));
  });
}

export async function saveHistoryItem(item: HistoryItem): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to save history item.'));
    };
  });
}

export async function updateHistoryItem(id: string, patch: Partial<HistoryItem>): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(id);

    getReq.onsuccess = () => {
      const existing = getReq.result as HistoryItem | undefined;
      if (!existing) {
        return;
      }
      const updated: HistoryItem = {
        ...existing,
        ...patch,
        id: existing.id,
        updatedAt: Date.now(),
      };
      store.put(updated);
    };

    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to update history item.'));
    };
  });
}

export async function getAllHistoryItems(): Promise<HistoryItem[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const items = (req.result as HistoryItem[]) || [];
      items.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error || new Error('Failed to load history items.'));
    tx.oncomplete = () => db.close();
  });
}

export async function findHistoryByRequestKey(requestKey: string): Promise<HistoryItem | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const index = tx.objectStore(STORE_NAME).index('requestKey');
    const req = index.getAll(requestKey);
    req.onsuccess = () => {
      const matches = (req.result as HistoryItem[]) || [];
      if (matches.length === 0) {
        resolve(undefined);
        return;
      }
      matches.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(matches[0]);
    };
    req.onerror = () => reject(req.error || new Error('Failed to search history.'));
    tx.oncomplete = () => db.close();
  });
}

function exactInputsMatch(mode: HistoryMode, a: HistoryInputs, b: HistoryInputs): boolean {
  if (mode === 1) {
    if (normalize(a.topic || a.subject) !== normalize(b.topic || b.subject)) return false;
    const secA = (a.sections || []).filter((s) => s.enabled);
    const secB = (b.sections || []).filter((s) => s.enabled);
    if (secA.length !== secB.length) return false;
    for (let i = 0; i < secA.length; i++) {
      if (secA[i].id !== secB[i].id || normalize(secA[i].title) !== normalize(secB[i].title)) {
        return false;
      }
    }
    return true;
  }
  if (mode === 2) {
    return (
      normalize(a.university) === normalize(b.university) &&
      normalize(a.subject) === normalize(b.subject) &&
      normalize(a.subjectCode) === normalize(b.subjectCode) &&
      normalize(a.years) === normalize(b.years) &&
      normalize(a.paperText) === normalize(b.paperText)
    );
  }
  if (mode === 3) {
    return (
      normalize(a.university) === normalize(b.university) &&
      normalize(a.course) === normalize(b.course) &&
      normalize(a.subject) === normalize(b.subject) &&
      normalize(a.subjectCode) === normalize(b.subjectCode) &&
      normalize(a.years) === normalize(b.years) &&
      normalize(a.marks) === normalize(b.marks) &&
      normalize(a.duration) === normalize(b.duration)
    );
  }
  return (
    normalize(a.university) === normalize(b.university) &&
    normalize(a.subject) === normalize(b.subject) &&
    normalize(a.hasPapers) === normalize(b.hasPapers) &&
    normalize(a.timeAvailable) === normalize(b.timeAvailable)
  );
}

export async function findHistoryMatch(mode: HistoryMode, inputs: HistoryInputs): Promise<HistoryItem | undefined> {
  const requestKey = buildRequestKey(mode, inputs);
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const index = tx.objectStore(STORE_NAME).index('requestKey');
    const req = index.getAll(requestKey);
    req.onsuccess = () => {
      const candidates = ((req.result as HistoryItem[]) || []).filter(
        (item) =>
          item.mode === mode &&
          typeof item.notes === 'string' &&
          item.notes.trim().length > 0 &&
          exactInputsMatch(mode, item.inputs, inputs)
      );
      if (candidates.length === 0) {
        resolve(undefined);
        return;
      }
      candidates.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(candidates[0]);
    };
    req.onerror = () => reject(req.error || new Error('Failed to search history.'));
    tx.oncomplete = () => db.close();
  });
}

export async function deleteHistoryItem(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to delete history item.'));
    };
  });
}
