import React, { useState } from 'react';
import { Cloud, GraduationCap, Shield, Sparkles, WifiOff } from 'lucide-react';
import {
  signInParentEmail,
  signInParentWithGoogle,
  signInStudentWithCode,
  signUpParentEmail,
} from '../lib/cloudStore';
import type { AppSettings, CloudStudentSession, UserRole } from '../types/olympiad';
import { OllieOwl } from './OllieOwl';
import { PinGate } from './PinGate';

interface CloudAuthGateProps {
  settings: AppSettings;
  onLocalUnlock: (role: UserRole) => void;
  onCloudParentUnlock: () => void;
  onCloudStudentUnlock: (session: CloudStudentSession) => void;
}

export const CloudAuthGate: React.FC<CloudAuthGateProps> = ({
  settings,
  onLocalUnlock,
  onCloudParentUnlock,
  onCloudStudentUnlock,
}) => {
  const [mode, setMode] = useState<'student' | 'parent' | 'offline'>('student');

  // Student cloud login
  const [familyCode, setFamilyCode] = useState('');
  const [studentPin, setStudentPin] = useState('');

  // Parent email/pass fallback
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
            Back to Cloud Family Login
          </button>
        </div>
        <PinGate settings={settings} onUnlock={onLocalUnlock} />
      </div>
    );
  }

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const session = await signInStudentWithCode(familyCode, studentPin);
      onCloudStudentUnlock(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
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
          : 'Google Sign-In popup failed. Try Email/Password below.'
      );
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
        <div className="flex flex-col items-center text-center gap-2">
          <div className="animate-float">
            <OllieOwl mood={error ? 'encourage' : 'wave'} size={88} />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-xs font-bold text-indigo-700">
            <Sparkles className="w-3.5 h-3.5" />
            Olympiad Prep Studio · Cloud Family Sync
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Welcome to Exam Hall!</h1>
        </div>

        {/* Role Switcher */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100">
          <button
            type="button"
            onClick={() => {
              setMode('student');
              setError('');
            }}
            className={`py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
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
            className={`py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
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
          <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-700 text-center">
            {error}
          </div>
        )}

        {mode === 'student' ? (
          <form onSubmit={(e) => void handleStudentSubmit(e)} className="space-y-3.5">
            <p className="text-xs text-slate-500 text-center">
              Enter the Family Code &amp; 4-digit PIN your parent gave you!
            </p>
            <label className="block space-y-1 text-xs font-bold text-slate-600">
              Family Code
              <input
                type="text"
                required
                placeholder="e.g. SANVI-4821"
                value={familyCode}
                onChange={(e) => setFamilyCode(e.target.value.toUpperCase())}
                className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 font-mono-tabular text-base font-bold uppercase tracking-wider text-slate-900 focus:border-indigo-500 outline-none"
              />
            </label>
            <label className="block space-y-1 text-xs font-bold text-slate-600">
              4-Digit Student PIN
              <input
                type="password"
                inputMode="numeric"
                required
                maxLength={6}
                placeholder="••••"
                value={studentPin}
                onChange={(e) => setStudentPin(e.target.value.replace(/\D/g, ''))}
                className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 font-mono-tabular text-lg tracking-widest text-slate-900 focus:border-indigo-500 outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="btn-3d w-full py-3.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-sm font-bold hover:bg-indigo-700 cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Entering Exam Hall…' : 'Enter My Quests →'}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-slate-500 text-center">
              Sign in to scan physical workbook photos, assign tests to your child&apos;s iPad, and view live timing &amp; solving-order telemetry.
            </p>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGoogleParent()}
              className="btn-3d w-full py-3 rounded-2xl bg-white border-2 border-slate-200 border-b-4 hover:bg-slate-50 text-sm font-bold text-slate-800 flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
            >
              <svg width="18" height="18" viewBox="0 0 48 48">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
              Continue with Google
            </button>

            <div className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
              <span className="flex-1 h-px bg-slate-200" />
              OR EMAIL &amp; PASSWORD
              <span className="flex-1 h-px bg-slate-200" />
            </div>

            <form onSubmit={(e) => void handleEmailParent(e)} className="space-y-2.5">
              <input
                type="email"
                required
                placeholder="Parent email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm text-slate-900 outline-none focus:border-violet-500"
              />
              <input
                type="password"
                required
                minLength={6}
                placeholder="Password (min 6 characters)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm text-slate-900 outline-none focus:border-violet-500"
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
          </div>
        )}

        {/* Quick Local Offline Fallback */}
        <div className="pt-3 border-t border-slate-100 text-center">
          <button
            type="button"
            onClick={() => setMode('offline')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-indigo-600 cursor-pointer"
          >
            <WifiOff className="w-3.5 h-3.5" />
            Quick Offline Practice (Local PIN 2025 / 9999)
          </button>
        </div>
      </div>
    </div>
  );
};

