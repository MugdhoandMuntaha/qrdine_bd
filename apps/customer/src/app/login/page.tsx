'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { QrCode, Lock, Mail, ArrowRight, ShieldAlert, Loader2 } from 'lucide-react';
import { APP_URLS } from '@qrdine/ui/urls';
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

  async function submitLogin(loginEmail: string, loginPass: string, redirectHint?: string) {
    setError('');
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

  return (
    <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-4 py-10">
      <div className="mb-6 flex flex-col items-center text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-[var(--accent-fill)] text-white shadow-sm">
          <QrCode className="h-6 w-6" strokeWidth={2} />
        </div>
        <h1 className="mt-4 text-[24px] font-semibold tracking-[-0.02em] text-[var(--label)]">
          Sign In to QR Dine
        </h1>
        <p className="mt-1 text-[14px] text-[var(--label-2)]">
          View your orders, bookings, loyalty rewards, or workspace.
        </p>
      </div>

      <div className="apple-card p-6">
        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-[12px] border border-[var(--red)]/25 bg-[var(--red)]/10 p-3 text-[13px] text-[var(--red)]"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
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

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="password" className="text-[13px] font-medium text-[var(--label-2)]">
                Password
              </label>
              <Link href="/forgot-password" className="text-[12px] font-medium text-[var(--accent-text)] hover:underline">
                Forgot Password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--label-2)]" strokeWidth={1.75} />
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="apple-field !min-h-[44px] pl-10"
              />
            </div>
          </div>

          {needs2fa && (
            <div>
              <label htmlFor="totp" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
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
                className="apple-field !min-h-[44px] tracking-widest"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="apple-btn-primary !min-h-[46px] w-full !rounded-[12px] !text-[15px]"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing In…
              </>
            ) : (
              <>
                Sign In
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <p className="mt-5 text-center text-[13px] text-[var(--label-2)]">
          New to QR Dine?{' '}
          <Link href="/register" className="font-semibold text-[var(--accent-text)] hover:underline">
            Create Account
          </Link>
        </p>
      </div>

      {process.env.NODE_ENV !== 'production' && (
        <div className="apple-card mt-5 overflow-hidden">
          <div className="border-b border-[var(--separator)] px-4 py-2.5 text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
            Quick Demo Access
          </div>
          <div className="divide-y divide-[var(--separator)]">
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
                className="flex min-h-[44px] w-full items-center justify-between gap-2 px-4 py-2 text-left text-[13px] transition hover:bg-[var(--fill-2)]/50 disabled:opacity-50"
              >
                <span className="font-medium text-[var(--label)]">{acc.label}</span>
                <span className="truncate font-mono text-[12px] text-[var(--label-2)]">{acc.email}</span>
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
    <div className="flex min-h-screen flex-col text-[var(--label)]">
      <CustomerTopBar backHref="/" backLabel="Home" title="Sign In" />
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-text)]" />
          </div>
        }
      >
        <LoginFormInner />
      </Suspense>
    </div>
  );
}
