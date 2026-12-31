'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Store,
  User,
  ArrowRight,
  CheckCircle2,
  ShieldAlert,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { APP_URLS } from '@qrdine/ui/urls';
import { BrandMark } from '@/components/BrandMark';
import { CustomerTopBar } from '@/components/CustomerTopBar';

export default function RegisterPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'customer' | 'restaurant'>('customer');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [restaurantName, setRestaurantName] = useState('');
  const [city, setCity] = useState('Dhaka');
  const [address, setAddress] = useState('');
  const [planCode, setPlanCode] = useState<'starter' | 'growth' | 'pro'>('starter');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendBusy, setResendBusy] = useState(false);
  const [resendNotice, setResendNotice] = useState('');
  const [done, setDone] = useState<{
    slug?: string;
    requiresEmailConfirmation?: boolean;
    email?: string;
    mode?: 'customer' | 'restaurant';
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setResendNotice('');
    setLoading(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          fullName,
          email: normalizedEmail,
          phone,
          password,
          restaurantName: mode === 'restaurant' ? restaurantName : undefined,
          city: mode === 'restaurant' ? city : undefined,
          address: mode === 'restaurant' ? address : undefined,
          planCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Registration failed');
        setLoading(false);
        return;
      }
      if (data.requiresEmailConfirmation) {
        setDone({
          slug: data.slug,
          requiresEmailConfirmation: true,
          email: normalizedEmail,
          mode,
        });
        setLoading(false);
        return;
      }
      if (mode === 'customer') {
        router.push('/customer/orders');
        return;
      }
      setDone({ slug: data.slug, mode: 'restaurant' });
      setLoading(false);
    } catch {
      setError('Could not reach the server. Please try again.');
      setLoading(false);
    }
  }

  async function handleResend() {
    if (!done?.email) return;
    setResendBusy(true);
    setResendNotice('');
    try {
      const res = await fetch('/api/auth/supabase/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: done.email }),
      });
      const data = await res.json();
      setResendNotice(res.ok ? data.message || 'Confirmation email resent.' : data.error || 'Could not resend.');
    } catch {
      setResendNotice('Could not reach the server.');
    } finally {
      setResendBusy(false);
    }
  }

  return (
    <div className="ct-shell ct-themed-surface flex min-h-screen flex-col">
      <CustomerTopBar backHref="/" backLabel="Home" title="Create Account" />

      <main className="mx-auto flex w-full max-w-[480px] flex-1 flex-col justify-center px-4 py-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <Link href="/" aria-label="QR Dine Home" className="transition hover:scale-105">
            <BrandMark className="h-12 w-12 text-[#FF943B]" />
          </Link>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.06em] text-[#FF943B]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#3ECF8E]" />
            Supabase Auth
          </span>
          <h1 className="font-display mt-2.5 text-[36px] leading-none text-[#FF943B]">
            {done?.requiresEmailConfirmation
              ? 'Check Your Email'
              : done
                ? 'Workspace Ready'
                : 'Join QR Dine'}
          </h1>
          <p className="mt-2 text-[14px] text-white/75">
            {done?.requiresEmailConfirmation
              ? 'Confirm your email via the Supabase verification link to sign in.'
              : done
                ? 'Your restaurant is ready for setup while verification completes.'
                : 'Create a diner account for rewards or onboard your restaurant.'}
          </p>
        </div>

        <div className={done ? 'rounded-[30px] bg-[#DE950C] p-6 text-black' : 'fd-card-maroon p-6'}>
          {done ? (
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-black text-[#FF943B]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              {done.requiresEmailConfirmation ? (
                <>
                  <p className="mt-4 text-[14px] font-medium leading-relaxed text-black/85">
                    We sent a Supabase confirmation link to{' '}
                    <span className="font-bold text-black">{done.email}</span>.
                    {done.slug ? (
                      <>
                        {' '}
                        Your restaurant workspace{' '}
                        <span className="font-mono font-bold text-black">{done.slug}</span> is
                        reserved and ready once confirmed.
                      </>
                    ) : null}
                  </p>
                  {resendNotice && (
                    <p className="mt-3 rounded-[14px] bg-black/10 px-3 py-2 text-[12px] font-bold text-black">
                      {resendNotice}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={resendBusy}
                    onClick={() => void handleResend()}
                    className="mt-5 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full border border-black bg-transparent px-4 text-[14px] font-bold text-black hover:bg-black/10 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-4 w-4 ${resendBusy ? 'animate-spin' : ''}`} />
                    {resendBusy ? 'Resending…' : 'Resend Confirmation Email'}
                  </button>
                  <Link href="/login" className="fd-pill-white mt-3 min-h-[50px] w-full text-[15px]">
                    Go to Sign In
                    <ArrowRight className="h-4 w-4" strokeWidth={2.4} />
                  </Link>
                </>
              ) : (
                <>
                  <p className="mt-4 text-[14px] font-medium leading-relaxed text-black/85">
                    Workspace <span className="font-mono font-bold text-black">{done.slug}</span> has been
                    created with a 14-day trial. Once approved by a Platform Super Admin, your QR menu
                    goes live immediately.
                  </p>
                  <a href={APP_URLS.admin} className="fd-pill-white mt-6 min-h-[50px] w-full text-[15px]">
                    Open Restaurant Setup
                    <ArrowRight className="h-4 w-4" strokeWidth={2.4} />
                  </a>
                </>
              )}
            </div>
          ) : (
            <>
              <div role="group" aria-label="Account Type" className="mb-5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('customer')}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full text-[13px] font-bold transition ${
                    mode === 'customer' ? 'bg-[#FF943B] text-black' : 'bg-[#530901] text-white/80'
                  }`}
                >
                  <User className="h-4 w-4" strokeWidth={2.2} />
                  Customer
                </button>
                <button
                  type="button"
                  onClick={() => setMode('restaurant')}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full text-[13px] font-bold transition ${
                    mode === 'restaurant' ? 'bg-[#FF943B] text-black' : 'bg-[#530901] text-white/80'
                  }`}
                >
                  <Store className="h-4 w-4" strokeWidth={2.2} />
                  Restaurant
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2 rounded-[16px] bg-[#530901] p-3.5 text-[13px] text-[#FF943B]"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.04em] text-white/75">
                    Full Name
                  </label>
                  <input
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ayman Chowdhury"
                    className="fd-input-dark"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.04em] text-white/75">
                      Email
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="fd-input-dark"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.04em] text-white/75">
                      Phone
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+88017..."
                      className="fd-input-dark"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.04em] text-white/75">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="fd-input-dark"
                  />
                </div>

                {mode === 'restaurant' && (
                  <div className="space-y-3.5 border-t border-white/12 pt-4">
                    <div>
                      <label className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.04em] text-white/75">
                        Restaurant Name
                      </label>
                      <input
                        required
                        minLength={2}
                        value={restaurantName}
                        onChange={(e) => setRestaurantName(e.target.value)}
                        placeholder="Spice House Dhaka"
                        className="fd-input-dark"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.04em] text-white/75">
                          City
                        </label>
                        <input
                          required
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="Dhaka"
                          className="fd-input-dark"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.04em] text-white/75">
                          Plan
                        </label>
                        <select
                          value={planCode}
                          onChange={(e) => setPlanCode(e.target.value as 'starter' | 'growth' | 'pro')}
                          className="fd-input-dark"
                        >
                          <option value="starter">Starter</option>
                          <option value="growth">Growth</option>
                          <option value="pro">Pro Enterprise</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.04em] text-white/75">
                        Address
                      </label>
                      <input
                        required
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="House 12, Road 11, Banani"
                        className="fd-input-dark"
                      />
                    </div>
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
                      Creating Account…
                    </>
                  ) : (
                    <>
                      {mode === 'customer' ? 'Create Account' : 'Register Restaurant'}
                      <ArrowRight className="h-4 w-4" strokeWidth={2.4} />
                    </>
                  )}
                </button>
              </form>

              <p className="mt-5 text-center text-[13px] text-white/75">
                Already have an account?{' '}
                <Link href="/login" className="font-bold text-[#FF943B] hover:underline">
                  Sign In
                </Link>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
