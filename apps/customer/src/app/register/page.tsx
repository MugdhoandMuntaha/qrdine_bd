'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { QrCode, Store, User, ArrowRight, CheckCircle2, ShieldAlert, Loader2 } from 'lucide-react';
import { APP_URLS } from '@qrdine/ui/urls';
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
  const [done, setDone] = useState<{ slug?: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          fullName,
          email,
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
      if (mode === 'customer') {
        router.push('/customer/orders');
        return;
      }
      setDone({ slug: data.slug });
      setLoading(false);
    } catch {
      setError('Could not reach the server. Please try again.');
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col text-[var(--label)]">
      <CustomerTopBar backHref="/" backLabel="Home" title="Create Account" />

      <main className="mx-auto flex w-full max-w-[480px] flex-1 flex-col justify-center px-4 py-10">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-[var(--accent-fill)] text-white shadow-sm">
            <QrCode className="h-6 w-6" strokeWidth={2} />
          </div>
          <h1 className="mt-4 text-[24px] font-semibold tracking-[-0.02em] text-[var(--label)]">
            {done ? 'Restaurant Registered' : 'Join QR Dine'}
          </h1>
          <p className="mt-1 text-[14px] text-[var(--label-2)]">
            {done
              ? 'Your workspace is ready for setup while verification completes.'
              : 'Create a diner account for rewards or onboard your restaurant.'}
          </p>
        </div>

        <div className="apple-card p-6">
          {done ? (
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--green)]/12 text-[var(--green)]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <p className="mt-4 text-[14px] leading-relaxed text-[var(--label-2)]">
                Workspace <span className="font-mono font-semibold text-[var(--label)]">{done.slug}</span>{' '}
                has been created with a 14-day trial. Once approved by a Platform Super Admin, your QR
                menu goes live immediately.
              </p>
              <a
                href={APP_URLS.admin}
                className="apple-btn-primary mt-6 !min-h-[46px] w-full !rounded-[12px] !text-[15px]"
              >
                Open Restaurant Setup
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          ) : (
            <>
              <div role="group" aria-label="Account Type" className="apple-segmented mb-5 grid w-full grid-cols-2">
                <button
                  type="button"
                  aria-pressed={mode === 'customer'}
                  onClick={() => setMode('customer')}
                  className="apple-segmented-btn !min-h-[36px]"
                >
                  <User className="h-3.5 w-3.5" />
                  Customer
                </button>
                <button
                  type="button"
                  aria-pressed={mode === 'restaurant'}
                  onClick={() => setMode('restaurant')}
                  className="apple-segmented-btn !min-h-[36px]"
                >
                  <Store className="h-3.5 w-3.5" />
                  Restaurant
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2 rounded-[12px] border border-[var(--red)]/25 bg-[var(--red)]/10 p-3 text-[13px] text-[var(--red)]"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                    Full Name
                  </label>
                  <input
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ayman Chowdhury"
                    className="apple-field !min-h-[44px]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                      Email
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="apple-field !min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                      Phone
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+88017..."
                      className="apple-field !min-h-[44px]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="apple-field !min-h-[44px]"
                  />
                </div>

                {mode === 'restaurant' && (
                  <div className="space-y-3.5 border-t border-[var(--separator)] pt-4">
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                        Restaurant Name
                      </label>
                      <input
                        required
                        minLength={2}
                        value={restaurantName}
                        onChange={(e) => setRestaurantName(e.target.value)}
                        placeholder="Spice House Dhaka"
                        className="apple-field !min-h-[44px]"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                          City
                        </label>
                        <input
                          required
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="Dhaka"
                          className="apple-field !min-h-[44px]"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                          Plan
                        </label>
                        <select
                          value={planCode}
                          onChange={(e) => setPlanCode(e.target.value as 'starter' | 'growth' | 'pro')}
                          className="apple-field !min-h-[44px]"
                        >
                          <option value="starter">Starter</option>
                          <option value="growth">Growth</option>
                          <option value="pro">Pro Enterprise</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[var(--label-2)]">
                        Address
                      </label>
                      <input
                        required
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="House 12, Road 11, Banani"
                        className="apple-field !min-h-[44px]"
                      />
                    </div>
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
                      Creating Account…
                    </>
                  ) : (
                    <>
                      {mode === 'customer' ? 'Create Account' : 'Register Restaurant'}
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              <p className="mt-5 text-center text-[13px] text-[var(--label-2)]">
                Already have an account?{' '}
                <Link href="/login" className="font-semibold text-[var(--accent-text)] hover:underline">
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
