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
              Opening Menu…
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
