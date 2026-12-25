'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, QrCode } from 'lucide-react';
import { ThemeSwitcher } from '@qrdine/ui/ThemeSwitcher';

export function CustomerTopBar({
  title,
  backHref,
  backLabel = 'Back',
  rightSlot,
}: {
  title?: string;
  backHref?: string;
  backLabel?: string;
  rightSlot?: React.ReactNode;
}) {
  return (
    <>
      <header data-refract="0.55" className="apple-glass apple-glass-text sticky top-0 z-30 border-b">
        <div className="mx-auto flex h-[56px] max-w-[680px] items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-2">
            {backHref ? (
              <Link
                href={backHref}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-[10px] px-1.5 text-[14px] font-medium text-[var(--accent-text)] transition hover:bg-[var(--fill-2)]"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={2} />
                <span>{backLabel}</span>
              </Link>
            ) : (
              <Link href="/" className="flex shrink-0 items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[var(--accent-fill)] text-white">
                  <QrCode className="h-[18px] w-[18px]" strokeWidth={2} />
                </div>
                <span className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--label)]">
                  QR Dine
                </span>
              </Link>
            )}
          </div>

          {title && (
            <p className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[var(--label)]">
              {title}
            </p>
          )}

          <div className="flex shrink-0 items-center gap-1.5">
            <ThemeSwitcher />
            {rightSlot}
          </div>
        </div>
      </header>
      <div className="apple-scroll-edge" aria-hidden="true" />
    </>
  );
}
