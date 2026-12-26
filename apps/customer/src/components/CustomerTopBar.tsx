'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';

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
    <header className="sticky top-0 z-30 bg-[#6D0D02]/95 backdrop-blur-md">
      <div className="mx-auto flex h-[64px] max-w-[520px] items-center justify-between gap-3 px-4 md:max-w-[920px]">
        <div className="flex shrink-0 items-center">
          {backHref ? (
            <Link
              href={backHref}
              aria-label={backLabel}
              className="fd-icon-btn"
            >
              <ArrowLeft className="h-5 w-5" strokeWidth={2.2} />
            </Link>
          ) : (
            <Link href="/" className="flex items-center gap-2" aria-label="QR Dine Home">
              <BrandMark className="h-9 w-9 text-[#FF943B]" />
            </Link>
          )}
        </div>

        {title ? (
          <p className="min-w-0 flex-1 truncate text-center text-[16px] font-semibold tracking-[-0.01em] text-white">
            {title}
          </p>
        ) : (
          <div className="flex-1" />
        )}

        <div className="flex min-w-[42px] shrink-0 items-center justify-end gap-2">
          {rightSlot ?? <span className="h-[42px] w-[42px]" aria-hidden="true" />}
        </div>
      </div>
    </header>
  );
}
