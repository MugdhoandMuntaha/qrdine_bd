'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-[20px] border border-[var(--separator)] bg-[var(--bg-cell)] p-6 shadow-2xl sm:rounded-[20px]`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sheet grabber on compact viewports */}
        <div className="mx-auto mb-3 h-[5px] w-9 rounded-full bg-[var(--label-4)] sm:hidden" />

        <div className="mb-4 flex items-start justify-between gap-4 border-b border-[var(--separator)] pb-3.5">
          <div>
            <h2 id="modal-title" className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--label)]">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-[13px] text-[var(--label-2)]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--fill-2)] text-[var(--label-2)] transition hover:bg-[var(--fill)] hover:text-[var(--label)]"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
