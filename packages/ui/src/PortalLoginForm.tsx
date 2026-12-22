'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { QrCode, Lock, Mail, ArrowRight, ShieldAlert } from 'lucide-react';
import { APP_URLS } from './urls';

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
      setError('Network error. Please retry.');
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#FAF8F5] px-4 py-12 sm:px-6">
      <div className="mx-auto w-full max-w-md">
        <a href={APP_URLS.customer} className="mb-8 flex items-center justify-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C2410C] text-white">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-zinc-900">QR Dine</span>
            <span className="ml-2 rounded-md bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-[#C2410C]">
              {accentLabel}
            </span>
          </div>
        </a>

        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-xl font-bold text-zinc-900">{title}</h1>
          <p className="mt-1 text-sm text-zinc-500">{subtitle}</p>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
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
              <label htmlFor="email" className="block text-sm font-medium text-zinc-700">
                Email address
              </label>
              <div className="relative mt-1">
                <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-400" />
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@dhakaspice.app"
                  className="h-11 w-full rounded-xl border border-zinc-300 bg-white pl-10 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#C2410C] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-zinc-700">
                Password
              </label>
              <div className="relative mt-1">
                <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-400" />
                <input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="h-11 w-full rounded-xl border border-zinc-300 bg-white pl-10 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#C2410C] focus:outline-none"
                />
              </div>
            </div>

            {needs2fa && (
              <div>
                <label htmlFor="totp" className="block text-sm font-medium text-zinc-700">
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
                  className="mt-1 h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-sm tracking-widest text-zinc-900 focus:border-[#C2410C] focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#C2410C] px-4 text-sm font-semibold text-white transition hover:bg-[#9A3412] disabled:opacity-60"
            >
              {loading ? 'Signing in...' : 'Sign In'}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          {demoAccounts.length > 0 && (
            <div className="mt-6 border-t border-zinc-100 pt-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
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
                    className="flex w-full items-center justify-between rounded-xl border border-zinc-200 px-3 py-2 text-left text-xs transition hover:border-orange-300 hover:bg-orange-50/50 disabled:opacity-60"
                  >
                    <span className="font-semibold text-zinc-900">{acc.label}</span>
                    <span className="font-mono text-zinc-500">{acc.email}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mt-5 flex flex-wrap justify-between gap-2 border-t border-zinc-100 pt-4 text-xs text-zinc-500">
            <a href={APP_URLS.customer} className="hover:text-zinc-900 hover:underline">
              Customer Site
            </a>
            <a href={APP_URLS.admin} className="hover:text-zinc-900 hover:underline">
              Admin
            </a>
            <a href={APP_URLS.staff} className="hover:text-zinc-900 hover:underline">
              Staff POS
            </a>
            <a href={APP_URLS.kitchen} className="hover:text-zinc-900 hover:underline">
              Kitchen KDS
            </a>
            <a href={APP_URLS.superAdmin} className="hover:text-zinc-900 hover:underline">
              Super Admin
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
