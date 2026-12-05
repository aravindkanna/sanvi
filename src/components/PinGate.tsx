import React, { useEffect, useState } from 'react';
import { Delete, Lock, Sparkles } from 'lucide-react';
import { DEFAULT_ADMIN_PIN, DEFAULT_STUDENT_PIN, verifyPin } from '../lib/auth';
import type { AppSettings, UserRole } from '../types/olympiad';
import { OllieOwl } from './OllieOwl';

interface PinGateProps {
  settings: AppSettings;
  onUnlock: (role: UserRole) => void;
}

export const PinGate: React.FC<PinGateProps> = ({ settings, onUnlock }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const submitPin = async (candidate: string) => {
    if (candidate.length < 4 || checking) return;
    setChecking(true);
    setError('');
    try {
      const role = await verifyPin(candidate, settings);
      if (role) {
        onUnlock(role);
      } else {
        setError('Oops! That PIN did not match. Try again!');
        setPin('');
      }
    } finally {
      setChecking(false);
    }
  };

  const appendDigit = (digit: string) => {
    if (pin.length >= 6 || checking) return;
    const next = pin + digit;
    setPin(next);
    setError('');
    if (next.length === 4) {
      void submitPin(next);
    }
  };

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
    setError('');
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Enter' && pin.length >= 4) {
        void submitPin(pin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-white border-2 border-indigo-100 shadow-xl p-6 sm:p-8 text-center space-y-5">
        <div className="flex flex-col items-center gap-2">
          <div className="animate-float">
            <OllieOwl mood={error ? 'encourage' : 'wave'} size={94} />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-xs font-bold text-indigo-700">
            <Sparkles className="w-3.5 h-3.5" />
            Olympiad Prep Studio
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Hi {settings.studentName}! Ready to practice?
          </h1>
          <p className="text-sm text-slate-500">
            Enter your secret 4-digit PIN (or Parent PIN) to enter the exam hall.
          </p>
        </div>

        {/* PIN Dots */}
        <div className="flex items-center justify-center gap-3 py-1">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`w-12 h-12 rounded-2xl border-2 flex items-center justify-center text-xl font-bold transition-all ${
                pin.length > idx
                  ? 'border-indigo-500 bg-indigo-50 text-indigo-700 scale-105'
                  : 'border-slate-200 bg-slate-50 text-slate-300'
              }`}
            >
              {pin.length > idx ? '●' : '○'}
            </div>
          ))}
        </div>

        {error && (
          <div className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-2xl py-2 px-3">
            {error}
          </div>
        )}

        {/* Touch-friendly 0-9 Keypad */}
        <div className="grid grid-cols-3 gap-2.5 max-w-[270px] mx-auto">
          {digits.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => appendDigit(d)}
              className="btn-3d h-14 rounded-2xl bg-slate-50 hover:bg-indigo-50 border-2 border-slate-200 border-b-4 text-xl font-bold text-slate-800 cursor-pointer"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setPin('');
              setError('');
            }}
            className="btn-3d h-14 rounded-2xl bg-slate-100 hover:bg-slate-200 border-2 border-slate-200 border-b-4 text-xs font-bold text-slate-600 cursor-pointer"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => appendDigit('0')}
            className="btn-3d h-14 rounded-2xl bg-slate-50 hover:bg-indigo-50 border-2 border-slate-200 border-b-4 text-xl font-bold text-slate-800 cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Backspace"
            className="btn-3d h-14 rounded-2xl bg-slate-100 hover:bg-slate-200 border-2 border-slate-200 border-b-4 flex items-center justify-center text-slate-700 cursor-pointer"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        {settings.usingDefaultPins && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800 flex items-center justify-center gap-2">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>
              Starter PINs: Student <strong className="font-mono-tabular">{DEFAULT_STUDENT_PIN}</strong> · Parent{' '}
              <strong className="font-mono-tabular">{DEFAULT_ADMIN_PIN}</strong> (change anytime in Parent Portal)
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

