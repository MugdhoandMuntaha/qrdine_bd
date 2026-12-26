'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Loader2, ShieldAlert, ArrowLeft } from 'lucide-react';

export function SupabaseAuthCallback({
  defaultRedirect = '/',
  variant = 'portal',
}: {
  defaultRedirect?: string;
  variant?: 'portal' | 'customer';
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const ranRef = useRef(false);

  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [message, setMessage] = useState('Verifying your Supabase sign-in link…');

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    async function runExchange() {
      const hashRaw = window.location.hash.startsWith('#')
        ? window.location.hash.slice(1)
        : window.location.hash;
      const hashParams = new URLSearchParams(hashRaw);

      // Clear sensitive tokens from URL bar immediately
      if (hashRaw) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }

      const errorDesc =
        hashParams.get('error_description') ||
        searchParams.get('error_description') ||
        hashParams.get('error') ||
        searchParams.get('error');
      if (errorDesc) {
        setStatus('error');
        setMessage(errorDesc);
        return;
      }

      const accessToken = hashParams.get('access_token') || undefined;
      const tokenHash = searchParams.get('token_hash') || undefined;
      const rawType = (hashParams.get('type') || searchParams.get('type') || '').toLowerCase();
      const allowedTypes = new Set(['signup', 'magiclink', 'recovery', 'email']);
      const type = allowedTypes.has(rawType)
        ? (rawType as 'signup' | 'magiclink' | 'recovery' | 'email')
        : undefined;

      if (!accessToken && !tokenHash) {
        setStatus('error');
        setMessage('Missing verification token in callback URL. Please request a new link.');
        return;
      }

      try {
        const res = await fetch('/api/auth/supabase/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accessToken, tokenHash, type }),
        });
        const data = await res.json();
        if (!res.ok) {
          setStatus('error');
          setMessage(data.error || 'Could not verify your Supabase link.');
          return;
        }

        if (data.requires2FA) {
          setStatus('success');
          setMessage('Verified! Redirecting to complete two-factor sign in…');
          window.setTimeout(() => {
            router.replace('/login');
          }, 900);
          return;
        }

        const nextParam = searchParams.get('next');
        const safeNext =
          nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
            ? nextParam
            : defaultRedirect;

        setStatus('success');
        setMessage('Signed in with Supabase! Redirecting…');
        window.setTimeout(() => {
          router.replace(safeNext);
          router.refresh();
        }, 700);
      } catch {
        setStatus('error');
        setMessage('Could not reach the server to complete verification.');
      }
    }

    void runExchange();
  }, [defaultRedirect, router, searchParams]);

  if (variant === 'customer') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#6D0D02] px-4 text-white">
        <div className="w-full max-w-[420px] rounded-[30px] bg-[#530901] p-7 text-center">
          {status === 'verifying' && (
            <>
              <Loader2 className="mx-auto h-10 w-10 animate-spin text-[#FF943B]" />
              <h1 className="font-display mt-4 text-[28px] leading-none text-[#FF943B]">
                Verifying Link
              </h1>
              <p className="mt-2.5 text-[14px] text-white/80">{message}</p>
            </>
          )}

          {status === 'success' && (
            <>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#DE950C] text-black">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="font-display mt-4 text-[28px] leading-none text-[#FF943B]">
                All Set!
              </h1>
              <p className="mt-2.5 text-[14px] text-white/80">{message}</p>
            </>
          )}

          {status === 'error' && (
            <>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-[#FF943B]">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <h1 className="font-display mt-4 text-[28px] leading-none text-[#FF943B]">
                Verification Failed
              </h1>
              <p className="mt-2.5 text-[14px] text-white/80">{message}</p>
              <Link
                href="/login"
                className="fd-pill-white mt-6 inline-flex min-h-[48px] w-full items-center justify-center gap-2 text-[14px]"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Sign In
              </Link>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-grouped)] px-4 text-[var(--label)]">
      <div className="apple-card w-full max-w-md p-8 text-center shadow-sm">
        {status === 'verifying' && (
          <>
            <Loader2 className="mx-auto h-9 w-9 animate-spin text-[var(--accent-text)]" />
            <h1 className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-[var(--label)]">
              Verifying Supabase Link
            </h1>
            <p className="mt-1.5 text-[14px] text-[var(--label-2)]">{message}</p>
          </>
        )}

        {status === 'success' && (
          <>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-[var(--label)]">
              Sign In Verified
            </h1>
            <p className="mt-1.5 text-[14px] text-[var(--label-2)]">{message}</p>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--red)]/10 text-[var(--red)]">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-[var(--label)]">
              Could Not Verify Link
            </h1>
            <p className="mt-1.5 text-[14px] text-[var(--label-2)]">{message}</p>
            <Link href="/login" className="apple-btn-primary mt-6 inline-flex !min-h-[44px] w-full justify-center">
              <ArrowLeft className="h-4 w-4" />
              Back to Sign In
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
