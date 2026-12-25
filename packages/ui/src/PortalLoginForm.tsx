'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { QrCode, Lock, Mail, ArrowRight, ShieldAlert } from 'lucide-react';
import { APP_URLS } from './urls';
import { ThemeSwitcher } from './ThemeSwitcher';

export interface DemoAccount {
  label: string;
  email: string;
  pass: string;
}

export function PortalLoginForm({
  title,
  subtitle,
  accentLabel,
  demoAccounts,
  redirectTo = '/',
}: {
  title: string;
  subtitle: string;
  accentLabel: string;
  demoAccounts: DemoAccount[];
  redirectTo?: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [needs2fa, setNeeds2fa] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submitLogin(loginEmail: string, loginPass: string) {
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

      router.push(redirectTo);
      router.refresh();
    } catch {
      setError('Could not reach the server. Check your connection and retry.');
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col justify-center bg-[var(--bg-grouped)] px-4 py-12 text-[var(--label)] sm:px-6">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <ThemeSwitcher />
      </div>

      <div className="mx-auto w-full max-w-md">
        <a href={APP_URLS.customer} className="mb-8 flex items-center justify-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--accent-fill)] text-white shadow-sm">
            <QrCode className="h-5 w-5" strokeWidth={2} />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--label)]">
              QR Dine
            </span>
            <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--accent-text)]">
              {accentLabel}
            </span>
          </div>
        </a>

        <div className="apple-card p-6 shadow-sm sm:p-8">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--label)]">{title}</h1>
          <p className="mt-1 text-[14px] text-[var(--label-2)]">{subtitle}</p>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-[12px] border border-[var(--red)]/25 bg-[var(--red)]/10 p-3 text-[13px] text-[var(--red)]"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form
            className="mt-6 space-y-4"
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
                  placeholder="name@restaurant.app"
                  className="apple-field !min-h-[44px] pl-10"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                Password
              </label>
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
              className="apple-btn-primary !min-h-[44px] w-full !text-[15px]"
            >
              {loading ? 'Signing In…' : 'Sign In'}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          {demoAccounts.length > 0 && (
            <div className="mt-6 border-t border-[var(--separator)] pt-5">
              <div className="text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
                Quick Demo Access
              </div>
              <div className="mt-2.5 space-y-2">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.pass);
                      void submitLogin(acc.email, acc.pass);
                    }}
                    className="flex min-h-[44px] w-full items-center justify-between rounded-[12px] border border-[var(--separator)] bg-[var(--fill-2)]/40 px-3.5 py-2 text-left text-[13px] transition hover:border-[var(--accent)]/50 hover:bg-[var(--accent-soft)] disabled:opacity-60"
                  >
                    <span className="font-semibold text-[var(--label)]">{acc.label}</span>
                    <span className="font-mono text-[12px] text-[var(--label-2)]">{acc.email}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mt-5 flex flex-wrap justify-between gap-2 border-t border-[var(--separator)] pt-4 text-[12px] text-[var(--label-2)]">
            <a href={APP_URLS.customer} className="hover:text-[var(--accent-text)] hover:underline">
              Customer
            </a>
            <a href={APP_URLS.admin} className="hover:text-[var(--accent-text)] hover:underline">
              Admin
            </a>
            <a href={APP_URLS.staff} className="hover:text-[var(--accent-text)] hover:underline">
              Staff POS
            </a>
            <a href={APP_URLS.kitchen} className="hover:text-[var(--accent-text)] hover:underline">
              Kitchen KDS
            </a>
            <a href={APP_URLS.superAdmin} className="hover:text-[var(--accent-text)] hover:underline">
              Super Admin
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
