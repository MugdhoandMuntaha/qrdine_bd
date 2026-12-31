'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Lock,
  Mail,
  ArrowRight,
  ShieldAlert,
  Loader2,
  Sparkles,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { APP_URLS } from '@qrdine/ui/urls';
import { BrandMark } from '@/components/BrandMark';
import { CustomerTopBar } from '@/components/CustomerTopBar';

const DEMO_ACCOUNTS = [
  { label: 'Customer Account', email: 'customer@qrdine.app', pass: 'Customer@123456', dest: '/customer/orders' },
  { label: 'Restaurant Owner', email: 'owner@dhakaspice.app', pass: 'Owner@123456', dest: APP_URLS.admin },
  { label: 'Manager', email: 'manager@dhakaspice.app', pass: 'Staff@123456', dest: APP_URLS.admin },
  { label: 'Cashier (POS)', email: 'cashier@dhakaspice.app', pass: 'Staff@123456', dest: APP_URLS.staff },
  { label: 'Kitchen Staff (KDS)', email: 'kitchen@dhakaspice.app', pass: 'Staff@123456', dest: APP_URLS.kitchen },
  { label: 'Waiter', email: 'waiter@dhakaspice.app', pass: 'Staff@123456', dest: APP_URLS.staff },
  { label: 'Super Admin', email: 'admin@qrdine.app', pass: 'Admin@123456', dest: APP_URLS.superAdmin },
];

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [needs2fa, setNeeds2fa] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [needsConfirmationEmail, setNeedsConfirmationEmail] = useState('');
  const [resendBusy, setResendBusy] = useState(false);
  const [resendNotice, setResendNotice] = useState('');

  // Magic Link state
  const [showMagicLink, setShowMagicLink] = useState(false);
  const [magicEmail, setMagicEmail] = useState('');
  const [magicBusy, setMagicBusy] = useState(false);
  const [magicSent, setMagicSent] = useState('');

  async function submitLogin(loginEmail: string, loginPass: string, redirectHint?: string) {
    setError('');
    setNeedsConfirmationEmail('');
    setResendNotice('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: loginEmail,
          password: loginPass,
          totpCode: needs2fa ? totpCode : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Sign in failed');
        if (data.code === 'EMAIL_NOT_CONFIRMED') {
          setNeedsConfirmationEmail(loginEmail.trim().toLowerCase());
        }
        setLoading(false);
        return;
      }
      if (data.requires2FA) {
        setNeeds2fa(true);
        setLoading(false);
        return;
      }

      const target = redirectHint || (nextPath && nextPath.startsWith('/') ? nextPath : undefined);
      if (target) {
        if (target.startsWith('http')) {
          window.location.href = target;
          return;
        }
        router.push(target);
      } else if (data.user?.isSuperAdmin) {
        window.location.href = APP_URLS.superAdmin;
        return;
      } else if (data.user?.memberships?.length > 0) {
        const role = data.user.memberships[0].roleCode;
        if (role === 'kitchen') window.location.href = APP_URLS.kitchen;
        else if (role === 'cashier' || role === 'waiter') window.location.href = APP_URLS.staff;
        else window.location.href = APP_URLS.admin;
        return;
      } else {
        router.push('/customer/orders');
      }
      router.refresh();
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
      setLoading(false);
    }
  }

  async function handleResendConfirmation() {
    if (!needsConfirmationEmail) return;
    setResendBusy(true);
    setResendNotice('');
    setError('');
    try {
      const res = await fetch('/api/auth/supabase/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: needsConfirmationEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not resend confirmation email.');
      } else {
        setResendNotice(data.message || 'Confirmation email resent.');
      }
    } catch {
      setError('Could not reach the server.');
    } finally {
      setResendBusy(false);
    }
  }

  async function handleSendMagicLink(e: React.FormEvent) {
    e.preventDefault();
    const target = (magicEmail || email).trim().toLowerCase();
    if (!target) {
      setError('Enter your email address first.');
      return;
    }
    setMagicBusy(true);
    setMagicSent('');
    setError('');
    try {
      const safeNext = nextPath && nextPath.startsWith('/') ? nextPath : '/customer/orders';
      const res = await fetch('/api/auth/supabase/magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: target, nextPath: safeNext }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not send sign-in link.');
      } else {
        setMagicSent(data.message || 'Check your email for your sign-in link.');
      }
    } catch {
      setError('Could not reach the server.');
    } finally {
      setMagicBusy(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-4 py-8">
      <div className="mb-6 flex flex-col items-center text-center">
        <Link href="/" aria-label="QR Dine Home" className="transition hover:scale-105">
          <BrandMark className="h-12 w-12 text-[#FF943B]" />
        </Link>
        <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.06em] text-[#FF943B]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#3ECF8E]" />
          Supabase Auth
        </span>
        <h1 className="font-display mt-2.5 text-[36px] leading-none text-[#FF943B]">
          Welcome Back
        </h1>
        <p className="mt-2 text-[14px] text-white/75">
          View your orders, bookings, loyalty rewards, or workspace.
        </p>
      </div>

      <div className="fd-card-maroon p-6">
        {error && (
          <div
            role="alert"
            className="mb-4 flex flex-col gap-2 rounded-[16px] bg-[#530901] p-3.5 text-[13px] text-[#FF943B]"
          >
            <div className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            {needsConfirmationEmail && (
              <button
                type="button"
                disabled={resendBusy}
                onClick={() => void handleResendConfirmation()}
                className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#FF943B] px-3 py-1 text-[12px] font-bold text-black hover:brightness-105 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${resendBusy ? 'animate-spin' : ''}`} />
                {resendBusy ? 'Resending…' : 'Resend Confirmation Email'}
              </button>
            )}
          </div>
        )}

        {resendNotice && (
          <div className="mb-4 flex items-start gap-2 rounded-[16px] bg-[#DE950C] p-3.5 text-[13px] font-semibold text-black">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{resendNotice}</span>
          </div>
        )}

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submitLogin(email, password);
          }}
        >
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

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="password" className="text-[12px] font-bold uppercase tracking-[0.04em] text-white/75">
                Password
              </label>
              <Link href="/forgot-password" className="text-[12px] font-semibold text-[#FF943B] hover:underline">
                Forgot Password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-white/60" strokeWidth={2} />
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="fd-input-dark pl-10"
              />
            </div>
          </div>

          {needs2fa && (
            <div>
              <label htmlFor="totp" className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.04em] text-white/75">
                Two-Factor Code
              </label>
              <input
                id="totp"
                type="text"
                inputMode="numeric"
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="123456"
                className="fd-input-dark tracking-widest"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="fd-pill-white min-h-[50px] w-full text-[15px]"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing In…
              </>
            ) : (
              <>
                Sign In
                <ArrowRight className="h-4 w-4" strokeWidth={2.4} />
              </>
            )}
          </button>
        </form>

        {/* Toggleable Supabase Email Magic Link */}
        <div className="mt-4">
          <button
            type="button"
            onClick={() => {
              setShowMagicLink((prev) => !prev);
              setMagicSent('');
              setError('');
              if (!magicEmail && email) setMagicEmail(email);
            }}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#530901] px-4 text-[13px] font-semibold text-white/90 transition hover:bg-black/40"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#FF943B]" />
            {showMagicLink ? 'Hide Email Magic Link' : 'Sign in with Email Magic Link'}
          </button>

          {showMagicLink && (
            <form
              onSubmit={handleSendMagicLink}
              className="mt-3 space-y-2.5 rounded-[18px] bg-[#530901] p-3.5"
            >
              <label htmlFor="magic-email" className="block text-[11px] font-bold uppercase tracking-[0.05em] text-white/70">
                Passwordless Link via Supabase
              </label>
              <div className="flex gap-2">
                <input
                  id="magic-email"
                  type="email"
                  required
                  value={magicEmail}
                  onChange={(e) => setMagicEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="fd-input-dark !min-h-[42px] flex-1 !py-2 !text-[13px]"
                />
                <button
                  type="submit"
                  disabled={magicBusy}
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-full bg-[#FF943B] px-4 text-[13px] font-bold text-black hover:brightness-105 disabled:opacity-60"
                >
                  {magicBusy ? '…' : 'Send'}
                </button>
              </div>
              {magicSent && (
                <p className="text-[12px] font-semibold text-[#DE950C]">{magicSent}</p>
              )}
            </form>
          )}
        </div>

        <p className="mt-5 text-center text-[13px] text-white/75">
          New to QR Dine?{' '}
          <Link href="/register" className="font-bold text-[#FF943B] hover:underline">
            Create Account
          </Link>
        </p>
      </div>

      {process.env.NODE_ENV !== 'production' && (
        <div className="fd-card-maroon mt-5 overflow-hidden">
          <div className="border-b border-white/12 px-5 py-3 text-[12px] font-bold uppercase tracking-[0.05em] text-[#FF943B]">
            Quick Demo Access
          </div>
          <div className="divide-y divide-white/10">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                disabled={loading}
                onClick={() => {
                  setEmail(acc.email);
                  setPassword(acc.pass);
                  void submitLogin(acc.email, acc.pass, acc.dest);
                }}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 px-5 py-2 text-left text-[13px] transition hover:bg-white/5 disabled:opacity-50"
              >
                <span className="font-semibold text-white">{acc.label}</span>
                <span className="truncate font-mono text-[12px] text-white/60">{acc.email}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}

export default function LoginPage() {
  return (
    <div className="ct-shell ct-themed-surface flex min-h-screen flex-col">
      <CustomerTopBar backHref="/" backLabel="Home" title="Sign In" />
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="ct-spinner h-7 w-7 animate-spin" />
          </div>
        }
      >
        <LoginFormInner />
      </Suspense>
    </div>
  );
}
