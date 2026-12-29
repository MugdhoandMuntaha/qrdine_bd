'use client';

import React, { useEffect, useState } from 'react';
import {
  QrCode,
  Lock,
  Mail,
  ArrowRight,
  ShieldAlert,
  User,
  Phone,
  Store,
  CheckCircle2,
  Sparkles,
  KeyRound,
  RefreshCw,
} from 'lucide-react';
import { APP_URLS } from './urls';
import { ThemeSwitcher } from './ThemeSwitcher';

export interface DemoAccount {
  label: string;
  email: string;
  pass: string;
}

export type PortalMode = 'admin' | 'staff' | 'kitchen' | 'super_admin';

interface PublicRestaurantOption {
  id: string;
  slug: string;
  name: string;
  city: string | null;
}

export function PortalLoginForm({
  title,
  subtitle,
  accentLabel,
  demoAccounts,
  redirectTo = '/',
  portalMode = 'admin',
  initialTab = 'login',
}: {
  title: string;
  subtitle: string;
  accentLabel: string;
  demoAccounts: DemoAccount[];
  redirectTo?: string;
  portalMode?: PortalMode;
  initialTab?: 'login' | 'signup';
}) {
  const allowSignup = portalMode !== 'staff' && portalMode !== 'kitchen';
  const [activeTab, setActiveTab] = useState<'login' | 'signup'>(allowSignup ? initialTab : 'login');

  // Sign In state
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

  // Sign Up state
  const [fullName, setFullName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [restaurantName, setRestaurantName] = useState('');
  const [city, setCity] = useState('Dhaka');
  const [address, setAddress] = useState('');
  const [planCode, setPlanCode] = useState<'starter' | 'growth' | 'pro'>('starter');
  const [restaurants, setRestaurants] = useState<PublicRestaurantOption[]>([]);
  const [restaurantSlug, setRestaurantSlug] = useState('');
  const [staffRole, setStaffRole] = useState<'waiter' | 'cashier' | 'manager'>('waiter');
  const [inviteCode, setInviteCode] = useState('');
  const [signupResult, setSignupResult] = useState<{
    requiresEmailConfirmation?: boolean;
    pendingApproval?: boolean;
    message?: string;
    email?: string;
  } | null>(null);

  useEffect(() => {
    if (!allowSignup || activeTab !== 'signup') return;
    let cancelled = false;
    fetch('/api/public/restaurants')
      .then((res) => (res.ok ? res.json() : { restaurants: [] }))
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data.restaurants) ? (data.restaurants as PublicRestaurantOption[]) : [];
        setRestaurants(list);
        if (list.length > 0 && !restaurantSlug) {
          setRestaurantSlug(list[0].slug);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [allowSignup, activeTab, restaurantSlug]);

  async function submitLogin(loginEmail: string, loginPass: string) {
    setError('');
    setNeedsConfirmationEmail('');
    setResendNotice('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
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

      if (portalMode === 'super_admin' && !data.user?.isSuperAdmin) {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
        setError('This account does not have Super Admin privileges. Sign in with a Super Admin account.');
        setLoading(false);
        return;
      }

      if (
        !allowSignup &&
        !data.user?.isSuperAdmin &&
        (!Array.isArray(data.user?.memberships) || data.user.memberships.length === 0)
      ) {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
        setError('This account is not assigned to any restaurant. Ask your Restaurant Admin to configure your access.');
        setLoading(false);
        return;
      }

      window.location.assign(redirectTo);
    } catch {
      setError('Could not reach the server. Check your connection and retry.');
      setLoading(false);
    }
  }

  async function handleResend(targetEmail: string) {
    if (!targetEmail) return;
    setResendBusy(true);
    setResendNotice('');
    setError('');
    try {
      const res = await fetch('/api/auth/supabase/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not resend confirmation email.');
      } else {
        setResendNotice(data.message || 'Confirmation email resent.');
      }
    } catch {
      setError('Could not reach the server to resend email.');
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
      const res = await fetch('/api/auth/supabase/magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: target, nextPath: redirectTo }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not send Supabase sign-in link.');
      } else {
        setMagicSent(data.message || 'Check your email for your Supabase sign-in link.');
      }
    } catch {
      setError('Could not reach the server.');
    } finally {
      setMagicBusy(false);
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setResendNotice('');
    setLoading(true);
    try {
      const registerMode =
        portalMode === 'admin'
          ? 'restaurant'
          : portalMode === 'staff'
            ? 'staff'
            : portalMode === 'kitchen'
              ? 'kitchen'
              : 'super_admin';

      const payload: Record<string, unknown> = {
        mode: registerMode,
        fullName: fullName.trim(),
        email: signupEmail.trim().toLowerCase(),
        phone: phone.trim(),
        password: signupPassword,
      };

      if (portalMode === 'admin') {
        payload.restaurantName = restaurantName.trim();
        payload.city = city.trim() || 'Dhaka';
        payload.address = address.trim();
        payload.planCode = planCode;
      } else if (portalMode === 'staff') {
        payload.restaurantSlug = restaurantSlug.trim();
        payload.staffRole = staffRole;
      } else if (portalMode === 'kitchen') {
        payload.restaurantSlug = restaurantSlug.trim();
        payload.staffRole = 'kitchen';
      } else if (portalMode === 'super_admin' && inviteCode.trim()) {
        payload.inviteCode = inviteCode.trim();
      }

      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Sign up failed');
        setLoading(false);
        return;
      }

      if (data.requiresEmailConfirmation || data.pendingApproval) {
        setSignupResult({
          requiresEmailConfirmation: Boolean(data.requiresEmailConfirmation),
          pendingApproval: Boolean(data.pendingApproval),
          message:
            data.message ||
            (data.requiresEmailConfirmation
              ? 'Check your email inbox to confirm your Supabase account before signing in.'
              : 'Your account has been created and is awaiting approval.'),
          email: signupEmail.trim().toLowerCase(),
        });
        setLoading(false);
        return;
      }

      window.location.assign(redirectTo);
    } catch {
      setError('Could not reach the server. Check your connection and retry.');
      setLoading(false);
    }
  }

  const signupHeading =
    portalMode === 'admin'
      ? 'Register Restaurant'
      : portalMode === 'staff'
        ? 'Request Staff Account'
        : portalMode === 'kitchen'
          ? 'Request Kitchen Account'
          : 'Super Admin Sign Up';

  const signupSubtitle =
    portalMode === 'admin'
      ? 'Create your owner account with Supabase Auth and launch a 14-day trial workspace.'
      : portalMode === 'staff'
        ? 'Sign up with Supabase Auth to join your restaurant team. Admin approval activates POS access.'
        : portalMode === 'kitchen'
          ? 'Sign up with Supabase Auth for KDS access. Admin approval activates your station view.'
          : 'Create a platform account with Supabase Auth. An access code or existing Super Admin approval is required.';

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
          <div className="mb-4 flex items-center justify-between gap-2">
            {allowSignup ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Supabase Auth
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                <Lock className="h-3 w-3" />
                Admin Managed
              </span>
            )}
          </div>

          {/* Segmented Sign In / Sign Up Switcher (hidden for Admin-managed Staff & KDS portals) */}
          {allowSignup && (
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="mb-5 grid grid-cols-2 rounded-[12px] bg-[var(--fill-2)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'login'}
                onClick={() => {
                  setActiveTab('login');
                  setError('');
                  setSignupResult(null);
                }}
                className={`min-h-[36px] rounded-[9px] text-[13px] font-semibold transition ${
                  activeTab === 'login'
                    ? 'bg-[var(--bg-cell)] text-[var(--label)] shadow-sm'
                    : 'text-[var(--label-2)] hover:text-[var(--label)]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'signup'}
                onClick={() => {
                  setActiveTab('signup');
                  setError('');
                  setNeedsConfirmationEmail('');
                  setResendNotice('');
                }}
                className={`min-h-[36px] rounded-[9px] text-[13px] font-semibold transition ${
                  activeTab === 'signup'
                    ? 'bg-[var(--bg-cell)] text-[var(--label)] shadow-sm'
                    : 'text-[var(--label-2)] hover:text-[var(--label)]'
                }`}
              >
                Sign Up
              </button>
            </div>
          )}

          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--label)]">
            {activeTab === 'login' ? title : signupHeading}
          </h1>
          <p className="mt-1 text-[14px] text-[var(--label-2)]">
            {activeTab === 'login' ? subtitle : signupSubtitle}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 flex flex-col gap-2 rounded-[12px] border border-[var(--red)]/25 bg-[var(--red)]/10 p-3 text-[13px] text-[var(--red)]"
            >
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
              {needsConfirmationEmail && (
                <button
                  type="button"
                  disabled={resendBusy}
                  onClick={() => void handleResend(needsConfirmationEmail)}
                  className="inline-flex w-fit items-center gap-1.5 rounded-[8px] border border-[var(--red)]/30 bg-[var(--bg-cell)] px-2.5 py-1 text-[12px] font-semibold text-[var(--label)] hover:bg-[var(--fill-2)] disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${resendBusy ? 'animate-spin' : ''}`} />
                  {resendBusy ? 'Resending…' : 'Resend confirmation email'}
                </button>
              )}
            </div>
          )}

          {resendNotice && (
            <div className="mt-4 flex items-start gap-2 rounded-[12px] border border-emerald-500/25 bg-emerald-500/10 p-3 text-[13px] text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{resendNotice}</span>
            </div>
          )}

          {activeTab === 'login' ? (
            <>
              <form
                className="mt-6 space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitLogin(email, password);
                }}
              >
                <div>
                  <label htmlFor="portal-email" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--label-2)]" strokeWidth={1.75} />
                    <input
                      id="portal-email"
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
                  <label htmlFor="portal-password" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--label-2)]" strokeWidth={1.75} />
                    <input
                      id="portal-password"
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
                    <label htmlFor="portal-totp" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                      Two-Factor Code
                    </label>
                    <input
                      id="portal-totp"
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

              {allowSignup ? (
                /* Toggleable Supabase Email Magic Link */
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMagicLink((prev) => !prev);
                      setMagicSent('');
                      setError('');
                      if (!magicEmail && email) setMagicEmail(email);
                    }}
                    className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-[10px] border border-[var(--separator)] bg-[var(--fill-2)]/40 px-3 text-[13px] font-medium text-[var(--label-2)] transition hover:border-[var(--accent)]/40 hover:text-[var(--label)]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    {showMagicLink ? 'Hide Email Link Sign In' : 'Sign in with Supabase Email Link'}
                  </button>

                  {showMagicLink && (
                    <form
                      onSubmit={handleSendMagicLink}
                      className="mt-3 space-y-2.5 rounded-[12px] border border-[var(--separator)] bg-[var(--fill-2)]/30 p-3.5"
                    >
                      <label htmlFor="portal-magic-email" className="block text-[12px] font-medium text-[var(--label-2)]">
                        Passwordless sign-in link via Supabase
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="portal-magic-email"
                          type="email"
                          required
                          value={magicEmail}
                          onChange={(e) => setMagicEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="apple-field !min-h-[38px] flex-1 !text-[13px]"
                        />
                        <button
                          type="submit"
                          disabled={magicBusy}
                          className="apple-btn-primary !min-h-[38px] shrink-0 !px-3.5 !text-[13px]"
                        >
                          {magicBusy ? 'Sending…' : 'Send'}
                        </button>
                      </div>
                      {magicSent && (
                        <p className="text-[12px] font-medium text-emerald-600 dark:text-emerald-400">
                          {magicSent}
                        </p>
                      )}
                    </form>
                  )}
                </div>
              ) : (
                <div className="mt-4 rounded-[12px] border border-[var(--separator)] bg-[var(--fill-2)]/45 px-3.5 py-3 text-[12.5px] leading-relaxed text-[var(--label-2)]">
                  Accounts and temporary passwords are configured by your Restaurant Admin. You can change your temporary password right after signing in.
                </div>
              )}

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
            </>
          ) : signupResult ? (
            <div className="mt-6 space-y-4 rounded-[14px] border border-[var(--separator)] bg-[var(--fill-2)]/35 p-5 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="text-[16px] font-semibold text-[var(--label)]">
                {signupResult.requiresEmailConfirmation
                  ? 'Confirm Your Email'
                  : 'Account Created'}
              </h2>
              <p className="text-[13px] leading-relaxed text-[var(--label-2)]">
                {signupResult.message}
              </p>
              {signupResult.requiresEmailConfirmation && signupResult.email && (
                <button
                  type="button"
                  disabled={resendBusy}
                  onClick={() => void handleResend(signupResult.email!)}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-[10px] border border-[var(--separator)] bg-[var(--bg-cell)] px-3 text-[13px] font-semibold text-[var(--label)] hover:bg-[var(--fill-2)] disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${resendBusy ? 'animate-spin' : ''}`} />
                  {resendBusy ? 'Resending…' : 'Resend Confirmation Email'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSignupResult(null);
                  setActiveTab('login');
                  if (signupResult.email) setEmail(signupResult.email);
                }}
                className="apple-btn-primary !min-h-[42px] w-full !text-[14px]"
              >
                Back to Sign In
              </button>
            </div>
          ) : (
            <form className="mt-6 space-y-3.5" onSubmit={handleSignup}>
              <div>
                <label htmlFor="su-name" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                  Full Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--label-2)]" strokeWidth={1.75} />
                  <input
                    id="su-name"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ayman Chowdhury"
                    className="apple-field !min-h-[42px] pl-10"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="su-email" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                    Email
                  </label>
                  <input
                    id="su-email"
                    type="email"
                    required
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="apple-field !min-h-[42px]"
                  />
                </div>
                <div>
                  <label htmlFor="su-phone" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                    Phone
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--label-2)]" strokeWidth={1.75} />
                    <input
                      id="su-phone"
                      type="tel"
                      required
                      minLength={6}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+88017..."
                      className="apple-field !min-h-[42px] pl-9"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="su-pass" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--label-2)]" strokeWidth={1.75} />
                  <input
                    id="su-pass"
                    type="password"
                    required
                    minLength={8}
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    placeholder="Min. 8 chars (letter + number)"
                    className="apple-field !min-h-[42px] pl-10"
                  />
                </div>
              </div>

              {portalMode === 'admin' && (
                <div className="space-y-3 border-t border-[var(--separator)] pt-3.5">
                  <div>
                    <label htmlFor="su-rest-name" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                      Restaurant Name
                    </label>
                    <div className="relative">
                      <Store className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--label-2)]" strokeWidth={1.75} />
                      <input
                        id="su-rest-name"
                        required
                        minLength={2}
                        value={restaurantName}
                        onChange={(e) => setRestaurantName(e.target.value)}
                        placeholder="Spice House Dhaka"
                        className="apple-field !min-h-[42px] pl-10"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="su-city" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                        City
                      </label>
                      <input
                        id="su-city"
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Dhaka"
                        className="apple-field !min-h-[42px]"
                      />
                    </div>
                    <div>
                      <label htmlFor="su-plan" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                        Plan
                      </label>
                      <select
                        id="su-plan"
                        value={planCode}
                        onChange={(e) => setPlanCode(e.target.value as 'starter' | 'growth' | 'pro')}
                        className="apple-field !min-h-[42px]"
                      >
                        <option value="starter">Starter</option>
                        <option value="growth">Growth</option>
                        <option value="pro">Pro Enterprise</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="su-addr" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                      Address
                    </label>
                    <input
                      id="su-addr"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="House 12, Road 11, Banani"
                      className="apple-field !min-h-[42px]"
                    />
                  </div>
                </div>
              )}

              {(portalMode === 'staff' || portalMode === 'kitchen') && (
                <div className="space-y-3 border-t border-[var(--separator)] pt-3.5">
                  <div>
                    <label htmlFor="su-slug" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                      Restaurant
                    </label>
                    {restaurants.length > 0 ? (
                      <select
                        id="su-slug"
                        required
                        value={restaurantSlug}
                        onChange={(e) => setRestaurantSlug(e.target.value)}
                        className="apple-field !min-h-[42px]"
                      >
                        {restaurants.map((r) => (
                          <option key={r.id} value={r.slug}>
                            {r.name} ({r.slug})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id="su-slug"
                        required
                        value={restaurantSlug}
                        onChange={(e) => setRestaurantSlug(e.target.value)}
                        placeholder="e.g. demo-bistro"
                        className="apple-field !min-h-[42px]"
                      />
                    )}
                  </div>
                  {portalMode === 'staff' && (
                    <div>
                      <label htmlFor="su-role" className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                        Requested Role
                      </label>
                      <select
                        id="su-role"
                        value={staffRole}
                        onChange={(e) => setStaffRole(e.target.value as 'waiter' | 'cashier' | 'manager')}
                        className="apple-field !min-h-[42px]"
                      >
                        <option value="waiter">Waiter</option>
                        <option value="cashier">Cashier (POS)</option>
                        <option value="manager">Manager</option>
                      </select>
                    </div>
                  )}
                </div>
              )}

              {portalMode === 'super_admin' && (
                <div className="space-y-2 border-t border-[var(--separator)] pt-3.5">
                  <label htmlFor="su-invite" className="mb-1 block text-[13px] font-medium text-[var(--label-2)]">
                    Super Admin Access Code <span className="font-normal opacity-75">(optional)</span>
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--label-2)]" strokeWidth={1.75} />
                    <input
                      id="su-invite"
                      type="password"
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value)}
                      placeholder="Enter access code if provided"
                      className="apple-field !min-h-[42px] pl-10"
                    />
                  </div>
                  <p className="text-[12px] text-[var(--label-2)]">
                    Without a valid access code, an existing Super Admin must grant platform access after signup.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="apple-btn-primary !min-h-[44px] w-full !text-[15px]"
              >
                {loading ? 'Creating Account…' : 'Create Account'}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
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
