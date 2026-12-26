'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock, Eye, EyeOff, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { CustomerTopBar } from '@/components/CustomerTopBar';

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(() =>
    !token ? 'Invalid or missing reset token. Please request a new link.' : ''
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword: password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reset failed');
      setDone(true);
      setTimeout(() => router.push('/login'), 2500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-[30px] bg-[#DE950C] p-7 text-center text-black">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-black text-[#FF943B]">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h1 className="font-display mt-4 text-[28px] leading-none text-black">Password Updated</h1>
        <p className="mt-2 text-[14px] font-medium text-black/80">
          Your password has been reset. Redirecting to sign in…
        </p>
        <Link href="/login" className="fd-pill-white mt-6 min-h-[48px] w-full text-[14px]">
          Sign In Now
        </Link>
      </div>
    );
  }

  return (
    <div className="fd-card-maroon p-6 sm:p-7">
      <h1 className="font-display text-[30px] leading-none text-[#FF943B]">
        Set New Password
      </h1>
      <p className="mt-2 text-[14px] text-white/75">
        Choose a strong password with at least 8 characters.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-[16px] bg-[#530901] p-3.5 text-[13px] text-[#FF943B]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
        <div>
          <label htmlFor="password" className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.04em] text-white/75">
            New Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-white/60" strokeWidth={2} />
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min. 8 characters"
              className="fd-input-dark pl-10 pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3.5 top-3.5 text-white/60 hover:text-white"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="confirmPassword" className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.04em] text-white/75">
            Confirm Password
          </label>
          <input
            id="confirmPassword"
            type={showPassword ? 'text' : 'password'}
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            className="fd-input-dark"
          />
        </div>

        <button
          type="submit"
          disabled={loading || !token}
          className="fd-pill-white min-h-[50px] w-full text-[15px]"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Updating…
            </>
          ) : (
            'Update Password'
          )}
        </button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#6D0D02] text-white">
      <CustomerTopBar backHref="/login" backLabel="Sign In" title="New Password" />
      <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-4 py-10">
        <Suspense
          fallback={
            <div className="flex items-center justify-center py-6">
              <Loader2 className="h-6 w-6 animate-spin text-[#FF943B]" />
            </div>
          }
        >
          <ResetPasswordForm />
        </Suspense>
      </main>
    </div>
  );
}
