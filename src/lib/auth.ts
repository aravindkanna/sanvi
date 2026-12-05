import type { AppSettings, UserRole } from '../types/olympiad';

const SESSION_KEY = 'sanvi_olympiad_session_v1';
const SALT = 'olympiad-prep-studio-sanvi-v1::';

export const DEFAULT_STUDENT_PIN = '2025';
export const DEFAULT_ADMIN_PIN = '9999';

interface StoredSession {
  role: UserRole;
  expiresAt: number;
}

/** Deterministic SHA-256 hex digest using Web Crypto API */
export async function hashPin(pin: string): Promise<string> {
  const data = new TextEncoder().encode(SALT + pin.trim());
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Constant-time string comparison */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyPin(
  pin: string,
  settings: AppSettings
): Promise<UserRole | null> {
  const candidate = await hashPin(pin);
  if (constantTimeEqual(candidate, settings.adminPinHash)) {
    return 'admin';
  }
  if (constantTimeEqual(candidate, settings.studentPinHash)) {
    return 'student';
  }
  return null;
}

export function saveSession(role: UserRole): void {
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const session: StoredSession = {
    role,
    expiresAt: Date.now() + thirtyDaysMs,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function loadSession(): UserRole | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed.expiresAt || Date.now() > parsed.expiresAt) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return parsed.role === 'admin' || parsed.role === 'student'
      ? parsed.role
      : null;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

