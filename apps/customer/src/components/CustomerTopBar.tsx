'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { MobileMenuButton } from '@/components/MobileMenuDrawer';
import { readLastRestaurantMenuHref } from '@/lib/lastRestaurant';
import { useCustomerTheme, type CustomerThemeKey } from '@/lib/theme';

export function CustomerTopBar({
  title,
  backHref,
  backLabel = 'Back',
  rightSlot,
  theme,
}: {
  title?: string;
  backHref?: string;
  backLabel?: string;
  rightSlot?: React.ReactNode;
  theme?: CustomerThemeKey;
}) {
  const activeTheme = useCustomerTheme(theme);
  const [activeMenuHref, setActiveMenuHref] = useState<string | null>(null);

  useEffect(() => {
    const href = readLastRestaurantMenuHref('');
    setActiveMenuHref(href || null);
  }, []);

  const resolvedBackHref = backHref === '/' && activeMenuHref ? activeMenuHref : backHref;
  const resolvedBackLabel =
    backHref === '/' && activeMenuHref ? 'Back to Menu' : backLabel;
  const resolvedLogoHref = activeMenuHref || '/';
  const isCrispy = activeTheme === 'crispy_flame_cream';
  const isFresh = activeTheme === 'fresh_market_green';

  const headerCls = isCrispy
    ? 'sticky top-0 z-30 bg-[#FDEFE2]/92 backdrop-blur-md border-b border-[#EEDBC9]/70'
    : isFresh
      ? 'sticky top-0 z-30 bg-[#E4F7E3]/90 backdrop-blur-md border-b border-[#DCE9DB]'
      : 'sticky top-0 z-30 bg-[#6D0D02]/95 backdrop-blur-md';

  const iconCls = isCrispy
    ? 'cf-icon-btn flex h-[40px] w-[40px] items-center justify-center rounded-[14px]'
    : isFresh
      ? 'flex h-[40px] w-[40px] items-center justify-center rounded-full bg-white text-[#1C1C1C] shadow-[0_2px_10px_rgba(0,0,0,0.06)]'
      : 'fd-icon-btn';

  const titleCls = isCrispy
    ? 'min-w-0 flex-1 truncate text-center text-[16px] font-extrabold tracking-[-0.02em] text-[#140905]'
    : isFresh
      ? 'min-w-0 flex-1 truncate text-center text-[16px] font-bold tracking-[-0.01em] text-[#1C1C1C]'
      : 'min-w-0 flex-1 truncate text-center text-[16px] font-semibold tracking-[-0.01em] text-white';

  const brandTint = isCrispy
    ? 'h-9 w-9 text-[#E3430C]'
    : isFresh
      ? 'h-9 w-9 text-[#03A601]'
      : 'h-9 w-9 text-[#FF943B]';

  return (
    <header className={headerCls}>
      <div className="mx-auto flex h-[64px] max-w-[520px] items-center justify-between gap-3 px-4 md:max-w-[920px]">
        <div className="flex shrink-0 items-center">
          {resolvedBackHref ? (
            <Link href={resolvedBackHref} aria-label={resolvedBackLabel} className={iconCls}>
              <ArrowLeft className="h-5 w-5" strokeWidth={2.2} />
            </Link>
          ) : (
            <Link
              href={resolvedLogoHref}
              className="flex items-center gap-2"
              aria-label={activeMenuHref ? 'Back to Restaurant Menu' : 'QR Dine Home'}
            >
              <BrandMark className={brandTint} />
            </Link>
          )}
        </div>

        {title ? <p className={titleCls}>{title}</p> : <div className="flex-1" />}

        <div className="flex min-w-[42px] shrink-0 items-center justify-end gap-2">
          {rightSlot}
          <MobileMenuButton theme={activeTheme} />
        </div>
      </div>
    </header>
  );
}
