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
    <div className="ct-shell ct-themed-surface flex min-h-screen flex-col">
      <CustomerTopBar backHref="/login" backLabel="Sign In" title="Reset Password" />

      <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-4 py-10">
        <div className={sent ? 'rounded-[30px] bg-[#DE950C] p-7 text-center text-black' : 'fd-card-maroon p-6 sm:p-7'}>
          {sent ? (
            <div>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-black text-[#FF943B]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="font-display mt-4 text-[28px] leading-none text-black">
                Check Your Email
              </h1>
              <p className="mt-2.5 text-[14px] font-medium leading-relaxed text-black/80">
                If an account exists for <strong className="text-black">{email}</strong>, we sent a
                reset link. Check your inbox and spam folder.
              </p>
              <p className="mt-3 text-[12px] font-semibold text-black/65">The link expires in 1 hour.</p>
              <Link href="/login" className="fd-pill-white mt-6 min-h-[48px] w-full text-[14px]">
                <ArrowLeft className="h-4 w-4" />
                Back to Sign In
              </Link>
            </div>
          ) : (
            <>
              <h1 className="font-display text-[30px] leading-none text-[#FF943B]">
                Forgot Password?
              </h1>
              <p className="mt-2 text-[14px] text-white/75">
                Enter your email address and we’ll send a secure reset link.
              </p>

              {error && (
                <div role="alert" className="mt-4 rounded-[16px] bg-[#530901] p-3.5 text-[13px] text-[#FF943B]">
                  {error}
                </div>
              )}

              <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
                <div>
                  <label htmlFor="email" className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.04em] text-white/75">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-white/60" strokeWidth={2} />
                    <input
                      id="email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="fd-input-dark pl-10"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || !email}
                  className="fd-pill-white min-h-[50px] w-full text-[15px]"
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
