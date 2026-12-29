'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CreditCard, ShieldCheck, CheckCircle2, XCircle, Loader2, ArrowLeft } from 'lucide-react';
import { CustomerTopBar } from '@/components/CustomerTopBar';
import { useCustomerTheme } from '@/lib/theme';

function SandboxGatewayInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const tranId = sp.get('tranId') || '';
  const restaurantId = sp.get('restaurantId') || '';
  const amountPoisha = Number(sp.get('amount') || '0');
  const accessToken = sp.get('accessToken') || '';
  const theme = useCustomerTheme(sp.get('theme'));
  const themeQs = theme !== 'food_pop_maroon' ? `?theme=${theme}` : '';

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function processPayment(outcome: 'VALID' | 'FAILED') {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/payments/sandbox-sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantId,
          tranId,
          amountPoisha,
          outcome,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Payment verification failed');
        setLoading(false);
        return;
      }
      if (accessToken) {
        router.push(`/track/${encodeURIComponent(accessToken)}${themeQs}`);
      } else {
        router.push('/');
      }
    } catch {
      setError('Could not process payment. Check your connection and retry.');
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center px-4 py-10">
      <div className="rounded-[32px] bg-[#DE950C] p-6 text-black sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-black text-[#FF943B]">
              <CreditCard className="h-5 w-5" strokeWidth={2.2} />
            </div>
            <div>
              <h1 className="font-display text-[24px] leading-none text-black">
                SSLCommerz Checkout
              </h1>
              <p className="mt-0.5 text-[12px] font-semibold text-black/70">
                Sandbox Payment Simulator
              </p>
            </div>
          </div>
          <ShieldCheck className="h-5 w-5 text-black" strokeWidth={2.2} />
        </div>

        <div className="mt-5 rounded-[22px] bg-black/10 p-4">
          <div className="flex items-center justify-between text-[12px] font-semibold text-black/75">
            <span>Transaction ID</span>
            <span className="font-mono text-black">{tranId || 'N/A'}</span>
          </div>
          <div className="mt-3 flex items-baseline justify-between border-t border-black/15 pt-3">
            <span className="text-[14px] font-bold text-black">Payable Amount</span>
            <span className="font-display text-[34px] leading-none tabular-nums text-black">
              ৳{(amountPoisha / 100).toLocaleString('en-BD', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        <p className="mt-4 text-[13px] font-medium leading-relaxed text-black/80">
          Confirming runs a server-side HMAC verification and posts an immutable ledger entry before
          taking you to your live order tracker.
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded-[16px] bg-black px-4 py-3 text-[13px] font-semibold text-[#FF943B]">
            {error}
          </div>
        )}

        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={() => void processPayment('VALID')}
            disabled={loading || !tranId || !restaurantId || amountPoisha <= 0}
            className="fd-pill-white min-h-[50px] w-full text-[15px]"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            Authorize &amp; Pay
          </button>

          <button
            type="button"
            onClick={() => void processPayment('FAILED')}
            disabled={loading}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full border border-black bg-transparent text-[14px] font-bold text-black transition hover:bg-black/10 disabled:opacity-50"
          >
            <XCircle className="h-4 w-4" />
            Cancel / Simulate Failed
          </button>
        </div>

        {accessToken && (
          <Link
            href={`/track/${encodeURIComponent(accessToken)}${themeQs}`}
            className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-bold text-black underline underline-offset-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to Order Tracking
          </Link>
        )}
      </div>
    </main>
  );
}

export default function SandboxGatewayPage() {
  return (
    <div className="ct-shell ct-themed-surface flex min-h-screen flex-col">
      <CustomerTopBar backHref="/" backLabel="Home" title="Payment" />
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="ct-spinner h-6 w-6 animate-spin" />
          </div>
        }
      >
        <SandboxGatewayInner />
      </Suspense>
    </div>
  );
}
