import React, { useEffect, useState } from 'react';
import { Check, Copy, QrCode, Smartphone, X } from 'lucide-react';
import QRCode from 'qrcode';

interface QrCodeModalProps {
  open: boolean;
  title: string;
  subtitle: string;
  url: string;
  badgeText?: string;
  helperTip?: string;
  onClose: () => void;
}

export const QrCodeModal: React.FC<QrCodeModalProps> = ({
  open,
  title,
  subtitle,
  url,
  badgeText,
  helperTip,
  onClose,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !url) return;
    let active = true;
    void QRCode.toDataURL(url, {
      width: 280,
      margin: 2,
      color: {
        dark: '#1e1b4b',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    })
      .then((res) => {
        if (active) setDataUrl(res);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, url]);

  if (!open) return null;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-white border-2 border-indigo-100 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-gradient-to-r from-indigo-600 to-violet-600 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5" />
            <h2 className="text-base font-bold">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            aria-label="Close QR modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 text-center space-y-4">
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{subtitle}</p>

          <div className="inline-flex flex-col items-center p-4 rounded-3xl bg-indigo-50/60 border-2 border-indigo-100">
            {dataUrl ? (
              <img
                src={dataUrl}
                alt={`QR code for ${title}`}
                className="w-56 h-56 rounded-2xl bg-white p-2 shadow-xs"
              />
            ) : (
              <div className="w-56 h-56 rounded-2xl bg-white flex items-center justify-center text-xs font-bold text-slate-400">
                Generating QR…
              </div>
            )}
            {badgeText && (
              <span className="mt-2.5 px-3 py-1 rounded-full bg-white border border-indigo-200 font-mono-tabular text-xs font-bold text-indigo-800 tracking-wider">
                {badgeText}
              </span>
            )}
          </div>

          {helperTip && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-[11px] font-semibold text-amber-900 flex items-center justify-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span>{helperTip}</span>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="btn-3d flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-indigo-600 border-b-4 border-indigo-800 text-white text-xs font-bold cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Link Copied!' : 'Copy Link'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
