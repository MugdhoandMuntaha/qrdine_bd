'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { QrCode, AlertTriangle, Loader2 } from 'lucide-react';
import { rememberCustomerTheme } from '@/lib/theme';

export type CustomerThemeKey = 'fresh_market_green' | 'crispy_flame_cream' | 'food_pop_maroon';

export function QrResolverClient({
  code,
  initialTheme,
  initialRestaurantName,
}: {
  code: string;
  initialTheme: CustomerThemeKey;
  initialRestaurantName?: string;
}) {
  const router = useRouter();
  const [theme, setTheme] = useState<CustomerThemeKey>(initialTheme);
  const [restaurantName, setRestaurantName] = useState(initialRestaurantName || '');
  const [error, setError] = useState<{ title: string; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    async function resolveQr() {
      try {
        const res = await fetch(`/api/public/qr/${encodeURIComponent(code)}`);
        const data = await res.json();
        if (!active) return;

        const resolvedTheme: CustomerThemeKey =
          data.themePreset === 'fresh_market_green'
            ? 'fresh_market_green'
            : data.themePreset === 'crispy_flame_cream'
              ? 'crispy_flame_cream'
              : 'food_pop_maroon';
        if (data.themePreset) {
          setTheme(resolvedTheme);
        }
        rememberCustomerTheme(resolvedTheme);
        if (data.restaurantName) {
          setRestaurantName(data.restaurantName);
        }

        if (!res.ok || !data.valid) {
          setError({
            title: data.restaurantName || 'QR Code Unavailable',
            message:
              data.message ||
              'This QR code is no longer active. Please ask a staff member for a new code.',
          });
          return;
        }

        const qs = new URLSearchParams();
        if (data.tableId) qs.set('tableId', data.tableId);
        if (data.tableNumber) qs.set('tableNumber', data.tableNumber);
        if (data.qrType) qs.set('qrType', data.qrType);
        if (resolvedTheme === 'fresh_market_green' || resolvedTheme === 'crispy_flame_cream') {
          qs.set('theme', resolvedTheme);
        }
        router.replace(`/r/${data.restaurantSlug}?${qs.toString()}`);
      } catch {
        if (active) {
          setError({
            title: 'Connection Issue',
            message:
              'Unable to verify this QR code right now. Check your connection and try again.',
          });
        }
      }
    }
    void resolveQr();
    return () => {
      active = false;
    };
  }, [code, router]);

  if (theme === 'crispy_flame_cream') {
    return (
      <div className="cf-shell flex min-h-screen items-center justify-center px-5 text-[#140905]">
        <div className="cf-card w-full max-w-sm rounded-[26px] p-8 text-center">
          {error ? (
            <>
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#A41305]/12 text-[#A41305]">
                <AlertTriangle className="h-7 w-7" strokeWidth={2.2} />
              </div>
              <h1 className="mt-4 text-[22px] font-extrabold tracking-[-0.02em] text-[#140905]">
                {error.title}
              </h1>
              <p className="mt-2 text-[14px] leading-relaxed text-[#7B716A]">{error.message}</p>
              <Link
                href="/scan"
                className="cf-flame-btn mt-6 inline-flex min-h-[48px] w-full items-center justify-center rounded-full px-5 text-[14px] font-bold"
              >
                Scan Another QR
              </Link>
            </>
          ) : (
            <>
              <div className="cf-flame-btn mx-auto flex h-14 w-14 items-center justify-center rounded-full">
                <QrCode className="h-7 w-7" strokeWidth={2.2} />
              </div>
              <h1 className="mt-4 text-[22px] font-extrabold tracking-[-0.02em] text-[#140905]">
                {restaurantName ? `Opening ${restaurantName}…` : 'Opening Menu…'}
              </h1>
              <p className="mt-2 inline-flex items-center gap-2 text-[14px] font-medium text-[#7B716A]">
                <Loader2 className="h-4 w-4 animate-spin text-[#E3430C]" />
                Verifying your table session
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  if (theme === 'fresh_market_green') {
    return (
      <div className="fm-shell flex min-h-screen items-center justify-center px-5 text-[#1C1C1C]">
        <div className="fm-card w-full max-w-sm rounded-[28px] p-8 text-center">
          {error ? (
            <>
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600">
                <AlertTriangle className="h-7 w-7" strokeWidth={2.2} />
              </div>
              <h1 className="mt-4 text-[22px] font-bold tracking-[-0.02em] text-[#1C1C1C]">
                {error.title}
              </h1>
              <p className="mt-2 text-[14px] leading-relaxed text-[#545454]">{error.message}</p>
              <Link
                href="/scan"
                className="fm-green-grad mt-6 inline-flex min-h-[48px] w-full items-center justify-center rounded-full px-5 text-[14px] font-semibold"
              >
                Scan Another QR
              </Link>
            </>
          ) : (
            <>
              <div className="fm-green-grad mx-auto flex h-14 w-14 items-center justify-center rounded-full">
                <QrCode className="h-7 w-7" strokeWidth={2.2} />
              </div>
              <h1 className="mt-4 text-[22px] font-bold tracking-[-0.02em] text-[#1C1C1C]">
                {restaurantName ? `Opening ${restaurantName}…` : 'Opening Menu…'}
              </h1>
              <p className="mt-2 inline-flex items-center gap-2 text-[14px] font-medium text-[#545454]">
                <Loader2 className="h-4 w-4 animate-spin text-[#03A601]" />
                Verifying your table session
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#6D0D02] px-5">
      <div className="w-full max-w-sm rounded-[32px] bg-[#DE950C] p-8 text-center text-black">
        {error ? (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-black text-[#FF943B]">
              <AlertTriangle className="h-7 w-7" strokeWidth={2.2} />
            </div>
            <h1 className="font-display mt-4 text-[28px] leading-tight text-black">
              {error.title}
            </h1>
            <p className="mt-2 text-[14px] font-medium leading-relaxed text-black/80">
              {error.message}
            </p>
            <Link href="/scan" className="fd-pill-white mt-6 min-h-[48px] w-full text-[14px]">
              Scan Another QR
            </Link>
          </>
        ) : (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-black text-[#FF943B]">
              <QrCode className="h-7 w-7" strokeWidth={2.2} />
            </div>
            <h1 className="font-display mt-4 text-[28px] leading-tight text-black">
              {restaurantName ? `Opening ${restaurantName}…` : 'Opening Menu…'}
            </h1>
            <p className="mt-2 inline-flex items-center gap-2 text-[14px] font-semibold text-black/80">
              <Loader2 className="h-4 w-4 animate-spin text-black" />
              Verifying your table session
            </p>
          </>
        )}
      </div>
    </div>
  );
}
