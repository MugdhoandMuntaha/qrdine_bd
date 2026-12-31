'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export function ConfirmDestructiveModal({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  requirePhrase,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  requirePhrase?: string;
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (!open) {
      setTyped('');
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const phraseMatched = !requirePhrase || typed.trim().toLowerCase() === requirePhrase.trim().toLowerCase();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="destructive-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-[420px] rounded-[24px] border border-white/15 bg-[#1F1210] p-6 text-white shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-500/20 text-red-400">
            <AlertTriangle className="h-5 w-5" strokeWidth={2.2} />
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close confirmation"
            className="flex h-9 w-9 items-center justify-center rounded-full text-white/70 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <h2 id="destructive-modal-title" className="mt-4 text-[18px] font-bold">
          {title}
        </h2>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-white/75">{description}</p>

        {requirePhrase && (
          <div className="mt-4 space-y-1.5">
            <label className="block text-[12px] font-semibold text-white/80">
              Type <span className="font-mono text-red-300">{requirePhrase}</span> to confirm:
            </label>
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={requirePhrase}
              className="w-full rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-[13.5px] text-white placeholder:text-white/40 focus:border-red-400 focus:outline-none"
            />
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[44px] rounded-xl border border-white/20 bg-white/10 px-4 text-[13.5px] font-semibold text-white transition hover:bg-white/15 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy || !phraseMatched}
            className="min-h-[44px] rounded-xl bg-red-600 px-4 text-[13.5px] font-bold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy ? 'Processing…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
