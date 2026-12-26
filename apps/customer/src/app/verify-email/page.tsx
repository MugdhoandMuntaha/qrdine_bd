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
    <div className={status === 'success' ? 'rounded-[30px] bg-[#DE950C] p-7 text-center text-black' : 'fd-card-maroon p-7 text-center'}>
      {status === 'loading' && (
        <>
          <Loader2 className="mx-auto h-9 w-9 animate-spin text-[#FF943B]" />
          <h1 className="font-display mt-4 text-[28px] leading-none text-[#FF943B]">Verifying Email</h1>
          <p className="mt-2 text-[14px] text-white/75">{message}</p>
        </>
      )}
      {status === 'success' && (
        <>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-black text-[#FF943B]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h1 className="font-display mt-4 text-[28px] leading-none text-black">Email Verified</h1>
          <p className="mt-2 text-[14px] font-medium text-black/80">{message}</p>
          <Link href="/login" className="fd-pill-white mt-6 min-h-[48px] w-full text-[14px]">
            Continue to Sign In
          </Link>
        </>
      )}
      {status === 'error' && (
        <>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FF943B] text-black">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="font-display mt-4 text-[28px] leading-none text-[#FF943B]">Verification Failed</h1>
          <p className="mt-2 text-[14px] text-white/80">{message}</p>
          <Link href="/login" className="fd-pill-white mt-6 min-h-[48px] w-full text-[14px]">
            Back to Sign In
          </Link>
        </>
      )}
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#6D0D02] text-white">
      <CustomerTopBar backHref="/" backLabel="Home" title="Verify Email" />
      <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-4 py-10">
        <Suspense
          fallback={
            <div className="flex items-center justify-center py-6">
              <Loader2 className="h-6 w-6 animate-spin text-[#FF943B]" />
            </div>
          }
        >
          <VerifyEmailContent />
        </Suspense>
      </main>
    </div>
  );
}
