'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Mail, ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';
import { CustomerTopBar } from '@/components/CustomerTopBar';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Request failed');
      }
      setSent(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col text-[var(--label)]">
      <CustomerTopBar backHref="/login" backLabel="Sign In" title="Reset Password" />

      <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-4 py-10">
        <div className="apple-card p-6 sm:p-7">
          {sent ? (
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--green)]/12 text-[var(--green)]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="mt-4 text-[20px] font-semibold tracking-[-0.015em] text-[var(--label)]">
                Check Your Email
              </h1>
              <p className="mt-2 text-[14px] leading-relaxed text-[var(--label-2)]">
                If an account exists for <strong className="text-[var(--label)]">{email}</strong>, we sent a
                reset link. Check your inbox and spam folder.
              </p>
              <p className="mt-3 text-[12px] text-[var(--label-3)]">The link expires in 1 hour.</p>
              <Link
                href="/login"
                className="apple-btn-primary mt-6 !min-h-[44px] w-full !rounded-[12px]"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Sign In
              </Link>
            </div>
          ) : (
            <>
              <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--label)]">
                Forgot Your Password?
              </h1>
              <p className="mt-1 text-[14px] text-[var(--label-2)]">
                Enter your email address and we’ll send a secure reset link.
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-4 rounded-[12px] border border-[var(--red)]/25 bg-[var(--red)]/10 p-3 text-[13px] text-[var(--red)]"
                >
                  {error}
                </div>
              )}

              <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
                <div>
                  <label htmlFor="email" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--label-2)]" strokeWidth={1.75} />
                    <input
                      id="email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="apple-field !min-h-[44px] pl-10"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || !email}
                  className="apple-btn-primary !min-h-[46px] w-full !rounded-[12px] !text-[15px]"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Sending…
                    </>
                  ) : (
                    'Send Reset Link'
                  )}
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
