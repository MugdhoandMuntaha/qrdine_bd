'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { QrCode, AlertTriangle, Loader2 } from 'lucide-react';

export default function QrResolverPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const [error, setError] = useState<{ title: string; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    async function resolveQr() {
      try {
        const res = await fetch(`/api/public/qr/${encodeURIComponent(params.code)}`);
        const data = await res.json();
        if (!active) return;

        if (!res.ok || !data.valid) {
          setError({
            title: data.restaurantName || 'QR Code Unavailable',
            message: data.message || 'This QR code is no longer active. Please ask a staff member for a new code.',
          });
          return;
        }

        const qs = new URLSearchParams();
        if (data.tableId) qs.set('tableId', data.tableId);
        if (data.tableNumber) qs.set('tableNumber', data.tableNumber);
        if (data.qrType) qs.set('qrType', data.qrType);
        router.replace(`/r/${data.restaurantSlug}?${qs.toString()}`);
      } catch {
        if (active) {
          setError({
            title: 'Connection Issue',
            message: 'Unable to verify this QR code right now. Check your connection and try again.',
          });
        }
      }
    }
    void resolveQr();
    return () => {
      active = false;
    };
  }, [params.code, router]);

  return (
    <div className="flex min-h-screen items-center justify-center px-5">
      <div className="apple-card w-full max-w-sm rounded-[24px] p-8 text-center">
        {error ? (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[18px] bg-[var(--orange)]/12 text-[var(--orange)]">
              <AlertTriangle className="h-7 w-7" strokeWidth={1.75} />
            </div>
            <h1 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-[var(--label)]">
              {error.title}
            </h1>
            <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--label-2)]">
              {error.message}
            </p>
            <Link href="/" className="apple-btn-primary mt-6 !min-h-[44px] w-full !text-[15px]">
              Browse Restaurants
            </Link>
          </>
        ) : (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[18px] bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <QrCode className="h-7 w-7" strokeWidth={1.75} />
            </div>
            <h1 className="mt-4 text-[17px] font-semibold tracking-[-0.015em] text-[var(--label)]">
              Opening Menu…
            </h1>
            <p className="mt-1 inline-flex items-center gap-2 text-[14px] text-[var(--label-2)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-text)]" />
              Verifying your table session
            </p>
          </>
        )}
      </div>
    </div>
  );
}
