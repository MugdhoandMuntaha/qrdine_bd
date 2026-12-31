'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Compass, Home, QrCode, Receipt, Gamepad2 } from 'lucide-react';
import { useCustomerTheme } from '@/lib/theme';

export default function CustomerNotFoundPage() {
  const router = useRouter();
  const theme = useCustomerTheme();
  const isCrispy = theme === 'crispy_flame_cream';
  const isFresh = theme === 'fresh_market_green';

  const cardCls = isCrispy
    ? 'border border-[#EEDBC9] bg-[#FDFCFA] text-[#140905] shadow-lg'
    : isFresh
      ? 'border border-[#DCE9DB] bg-white text-[#1C1C1C] shadow-lg'
      : 'border border-white/15 bg-[#530901]/90 text-white shadow-2xl';

  const mutedCls = isCrispy ? 'text-[#7B716A]' : isFresh ? 'text-[#545454]' : 'text-white/75';
  const primaryCls = isCrispy
    ? 'bg-[#E3430C] text-white hover:bg-[#c93808]'
    : isFresh
      ? 'bg-[#03A601] text-white hover:bg-[#028a01]'
      : 'bg-[#FF943B] text-black hover:bg-[#FFA65C]';

  return (
    <main className="ct-shell flex min-h-[82vh] items-center justify-center px-4 py-12">
      <div className={`w-full max-w-[540px] rounded-[28px] p-7 text-center sm:p-9 ${cardCls}`}>
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-black/10">
          <Compass className="h-7 w-7" strokeWidth={2.1} />
        </div>

        <p className="mt-4 text-[12px] font-extrabold uppercase tracking-[0.12em] opacity-70">
          Error 404
        </p>
        <h1 className="mt-1 font-display text-[34px] leading-tight sm:text-[40px]">
          Table or Page Not Found
        </h1>
        <p className={`mt-2 text-[14px] leading-relaxed ${mutedCls}`}>
          The link you followed may have expired, or the restaurant QR code was moved. Jump back to a safe route below.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-current/20 px-5 text-[13.5px] font-semibold transition hover:bg-black/5"
          >
            <ArrowLeft className="h-4 w-4" />
            Go Back
          </button>
          <Link
            href="/"
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 text-[13.5px] font-bold transition ${primaryCls}`}
          >
            <Home className="h-4 w-4" />
            Back to Home
          </Link>
        </div>

        <div className="mt-7 grid grid-cols-3 gap-2.5 text-left">
          <Link
            href="/scan"
            className="flex flex-col gap-1 rounded-2xl border border-current/12 p-3 transition hover:bg-black/5"
          >
            <QrCode className="h-4.5 w-4.5 opacity-80" />
            <span className="text-[12.5px] font-bold">Scan QR</span>
          </Link>
          <Link
            href="/customer/orders"
            className="flex flex-col gap-1 rounded-2xl border border-current/12 p-3 transition hover:bg-black/5"
          >
            <Receipt className="h-4.5 w-4.5 opacity-80" />
            <span className="text-[12.5px] font-bold">My Orders</span>
          </Link>
          <Link
            href="/games"
            className="flex flex-col gap-1 rounded-2xl border border-current/12 p-3 transition hover:bg-black/5"
          >
            <Gamepad2 className="h-4.5 w-4.5 opacity-80" />
            <span className="text-[12.5px] font-bold">3D Arcade</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
