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
      <div className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--green)]/12 text-[var(--green)]">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-[20px] font-semibold text-[var(--label)]">Password Updated</h1>
        <p className="mt-2 text-[14px] text-[var(--label-2)]">
          Your password has been reset. Redirecting to sign in…
        </p>
        <Link href="/login" className="apple-btn-primary mt-5 !min-h-[44px] w-full">
          Sign In Now
        </Link>
      </div>
    );
  }

  return (
    <>
      <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--label)]">
        Set New Password
      </h1>
      <p className="mt-1 text-[14px] text-[var(--label-2)]">
        Choose a strong password with at least 8 characters.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-[12px] border border-[var(--red)]/25 bg-[var(--red)]/10 p-3 text-[13px] text-[var(--red)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
        <div>
          <label htmlFor="password" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
            New Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--label-2)]" strokeWidth={1.75} />
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min. 8 characters"
              className="apple-field !min-h-[44px] pl-10 pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-3 text-[var(--label-2)] hover:text-[var(--label)]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="confirmPassword" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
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
            className="apple-field !min-h-[44px]"
          />
        </div>

        <button
          type="submit"
          disabled={loading || !token}
          className="apple-btn-primary !min-h-[46px] w-full !rounded-[12px] !text-[15px]"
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
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen flex-col text-[var(--label)]">
      <CustomerTopBar backHref="/login" backLabel="Sign In" title="New Password" />
      <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-4 py-10">
        <div className="apple-card p-6 sm:p-7">
          <Suspense
            fallback={
              <div className="flex items-center justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-text)]" />
              </div>
            }
          >
            <ResetPasswordForm />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
