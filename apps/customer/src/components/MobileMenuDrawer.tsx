'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Gamepad2,
  Gift,
  LogIn,
  Mail,
  Menu,
  Phone,
  QrCode,
  Receipt,
  SlidersHorizontal,
  UserPlus,
  X,
} from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { readLastRestaurantMenuHref } from '@/lib/lastRestaurant';
import { useCustomerTheme, type CustomerThemeKey } from '@/lib/theme';

export function MobileMenuButton({
  theme,
  className,
}: {
  theme?: CustomerThemeKey;
  className?: string;
}) {
  const activeTheme = useCustomerTheme(theme);
  const [open, setOpen] = useState(false);
  const [brandHref, setBrandHref] = useState('/');

  useEffect(() => {
    const href = readLastRestaurantMenuHref('');
    setBrandHref(href || '/');
  }, [open]);

  const isCrispy = activeTheme === 'crispy_flame_cream';
  const isFresh = activeTheme === 'fresh_market_green';

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const btnCls =
    className ||
    (isCrispy
      ? 'cf-icon-btn flex h-[40px] w-[40px] items-center justify-center rounded-[14px]'
      : isFresh
        ? 'flex h-[40px] w-[40px] items-center justify-center rounded-full bg-white text-[#1C1C1C] shadow-[0_2px_10px_rgba(0,0,0,0.06)]'
        : 'fd-icon-btn');

  const drawerCls = isCrispy
    ? 'bg-[#FDFCFA] text-[#140905] border-l border-[#EEDBC9]'
    : isFresh
      ? 'bg-white text-[#1C1C1C] border-l border-[#DCE9DB]'
      : 'bg-[#530901] text-white border-l border-white/14';

  const linkCls = isCrispy
    ? 'hover:bg-[#FDEFE2] text-[#140905]'
    : isFresh
      ? 'hover:bg-[#E4F7E3] text-[#1C1C1C]'
      : 'hover:bg-white/10 text-white';

  const links = [
    { href: '/scan', label: 'Scan Table QR', icon: QrCode },
    { href: '/customer/orders', label: 'My Orders & Account', icon: Receipt },
    { href: '/referrals', label: 'Referrals & Rewards', icon: Gift },
    { href: '/games', label: '3D Game Arcade', icon: Gamepad2 },
    { href: '/onboarding', label: 'Dining Preferences', icon: SlidersHorizontal },
    { href: '/login', label: 'Sign In', icon: LogIn },
    { href: '/register', label: 'Create Account', icon: UserPlus },
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        aria-expanded={open}
        className={`md:hidden ${btnCls}`}
      >
        <Menu className="h-5 w-5" strokeWidth={2.2} />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px] md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation Menu"
          onClick={() => setOpen(false)}
        >
          <div
            className={`flex h-full w-[280px] max-w-[85vw] flex-col justify-between p-5 shadow-2xl ${drawerCls}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-current/12 pb-4">
                <Link
                  href={brandHref}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5"
                  aria-label={brandHref !== '/' ? 'Back to Restaurant Menu' : 'QR Dine Home'}
                >
                  <BrandMark
                    className={`h-8 w-8 ${
                      isCrispy ? 'text-[#E3430C]' : isFresh ? 'text-[#03A601]' : 'text-[#FF943B]'
                    }`}
                  />
                  <span className="font-display text-[19px] tracking-[0.02em]">QR DINE</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close menu"
                  className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-black/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav className="flex flex-col gap-1" aria-label="Secondary customer links">
                {links.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-[14px] font-semibold transition ${linkCls}`}
                    >
                      <Icon className="h-4.5 w-4.5 opacity-80" strokeWidth={2} />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="space-y-2 border-t border-current/12 pt-4 text-[13px]">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] opacity-65">
                Support
              </p>
              <a
                href="mailto:support@qrdine.app"
                className="flex min-h-[40px] items-center gap-2.5 font-medium opacity-85 hover:opacity-100 hover:underline"
              >
                <Mail className="h-4 w-4 shrink-0" />
                <span>support@qrdine.app</span>
              </a>
              <a
                href="tel:+8801700000000"
                className="flex min-h-[40px] items-center gap-2.5 font-medium opacity-85 hover:opacity-100 hover:underline"
              >
                <Phone className="h-4 w-4 shrink-0" />
                <span>+880 1700-000000</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
