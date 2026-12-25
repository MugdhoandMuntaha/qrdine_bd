'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CreditCard, ShieldCheck, CheckCircle2, XCircle, Loader2, ArrowLeft } from 'lucide-react';
import { CustomerTopBar } from '@/components/CustomerTopBar';

function SandboxGatewayInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const tranId = sp.get('tranId') || '';
  const restaurantId = sp.get('restaurantId') || '';
  const amountPoisha = Number(sp.get('amount') || '0');
  const accessToken = sp.get('accessToken') || '';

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
        router.push(`/track/${encodeURIComponent(accessToken)}`);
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
      <div className="apple-card p-6 sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-[13px] bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <CreditCard className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <h1 className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--label)]">
                SSLCommerz Checkout
              </h1>
              <p className="text-[12px] text-[var(--label-2)]">Sandbox Payment Simulator</p>
            </div>
          </div>
          <ShieldCheck className="h-5 w-5 text-[var(--green)]" strokeWidth={1.75} />
        </div>

        <div className="mt-5 rounded-[14px] bg-[var(--fill-2)]/60 p-4">
          <div className="flex items-center justify-between text-[12px] text-[var(--label-2)]">
            <span>Transaction ID</span>
            <span className="font-mono text-[var(--label)]">{tranId || 'N/A'}</span>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between border-t border-[var(--separator)] pt-2.5">
            <span className="text-[14px] font-medium text-[var(--label)]">Payable Amount</span>
            <span className="font-mono text-[26px] font-bold tabular-nums text-[var(--label)]">
              ৳{(amountPoisha / 100).toLocaleString('en-BD', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        <p className="mt-4 text-[13px] leading-relaxed text-[var(--label-2)]">
          Confirming runs a server-side HMAC verification and posts an immutable ledger entry before
          taking you to your live order tracker.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-[12px] border border-[var(--red)]/25 bg-[var(--red)]/10 px-3.5 py-2.5 text-[13px] text-[var(--red)]"
          >
            {error}
          </div>
        )}

        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={() => void processPayment('VALID')}
            disabled={loading || !tranId || !restaurantId || amountPoisha <= 0}
            className="apple-btn-primary !min-h-[46px] w-full !rounded-[12px] !text-[15px]"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            Authorize & Pay
          </button>

          <button
            type="button"
            onClick={() => void processPayment('FAILED')}
            disabled={loading}
            className="apple-btn-secondary !min-h-[44px] w-full !rounded-[12px] !text-[var(--red)]"
          >
            <XCircle className="h-4 w-4" />
            Cancel / Simulate Failed
          </button>
        </div>

        {accessToken && (
          <Link
            href={`/track/${encodeURIComponent(accessToken)}`}
            className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--accent-text)] hover:underline"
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
    <div className="flex min-h-screen flex-col text-[var(--label)]">
      <CustomerTopBar backHref="/" backLabel="Home" title="Payment" />
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-text)]" />
          </div>
        }
      >
        <SandboxGatewayInner />
      </Suspense>
    </div>
  );
}
