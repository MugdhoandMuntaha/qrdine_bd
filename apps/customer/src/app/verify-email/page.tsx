'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { CustomerTopBar } from '@/components/CustomerTopBar';

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(token ? 'loading' : 'error');
  const [message, setMessage] = useState(
    token ? 'Verifying your email address…' : 'Missing verification token in the link.'
  );

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setStatus('error');
          setMessage(data.error || 'Verification failed.');
        } else {
          setStatus('success');
          setMessage(data.message || 'Your email address is verified.');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('error');
          setMessage('Network error while verifying your email.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="text-center">
      {status === 'loading' && (
        <>
          <Loader2 className="mx-auto h-9 w-9 animate-spin text-[var(--accent-text)]" />
          <h1 className="mt-4 text-[20px] font-semibold text-[var(--label)]">Verifying Email</h1>
          <p className="mt-2 text-[14px] text-[var(--label-2)]">{message}</p>
        </>
      )}
      {status === 'success' && (
        <>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--green)]/12 text-[var(--green)]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-[20px] font-semibold text-[var(--label)]">Email Verified</h1>
          <p className="mt-2 text-[14px] text-[var(--label-2)]">{message}</p>
          <Link href="/login" className="apple-btn-primary mt-6 !min-h-[44px] w-full !rounded-[12px]">
            Continue to Sign In
          </Link>
        </>
      )}
      {status === 'error' && (
        <>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--red)]/12 text-[var(--red)]">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-[20px] font-semibold text-[var(--label)]">Verification Failed</h1>
          <p className="mt-2 text-[14px] text-[var(--label-2)]">{message}</p>
          <Link href="/login" className="apple-btn-secondary mt-6 !min-h-[44px] w-full !rounded-[12px]">
            Back to Sign In
          </Link>
        </>
      )}
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="flex min-h-screen flex-col text-[var(--label)]">
      <CustomerTopBar backHref="/" backLabel="Home" title="Verify Email" />
      <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-4 py-10">
        <div className="apple-card p-6 sm:p-8">
          <Suspense
            fallback={
              <div className="flex items-center justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-text)]" />
              </div>
            }
          >
            <VerifyEmailContent />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
