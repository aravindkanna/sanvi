import React from 'react';
import { OllieOwl, type OllieMood } from './OllieOwl';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  hideCancel?: boolean;
  mood?: OllieMood;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  hideCancel = false,
  mood = 'think',
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4 no-print"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-3xl bg-white border-2 border-indigo-100 shadow-2xl p-6 text-center space-y-4">
        <div className="flex justify-center">
          <OllieOwl mood={mood} size={74} />
        </div>
        <h3 className="text-xl font-bold text-slate-900">{title}</h3>
        <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">{message}</p>
        <div className="flex items-center justify-center gap-3 pt-2">
          {!hideCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="btn-3d px-5 py-2.5 rounded-2xl border-2 border-slate-200 border-b-4 bg-white text-slate-700 font-bold text-sm hover:bg-slate-50 cursor-pointer"
            >
              {cancelLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onConfirm}
            className={`btn-3d px-6 py-2.5 rounded-2xl border-b-4 font-bold text-sm text-white cursor-pointer ${
              danger
                ? 'bg-rose-500 border-rose-700 hover:bg-rose-600'
                : 'bg-indigo-600 border-indigo-800 hover:bg-indigo-700'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

