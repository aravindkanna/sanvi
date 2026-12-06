import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cloud,
  Delete,
  GraduationCap,
  HelpCircle,
  Shield,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import {
  signInParentEmail,
  signInParentWithGoogle,
  signInStudentWithCode,
  signUpParentEmail,
} from '../lib/cloudStore';
import type { AppSettings, CloudStudentSession, UserRole } from '../types/olympiad';
import { HowToUseModal } from './HowToUseModal';
import { OllieOwl } from './OllieOwl';
import { PinGate } from './PinGate';

interface CloudAuthGateProps {
  settings: AppSettings;
  onLocalUnlock: (role: UserRole) => void;
  onCloudParentUnlock: () => void;
  onCloudStudentUnlock: (session: CloudStudentSession) => void;
}

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLEAR', '0', 'BACK'];

function getInitialCodeFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    if (code) return code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  } catch {
    // ignore
  }
  return '';
}

function getInitialRoleFromUrl(): 'student' | 'parent' {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('role') === 'parent') return 'parent';
  } catch {
    // ignore
  }
  return 'student';
}

export const CloudAuthGate: React.FC<CloudAuthGateProps> = ({
  settings,
  onLocalUnlock,
  onCloudParentUnlock,
  onCloudStudentUnlock,
}) => {
  const initialUrlCode = getInitialCodeFromUrl();
  const [mode, setMode] = useState<'student' | 'parent' | 'offline'>(getInitialRoleFromUrl);
  const [showGuide, setShowGuide] = useState(false);

  // Student cloud login
  const [familyCode, setFamilyCode] = useState(initialUrlCode);
  const [editingCode, setEditingCode] = useState(!initialUrlCode);
  const [studentPin, setStudentPin] = useState('');

  // Parent email/pass collapsible fallback
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Keyboard support for Student 4-digit PIN when code is ready
  useEffect(() => {
    if (mode !== 'student' || showGuide || editingCode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (/^[0-9]$/.test(e.key) && studentPin.length < 6) {
        setStudentPin((p) => p + e.key);
        setError('');
      } else if (e.key === 'Backspace') {
        setStudentPin((p) => p.slice(0, -1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, showGuide, editingCode, studentPin.length]);

  if (mode === 'offline') {
    return (
      <div>
        <div className="fixed top-4 left-4 z-40">
          <button
            type="button"
            onClick={() => setMode('student')}
            className="btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-white border-2 border-indigo-200 border-b-4 text-xs font-bold text-indigo-700 cursor-pointer"
          >
            <Cloud className="w-4 h-4" />
            Back to Family Sign In
          </button>
        </div>
        <PinGate settings={settings} onUnlock={onLocalUnlock} />
      </div>
    );
  }

  const handleStudentSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!familyCode.trim()) {
      setError('Ask your parent for your Family Code (like MAYA-4821).');
      setEditingCode(true);
      return;
    }
    if (studentPin.length < 4) {
      setError('Tap your 4-digit Student PIN to continue!');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const session = await signInStudentWithCode(familyCode, studentPin);
      onCloudStudentUnlock(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
      setStudentPin('');
    } finally {
      setBusy(false);
    }
  };

  const handleKeypadTap = (key: string) => {
    setError('');
    if (key === 'CLEAR') {
      setStudentPin('');
    } else if (key === 'BACK') {
      setStudentPin((p) => p.slice(0, -1));
    } else if (studentPin.length < 6) {
      setStudentPin((p) => p + key);
    }
  };

  const handleGoogleParent = async () => {
    setError('');
    setBusy(true);
    try {
      await signInParentWithGoogle();
      onCloudParentUnlock();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google Sign-In popup was blocked. Try Email & Password below.'
      );
      setShowEmailForm(true);
    } finally {
      setBusy(false);
    }
  };

  const handleEmailParent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (isSignUp) {
        await signUpParentEmail(email, password);
      } else {
        await signInParentEmail(email, password);
      }
      onCloudParentUnlock();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-white border-2 border-indigo-100 shadow-xl p-6 sm:p-8 space-y-5">
        {/* Friendly Mascot Header + Quick Guide CTA */}
        <div className="flex flex-col items-center text-center gap-2">
          <div className="animate-float">
            <OllieOwl mood={error ? 'encourage' : 'wave'} size={84} />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-xs font-bold text-indigo-700">
            <Sparkles className="w-3.5 h-3.5" />
            Olympiad Prep Studio
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Ready for Your Quest?</h1>
          <button
            type="button"
            onClick={() => setShowGuide(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            First time? How it works (30 sec)
          </button>
        </div>

        {/* Clear 2-Role Switcher */}
        <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-slate-100">
          <button
            type="button"
            onClick={() => {
              setMode('student');
              setError('');
            }}
            className={`py-3 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
              mode === 'student'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            I&apos;m a Student
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('parent');
              setError('');
            }}
            className={`py-3 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
              mode === 'parent'
                ? 'bg-violet-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Shield className="w-4 h-4" />
            I&apos;m a Parent
          </button>
        </div>

        {error && (
          <div className="rounded-2xl bg-rose-50 border-2 border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-700 text-center">
            {error}
          </div>
        )}

        {mode === 'student' ? (
          <form onSubmit={(e) => void handleStudentSubmit(e)} className="space-y-4">
            {/* Step 1: Family Code (Auto-filled via Magic Link or easy input) */}
            {!editingCode && familyCode ? (
              <div className="rounded-2xl bg-indigo-50 border-2 border-indigo-200 px-4 py-3 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-bold text-indigo-600 uppercase">
                    Family Code Ready
                  </div>
                  <div className="font-mono-tabular text-base font-bold text-indigo-950 tracking-wider">
                    {familyCode}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingCode(true)}
                  className="text-xs font-bold text-indigo-700 underline cursor-pointer"
                >
                  Change
                </button>
              </div>
            ) : (
              <label className="block space-y-1 text-xs font-bold text-slate-600">
                1. Your Family Code
                <input
                  type="text"
                  required
                  placeholder="e.g. MAYA-4821"
                  value={familyCode}
                  onChange={(e) => setFamilyCode(e.target.value.toUpperCase())}
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 font-mono-tabular text-base font-bold uppercase tracking-wider text-slate-900 focus:border-indigo-500 outline-none"
                />
              </label>
            )}

            {/* Step 2: Kid-Friendly Visual PIN Dots + Touch Keypad */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                <span>2. Tap Your 4-Digit Secret PIN</span>
                <span className="font-mono-tabular text-indigo-600">
                  {studentPin.length}/4 digits
                </span>
              </div>

              <div className="flex items-center justify-center gap-3 py-1">
                {[0, 1, 2, 3].map((idx) => {
                  const filled = idx < studentPin.length;
                  return (
                    <div
                      key={idx}
                      className={`w-12 h-12 rounded-2xl border-2 flex items-center justify-center text-xl font-bold transition-all ${
                        filled
                          ? 'bg-indigo-600 border-indigo-700 text-white scale-105 shadow-sm'
                          : 'bg-slate-50 border-slate-200 text-slate-300'
                      }`}
                    >
                      {filled ? '★' : '•'}
                    </div>
                  );
                })}
              </div>

              {/* Big Kid-Friendly 0-9 Touch Keypad */}
              <div className="grid grid-cols-3 gap-2">
                {KEYPAD_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleKeypadTap(key)}
                    className={`btn-3d h-12 rounded-2xl border-2 border-b-4 font-display text-lg font-bold flex items-center justify-center cursor-pointer transition-all ${
                      key === 'CLEAR' || key === 'BACK'
                        ? 'bg-slate-100 border-slate-200 text-slate-600 text-xs hover:bg-slate-200'
                        : 'bg-white border-indigo-100 text-slate-800 hover:bg-indigo-50 hover:border-indigo-300'
                    }`}
                  >
                    {key === 'BACK' ? <Delete className="w-5 h-5" /> : key}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || !familyCode.trim() || studentPin.length < 4}
              className="btn-3d w-full py-3.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-base font-bold hover:bg-indigo-700 cursor-pointer disabled:opacity-45"
            >
              {busy ? 'Opening Exam Hall…' : 'Enter My Quests →'}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <p className="text-xs sm:text-sm text-slate-600 text-center leading-relaxed">
              Sign in as a parent to add practice papers, set up your child&apos;s iPad code, and
              check their timing &amp; scores.
            </p>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGoogleParent()}
              className="btn-3d w-full py-3.5 rounded-2xl bg-white border-2 border-slate-200 border-b-4 hover:bg-slate-50 text-sm font-bold text-slate-800 flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
            >
              <svg width="18" height="18" viewBox="0 0 48 48">
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              {busy ? 'Signing in…' : 'Continue with Google'}
            </button>

            <button
              type="button"
              onClick={() => setShowEmailForm((v) => !v)}
              className="w-full inline-flex items-center justify-center gap-1 text-xs font-bold text-slate-500 hover:text-violet-700 cursor-pointer"
            >
              Or use Email &amp; Password
              {showEmailForm ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {showEmailForm && (
              <form
                onSubmit={(e) => void handleEmailParent(e)}
                className="space-y-2.5 rounded-2xl bg-slate-50 border border-slate-200 p-3.5"
              >
                <input
                  type="email"
                  required
                  placeholder="Parent email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-slate-200 text-sm text-slate-900 outline-none focus:border-violet-500"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Password (min 6 characters)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-slate-200 text-sm text-slate-900 outline-none focus:border-violet-500"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-3d w-full py-2.5 rounded-2xl bg-violet-600 border-b-4 border-violet-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSignUp ? 'Create Parent Account' : 'Sign In with Email'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsSignUp((v) => !v)}
                  className="w-full text-xs font-bold text-violet-700 hover:underline cursor-pointer pt-1"
                >
                  {isSignUp ? 'Already have an account? Sign In' : 'New parent? Create a free account'}
                </button>
              </form>
            )}
          </div>
        )}

        {/* Subtle Secondary Offline Mode Link */}
        <div className="pt-3 border-t border-slate-100 text-center">
          <button
            type="button"
            onClick={() => setMode('offline')}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-400 hover:text-indigo-600 cursor-pointer"
          >
            <WifiOff className="w-3.5 h-3.5" />
            Practice offline on this device only (Printable OMR mode)
          </button>
        </div>
      </div>

      <HowToUseModal
        open={showGuide}
        defaultAudience={mode === 'parent' ? 'parent' : 'student'}
        onClose={() => setShowGuide(false)}
      />
    </div>
  );
};
