import React, { useState } from 'react';
import { Check, Copy, Link2, Plus, QrCode, Trash2, Users } from 'lucide-react';
import type { StudentProfile } from '../types/olympiad';
import { QrCodeModal } from './QrCodeModal';

interface ParentKidsTabProps {
  students: StudentProfile[];
  onAddStudent: (params: { name: string; classLevel: number; pin: string }) => Promise<void>;
  onRequestDeleteStudent: (student: StudentProfile) => void;
}

export const ParentKidsTab: React.FC<ParentKidsTabProps> = ({
  students,
  onAddStudent,
  onRequestDeleteStudent,
}) => {
  const [kidName, setKidName] = useState('');
  const [kidClass, setKidClass] = useState(5);
  const [kidPin, setKidPin] = useState('2025');
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qrStudent, setQrStudent] = useState<StudentProfile | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onAddStudent({ name: kidName, classLevel: kidClass, pin: kidPin });
      setKidName('');
    } finally {
      setSaving(false);
    }
  };

  const getMagicLink = (code: string) => {
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    return `${baseUrl}?code=${encodeURIComponent(code)}`;
  };

  const handleCopyInvite = async (stu: StudentProfile) => {
    const link = getMagicLink(stu.accessCodeDisplay);
    const msg = `Open your Olympiad Exam Hall: ${link}\n(Family Code: ${stu.accessCodeDisplay} — ask parent for your 4-digit PIN!)`;
    await navigator.clipboard.writeText(msg).catch(() => {});
    setCopiedId(stu.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  return (
    <section className="space-y-5">
      {/* Existing Children Shown Clearly First when available */}
      {students.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" />
            Your Children&apos;s iPad Login Codes ({students.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {students.map((stu) => (
              <div
                key={stu.id}
                className="rounded-3xl bg-white border-2 border-indigo-100 p-5 space-y-3 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-lg font-bold text-slate-900">
                      {stu.name}{' '}
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                        Class {stu.classLevel}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Family Code:{' '}
                      <strong className="font-mono-tabular text-indigo-700 text-sm tracking-wider">
                        {stu.accessCodeDisplay}
                      </strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRequestDeleteStudent(stu)}
                    className="p-2 rounded-xl border border-rose-200 text-rose-500 hover:bg-rose-50 cursor-pointer"
                    title="Remove student"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setQrStudent(stu)}
                    className="btn-3d inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-violet-600 border-b-4 border-violet-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    Show iPad QR
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite(stu)}
                    className="btn-3d flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs font-bold cursor-pointer"
                  >
                    {copiedId === stu.id ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Link Copied!
                      </>
                    ) : (
                      <>
                        <Link2 className="w-3.5 h-3.5" />
                        Copy iPad Link
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(stu.accessCodeDisplay).catch(() => {});
                      setCopiedId(`${stu.id}-code`);
                      setTimeout(() => setCopiedId(null), 2000);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedId === `${stu.id}-code` ? 'Copied!' : 'Code'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Clean Add Child Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-3xl bg-white border-2 border-indigo-100 p-5 sm:p-6 space-y-4"
      >
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {students.length === 0
              ? 'Add Your Child (No Email Needed!)'
              : 'Add Another Child Profile'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Kids sign in with a short Family Code + 4-digit PIN—zero email or password required.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1 text-xs font-bold text-slate-600">
            Child&apos;s Name
            <input
              type="text"
              required
              placeholder="e.g., Maya or Aarav"
              value={kidName}
              onChange={(e) => setKidName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm text-slate-900 outline-none focus:border-indigo-500"
            />
          </label>
          <label className="space-y-1 text-xs font-bold text-slate-600">
            Class
            <select
              value={kidClass}
              onChange={(e) => setKidClass(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm bg-white"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((c) => (
                <option key={c} value={c}>
                  Class {c}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-bold text-slate-600">
            4-Digit Secret PIN
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={kidPin}
              onChange={(e) => setKidPin(e.target.value.replace(/\D/g, ''))}
              className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 font-mono-tabular text-sm"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="btn-3d inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          {saving ? 'Creating Profile…' : 'Create iPad Login Code'}
        </button>
      </form>

      <QrCodeModal
        open={Boolean(qrStudent)}
        title={`${qrStudent?.name || 'Student'}'s iPad Login QR`}
        subtitle="Point the iPad or tablet camera at this QR code. Their Family Code fills in automatically—they only tap their 4-digit PIN!"
        url={qrStudent ? getMagicLink(qrStudent.accessCodeDisplay) : ''}
        badgeText={qrStudent ? `Code: ${qrStudent.accessCodeDisplay}` : undefined}
        helperTip="For safety, the 4-digit PIN is never stored in the QR code."
        onClose={() => setQrStudent(null)}
      />
    </section>
  );
};

