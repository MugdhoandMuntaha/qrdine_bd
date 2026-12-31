'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Gift,
  Lock,
  LogIn,
  LogOut,
  Mail,
  ShieldCheck,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import { CustomerTopBar } from '@/components/CustomerTopBar';
import { OrdersSkeleton } from '@/components/Skeletons';
import { TierProgressCard } from '@/components/TierBadge';
import { ConfirmDestructiveModal } from '@/components/ConfirmDestructiveModal';
import { GracefulErrorCard } from '@/components/ErrorBoundary';
import { useAutosave } from '@/lib/hooks';
import { validateBdPhone, validateField } from '@/lib/validation';
import { readLastRestaurantMenuHref } from '@/lib/lastRestaurant';
import { useCustomerTheme } from '@/lib/theme';

interface CustomerBooking {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_slug: string;
  party_size: number;
  reserved_for: string;
  duration_minutes: number;
  status: string;
  table_number: string | null;
  table_name: string | null;
  notes: string | null;
}

interface ProfileData {
  identity: {
    userId: string;
    email: string | null;
    phone: string | null;
    isActive: boolean;
    emailVerifiedAt: string | null;
    isVerifiedCustomer: boolean;
  } | null;
  globalProfile: {
    full_name: string;
    whatsapp_number: string | null;
    preferred_language: string;
    default_city: string | null;
    dietary_notes: string | null;
  } | null;
  tenantProfiles: Array<{
    customer_id: string;
    restaurant_id: string;
    restaurant_name: string;
    restaurant_slug: string;
    display_name: string | null;
    marketing_opt_in: boolean;
    spice_preference: number | null;
    total_orders: number;
    total_spent_poisha: number;
  }>;
  sessions: Array<{
    id: string;
    ipAddress: string | null;
    userAgent: string | null;
    createdAt: string;
    isCurrent: boolean;
  }>;
}

interface LoyaltyWalletData {
  accounts: Array<{
    id: string;
    restaurant_id: string;
    restaurant_name: string;
    points_balance: number;
    lifetime_points: number;
    tier: string;
    program_active: boolean | null;
  }>;
  rewards: Array<{
    id: string;
    restaurant_id: string;
    restaurant_name: string;
    name: string;
    description: string | null;
    points_required: number;
  }>;
  redemptions: Array<{
    id: string;
    restaurant_name: string;
    reward_name: string;
    points_spent: number;
    voucher_code: string;
    status: string;
  }>;
}

function fmt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
}

type ProfileTab = 'profile' | 'rewards' | 'bookings' | 'security';

const TABS: Array<{ id: ProfileTab; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }> = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'rewards', label: 'Rewards', icon: Gift },
  { id: 'bookings', label: 'Bookings', icon: Calendar },
  { id: 'security', label: 'Security', icon: ShieldCheck },
];

export default function CustomerProfilePage() {
  const theme = useCustomerTheme();
  const isLightTheme = theme === 'crispy_flame_cream' || theme === 'fresh_market_green';
  const router = useRouter();
  const [tab, setTab] = useState<ProfileTab>('profile');
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [wallet, setWallet] = useState<LoyaltyWalletData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmAction, setConfirmAction] = useState<'logout' | 'revoke_sessions' | null>(null);
  const [menuHref, setMenuHref] = useState('/');

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [defaultCity, setDefaultCity] = useState('');
  const [dietaryNotes, setDietaryNotes] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deactivateText, setDeactivateText] = useState('');

  const profileDraft = useMemo(
    () => ({ fullName, phone, whatsapp, defaultCity, dietaryNotes }),
    [fullName, phone, whatsapp, defaultCity, dietaryNotes]
  );

  const { status: autosaveStatus, clearDraft: clearProfileDraft } = useAutosave({
    storageKey: 'qrdine_profile_draft_v1',
    data: profileDraft,
    enabled: !loading && Boolean(profile),
    delayMs: 800,
  });

  const nameValidationError = validateField(fullName, {
    required: 'Full name is required.',
    minLength: { value: 2, message: 'Name must be at least 2 characters.' },
  });
  const phoneValidationError = validateBdPhone(phone, false);
  const whatsappValidationError = validateBdPhone(whatsapp, false);

  const loadAll = useCallback(async () => {
    setLoadError(null);
    try {
      const meRes = await fetch('/api/auth/me', { cache: 'no-store' });
      const me = await meRes.json();
      if (!me.authenticated) {
        setAuthenticated(false);
        return;
      }
      setAuthenticated(true);

      const [bkRes, profRes, loyRes] = await Promise.all([
        fetch('/api/public/customer/bookings', { cache: 'no-store' }),
        fetch('/api/public/customer/profile', { cache: 'no-store' }),
        fetch('/api/public/customer/loyalty', { cache: 'no-store' }),
      ]);

      if (bkRes.ok) {
        const b = await bkRes.json();
        setBookings(b.bookings || []);
      }
      if (loyRes.ok) {
        const lw: LoyaltyWalletData = await loyRes.json();
        setWallet(lw);
        try {
          const totalPts = (lw.accounts || []).reduce((sum, a) => sum + (a.points_balance || 0), 0);
          window.localStorage.setItem('qrdine_loyalty_points', String(totalPts));
          window.dispatchEvent(new Event('qrdine-context-updated'));
        } catch {
          // ignore
        }
      }
      if (profRes.ok) {
        const p: ProfileData = await profRes.json();
        setProfile(p);
        setFullName(p.globalProfile?.full_name ?? me.user.fullName ?? '');
        setPhone(p.identity?.phone ?? '');
        setWhatsapp(p.globalProfile?.whatsapp_number ?? '');
        setDefaultCity(p.globalProfile?.default_city ?? '');
        setDietaryNotes(p.globalProfile?.dietary_notes ?? '');
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load profile data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setMenuHref(readLastRestaurantMenuHref('/'));
    try {
      const requestedTab = new URLSearchParams(window.location.search).get('tab');
      if (
        requestedTab === 'profile' ||
        requestedTab === 'rewards' ||
        requestedTab === 'bookings' ||
        requestedTab === 'security'
      ) {
        setTab(requestedTab);
      }
    } catch {
      // ignore
    }
    void loadAll();
  }, [loadAll]);

  async function saveGlobalProfile(e: React.FormEvent) {
    e.preventDefault();
    if (nameValidationError || phoneValidationError || whatsappValidationError) {
      setMsg({
        type: 'err',
        text: nameValidationError || phoneValidationError || whatsappValidationError || 'Check fields.',
      });
      return;
    }
    setSavingProfile(true);
    setMsg(null);
    const prevProfile = profile;
    if (profile?.globalProfile) {
      setProfile({
        ...profile,
        globalProfile: {
          ...profile.globalProfile,
          full_name: fullName,
          whatsapp_number: whatsapp || null,
          default_city: defaultCity || null,
          dietary_notes: dietaryNotes || null,
        },
      });
    }
    try {
      const res = await fetch('/api/public/customer/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scope: 'global',
          fullName,
          phone: phone || null,
          whatsappNumber: whatsapp || null,
          defaultCity: defaultCity || null,
          dietaryNotes: dietaryNotes || null,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Could not update profile');
      clearProfileDraft();
      setMsg({ type: 'ok', text: 'Profile updated.' });
      await loadAll();
    } catch (err) {
      setProfile(prevProfile);
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Update failed' });
    } finally {
      setSavingProfile(false);
    }
  }

  async function toggleTenantMarketing(restaurantId: string, nextOptIn: boolean) {
    setMsg(null);
    const prevProfile = profile;
    if (profile) {
      setProfile({
        ...profile,
        tenantProfiles: profile.tenantProfiles.map((tp) =>
          tp.restaurant_id === restaurantId ? { ...tp, marketing_opt_in: nextOptIn } : tp
        ),
      });
    }
    const res = await fetch('/api/public/customer/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scope: 'tenant',
        restaurantId,
        marketingOptIn: nextOptIn,
      }),
    });
    const j = await res.json();
    if (!res.ok) {
      setProfile(prevProfile);
      setMsg({ type: 'err', text: j.error || 'Failed to update marketing preference' });
      return;
    }
    setMsg({
      type: 'ok',
      text: nextOptIn
        ? 'Subscribed to promotional emails for this restaurant.'
        : 'Unsubscribed from promotional emails for this restaurant.',
    });
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/public/customer/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'change_password', currentPassword, newPassword }),
    });
    const j = await res.json();
    if (!res.ok) {
      setMsg({ type: 'err', text: j.error || 'Password change failed' });
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setMsg({ type: 'ok', text: j.message || 'Password updated.' });
  }

  async function revokeOtherSessions() {
    setMsg(null);
    const prevProfile = profile;
    if (profile) {
      setProfile({
        ...profile,
        sessions: profile.sessions.filter((s) => s.isCurrent),
      });
    }
    const res = await fetch('/api/public/customer/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'revoke_other_sessions' }),
    });
    const j = await res.json();
    if (res.ok) {
      setMsg({ type: 'ok', text: j.message || 'Other sessions signed out.' });
    } else {
      setProfile(prevProfile);
      setMsg({ type: 'err', text: j.error || 'Failed to revoke sessions.' });
    }
  }

  async function deactivateAccount(e: React.FormEvent) {
    e.preventDefault();
    if (deactivateText !== 'DEACTIVATE') return;
    const res = await fetch('/api/public/customer/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'deactivate_account', confirmText: 'DEACTIVATE' }),
    });
    if (res.ok) {
      router.replace('/login');
    }
  }

  async function redeemReward(restaurantId: string, rewardId: string) {
    setMsg(null);
    const res = await fetch('/api/public/customer/loyalty', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        restaurantId,
        rewardId,
        idempotencyKey: `ui-redeem-${rewardId}-${crypto.randomUUID()}`,
      }),
    });
    const j = await res.json();
    if (!res.ok) {
      setMsg({ type: 'err', text: j.error || 'Could not redeem reward' });
      return;
    }
    setMsg({ type: 'ok', text: `Reward redeemed. Voucher code: ${j.voucherCode}` });
    await loadAll();
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login?next=/profile');
  }

  const cardCls = isLightTheme
    ? 'border border-black/10 bg-white text-[#1C1C1C]'
    : 'border border-white/14 bg-[#530901] text-white';

  const primaryBtnCls =
    theme === 'crispy_flame_cream'
      ? 'bg-[#E3430C] text-white hover:bg-[#c93808]'
      : theme === 'fresh_market_green'
        ? 'bg-[#03A601] text-white hover:bg-[#028a01]'
        : 'bg-[#FF943B] text-black hover:bg-[#FFA65C]';

  if (loading) {
    return (
      <div className="ct-shell min-h-screen pb-16">
        <CustomerTopBar backHref={menuHref} backLabel="Back to Menu" title="Profile" />
        <OrdersSkeleton />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="ct-shell min-h-screen px-4 pb-16 pt-8">
        <CustomerTopBar backHref={menuHref} backLabel="Back to Menu" title="Profile" />
        <GracefulErrorCard
          title="Could not load profile"
          message={loadError}
          onRetry={() => {
            setLoading(true);
            void loadAll();
          }}
        />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="ct-shell ct-themed-surface min-h-screen pb-16">
        <CustomerTopBar backHref={menuHref} backLabel="Back to Menu" title="Profile" />
        <main className="mx-auto max-w-[520px] space-y-5 px-4 pt-6">
          <section className={`rounded-[24px] p-7 text-center ${cardCls}`}>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-black/10">
              <User className="h-6 w-6" />
            </div>
            <h1 className="mt-3 text-[22px] font-bold">Your Account</h1>
            <p className="mt-1.5 text-[13.5px] opacity-75">
              Sign in to manage your profile, loyalty points, table bookings, and security settings.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href="/login?next=/profile"
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 text-[13.5px] font-semibold ${primaryBtnCls}`}
              >
                <LogIn className="h-4 w-4" />
                Sign In
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-[44px] items-center rounded-full border border-current/20 px-6 text-[13.5px] font-semibold"
              >
                Create Account
              </Link>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Link
              href="/referrals"
              className={`flex items-center justify-between rounded-[20px] p-4 transition hover:opacity-90 ${cardCls}`}
            >
              <span className="inline-flex items-center gap-2.5 text-[14px] font-semibold">
                <Gift className="h-4.5 w-4.5" />
                Referrals
              </span>
              <ChevronRight className="h-4 w-4 opacity-60" />
            </Link>
            <Link
              href="/onboarding"
              className={`flex items-center justify-between rounded-[20px] p-4 transition hover:opacity-90 ${cardCls}`}
            >
              <span className="inline-flex items-center gap-2.5 text-[14px] font-semibold">
                <SlidersHorizontal className="h-4.5 w-4.5" />
                Preferences
              </span>
              <ChevronRight className="h-4 w-4 opacity-60" />
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const verified = Boolean(profile?.identity?.isVerifiedCustomer);

  return (
    <div className="ct-shell ct-themed-surface min-h-screen pb-16">
      <CustomerTopBar
        backHref={menuHref}
        backLabel="Back to Menu"
        title="Profile"
        rightSlot={
          <button
            type="button"
            onClick={() => setConfirmAction('logout')}
            aria-label="Sign Out"
            className="fd-icon-btn"
          >
            <LogOut className="h-4.5 w-4.5" strokeWidth={2.2} />
          </button>
        }
      />

      <main className="mx-auto max-w-[520px] space-y-5 px-4 pt-3 md:max-w-[720px]">
        {/* Identity Summary Card */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-[30px] bg-[#DE950C] p-5 text-black">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-full bg-black font-display text-[24px] leading-none text-[#FF943B]">
              {(fullName || profile?.identity?.email || 'U').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[19px] font-bold leading-tight text-black">
                {fullName || 'QR Dine Guest'}
              </p>
              <div className="truncate text-[13px] font-medium text-black/75">
                {profile?.identity?.email ? (
                  <a href={`mailto:${profile.identity.email}`} className="underline-offset-2 hover:underline">
                    {profile.identity.email}
                  </a>
                ) : profile?.identity?.phone ? (
                  <a
                    href={`tel:${profile.identity.phone.replace(/\s+/g, '')}`}
                    className="underline-offset-2 hover:underline"
                  >
                    {profile.identity.phone}
                  </a>
                ) : null}
              </div>
            </div>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-[12px] font-bold ${
              verified ? 'bg-black text-white' : 'bg-white text-black'
            }`}
          >
            {verified ? 'Verified' : 'Unverified Email'}
          </span>
        </section>

        {/* Quick Account Shortcuts */}
        <div className="grid grid-cols-2 gap-3">
          <Link
            href="/referrals"
            className={`flex min-h-[48px] items-center justify-between rounded-2xl px-4 text-[13.5px] font-semibold transition hover:opacity-90 ${cardCls}`}
          >
            <span className="inline-flex items-center gap-2">
              <Gift className="h-4 w-4" />
              Referrals
            </span>
            <ChevronRight className="h-4 w-4 opacity-60" />
          </Link>
          <Link
            href="/onboarding"
            className={`flex min-h-[48px] items-center justify-between rounded-2xl px-4 text-[13.5px] font-semibold transition hover:opacity-90 ${cardCls}`}
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4" />
              Preferences
            </span>
            <ChevronRight className="h-4 w-4 opacity-60" />
          </Link>
        </div>

        {/* Account Section Tabs */}
        <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex h-[44px] shrink-0 items-center gap-2 rounded-full px-4 text-[13px] transition active:scale-95 ${
                  active
                    ? `${primaryBtnCls} font-bold`
                    : 'bg-[#7F2A20] font-semibold text-white hover:bg-[#923429]'
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={2.1} />
                {t.label}
              </button>
            );
          })}
        </div>

        {msg && (
          <div
            role="status"
            className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-[13px] font-bold ${
              msg.type === 'ok'
                ? isLightTheme
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-emerald-400/35 bg-[#DE950C] text-black'
                : isLightTheme
                  ? 'border-red-300 bg-red-50 text-red-900'
                  : 'border-red-400/40 bg-[#7F2A20] text-[#FF943B]'
            }`}
          >
            {msg.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2.4} />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2.4} />
            )}
            <span>{msg.text}</span>
          </div>
        )}

        {/* PROFILE TAB */}
        {tab === 'profile' && (
          <div className="space-y-4">
            <form onSubmit={saveGlobalProfile} className="fd-card-maroon space-y-4 p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-[22px] leading-none text-[#FF943B]">
                  Personal Details
                </h2>
                <span className="text-[11.5px] font-semibold opacity-75">
                  {autosaveStatus === 'saving'
                    ? 'Autosaving draft...'
                    : autosaveStatus === 'saved'
                      ? 'Draft autosaved'
                      : 'Autosave ready'}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-white/75">
                    Full Name *
                  </label>
                  <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="fd-input-dark" />
                  {nameValidationError && (
                    <p className={`mt-1 text-[11.5px] ${isLightTheme ? 'text-red-600' : 'text-red-300'}`}>
                      {nameValidationError}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-white/75">
                    Phone
                  </label>
                  <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="fd-input-dark" />
                  {phoneValidationError && (
                    <p className={`mt-1 text-[11.5px] ${isLightTheme ? 'text-red-600' : 'text-red-300'}`}>
                      {phoneValidationError}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-white/75">
                    WhatsApp
                  </label>
                  <input type="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} className="fd-input-dark" />
                  {whatsappValidationError && (
                    <p className={`mt-1 text-[11.5px] ${isLightTheme ? 'text-red-600' : 'text-red-300'}`}>
                      {whatsappValidationError}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-white/75">
                    City
                  </label>
                  <input value={defaultCity} onChange={(e) => setDefaultCity(e.target.value)} className="fd-input-dark" />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-[12px] font-semibold text-white/75">
                  Dietary Notes
                </label>
                <input
                  value={dietaryNotes}
                  onChange={(e) => setDietaryNotes(e.target.value)}
                  placeholder="Halal, allergies, spice preference"
                  className="fd-input-dark"
                />
              </div>
              <button
                type="submit"
                disabled={savingProfile}
                className="fd-pill-white min-h-[48px] w-full text-[14px] sm:w-auto sm:px-8"
              >
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
            </form>

            {profile && profile.tenantProfiles.length > 0 && (
              <section className="fd-card-maroon overflow-hidden">
                <div className="flex items-center gap-2 border-b border-white/12 px-5 py-3.5">
                  <Mail className="h-4.5 w-4.5 text-[#FF943B]" strokeWidth={2.2} />
                  <h2 className="font-display text-[22px] leading-none text-[#FF943B]">
                    Email Preferences
                  </h2>
                </div>
                <div className="divide-y divide-white/12">
                  {profile.tenantProfiles.map((tp) => (
                    <div key={tp.customer_id} className="flex items-center justify-between gap-3 px-5 py-4">
                      <div>
                        <p className="text-[14px] font-bold text-white">{tp.restaurant_name}</p>
                        <p className="text-[12px] text-white/70">
                          {tp.total_orders} orders · {fmt(tp.total_spent_poisha)} spent
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleTenantMarketing(tp.restaurant_id, !tp.marketing_opt_in)}
                        className={
                          tp.marketing_opt_in
                            ? 'fd-pill-orange min-h-[34px] px-4 text-[12px]'
                            : 'fd-pill-white min-h-[34px] px-4 text-[12px]'
                        }
                      >
                        {tp.marketing_opt_in ? 'Subscribed' : 'Opt In'}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* REWARDS TAB */}
        {tab === 'rewards' && (
          <div className="space-y-4">
            <section className="fd-card-maroon overflow-hidden">
              <div className="flex items-center gap-2 border-b border-white/12 px-5 py-3.5">
                <Award className="h-4.5 w-4.5 text-[#FF943B]" strokeWidth={2.2} />
                <h2 className="font-display text-[22px] leading-none text-[#FF943B]">
                  Loyalty Points
                </h2>
              </div>
              {!wallet || wallet.accounts.length === 0 ? (
                <p className="px-5 py-10 text-center text-[13px] text-white/75">
                  Earn points automatically when you order at participating restaurants.
                </p>
              ) : (
                <div className="divide-y divide-white/12">
                  {wallet.accounts.map((acc) => (
                    <div key={acc.id} className="space-y-3 px-5 py-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[15px] font-bold text-white">{acc.restaurant_name}</p>
                          <p className="text-[12px] capitalize text-white/70">
                            Lifetime {acc.lifetime_points} pts
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-display text-[28px] leading-none text-[#FF943B]">
                            {acc.points_balance}
                          </p>
                          <p className="text-[11px] font-semibold uppercase text-white/60">points</p>
                        </div>
                      </div>
                      <TierProgressCard tier={acc.tier} points={acc.points_balance} lightSurface={isLightTheme} />
                    </div>
                  ))}
                </div>
              )}
            </section>

            {wallet && wallet.rewards.length > 0 && (
              <section className="fd-card-maroon overflow-hidden">
                <div className="flex items-center gap-2 border-b border-white/12 px-5 py-3.5">
                  <Gift className="h-4.5 w-4.5 text-[#FF943B]" strokeWidth={2.2} />
                  <h2 className="font-display text-[22px] leading-none text-[#FF943B]">
                    Available Rewards
                  </h2>
                </div>
                <div className="divide-y divide-white/12">
                  {wallet.rewards.map((rw) => (
                    <div key={rw.id} className="flex items-center justify-between gap-3 px-5 py-4">
                      <div className="min-w-0">
                        <p className="text-[14px] font-bold text-white">{rw.name}</p>
                        <p className="text-[12px] text-white/70">
                          {rw.restaurant_name} · {rw.points_required} pts
                        </p>
                        {rw.description && <p className="mt-0.5 text-[12px] text-white/60">{rw.description}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => void redeemReward(rw.restaurant_id, rw.id)}
                        className="fd-pill-white shrink-0 px-4 py-2 text-[12px]"
                      >
                        Redeem
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {wallet && wallet.redemptions.length > 0 && (
              <section className="fd-card-maroon overflow-hidden">
                <div className="border-b border-white/12 px-5 py-3.5">
                  <h2 className="font-display text-[22px] leading-none text-[#FF943B]">
                    Your Vouchers
                  </h2>
                </div>
                <div className="divide-y divide-white/12">
                  {wallet.redemptions.map((rd) => (
                    <div key={rd.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <div>
                        <p className="text-[14px] font-bold text-white">{rd.reward_name}</p>
                        <p className="text-[12px] text-white/70">{rd.restaurant_name}</p>
                      </div>
                      <div className="text-right">
                        <span className="inline-block rounded-full bg-[#FF943B] px-3 py-0.5 font-mono text-[12px] font-bold text-black">
                          {rd.voucher_code}
                        </span>
                        <p className="mt-0.5 text-[11px] capitalize text-white/65">{rd.status}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* BOOKINGS TAB */}
        {tab === 'bookings' && (
          <section className="fd-card-maroon overflow-hidden">
            {bookings.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Calendar className="mx-auto h-8 w-8 text-[#FF943B]" strokeWidth={1.8} />
                <p className="font-display mt-3 text-[24px] text-white">No Reservations</p>
                <p className="mt-1 text-[13px] text-white/75">
                  Your confirmed table bookings will show up here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/12">
                {bookings.map((b) => (
                  <div key={b.id} className="flex items-center justify-between gap-3 px-5 py-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[15px] font-bold text-white">{b.restaurant_name}</p>
                        <span className="rounded-full bg-[#FF943B] px-2.5 py-0.5 text-[11px] font-bold capitalize text-black">
                          {b.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[13px] text-white/75">
                        {b.party_size} guests · {b.table_number ? `Table ${b.table_number}` : 'Any table'}
                      </p>
                      <p className="mt-0.5 font-mono text-[12px] text-white/65">
                        {new Date(b.reserved_for).toLocaleString('en-BD', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                    <Link
                      href={`/r/${encodeURIComponent(b.restaurant_slug)}`}
                      className="fd-pill-white shrink-0 px-4 py-2 text-[12px]"
                    >
                      Menu
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* SECURITY TAB */}
        {tab === 'security' && (
          <div className="space-y-4">
            <form onSubmit={changePassword} className="fd-card-maroon space-y-4 p-5">
              <div className="flex items-center gap-2">
                <Lock className="h-4.5 w-4.5 text-[#FF943B]" strokeWidth={2.2} />
                <h2 className="font-display text-[22px] leading-none text-[#FF943B]">
                  Change Password
                </h2>
              </div>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="fd-input-dark"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (8+ characters)"
                className="fd-input-dark"
              />
              <button type="submit" className="fd-pill-white min-h-[48px] w-full text-[14px] sm:w-auto sm:px-8">
                Update Password
              </button>
            </form>

            {profile && (
              <section className="fd-card-maroon overflow-hidden">
                <div className="flex items-center justify-between border-b border-white/12 px-5 py-3.5">
                  <h2 className="font-display text-[22px] leading-none text-[#FF943B]">
                    Active Sessions
                  </h2>
                  <button
                    type="button"
                    onClick={() => setConfirmAction('revoke_sessions')}
                    className="text-[12px] font-bold text-white underline underline-offset-2 hover:text-[#FF943B]"
                  >
                    Sign Out Others
                  </button>
                </div>
                <div className="divide-y divide-white/12">
                  {profile.sessions.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 px-5 py-3.5 text-[13px]">
                      <div className="min-w-0">
                        <p className="truncate font-bold text-white">
                          {s.isCurrent ? 'This Device' : s.ipAddress || 'Other Device'}
                        </p>
                        <p className="truncate text-[12px] text-white/65">
                          {new Date(s.createdAt).toLocaleString('en-BD')}
                        </p>
                      </div>
                      {s.isCurrent && (
                        <span className="rounded-full bg-[#FF943B] px-3 py-0.5 text-[11px] font-bold text-black">
                          Current
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <form
              onSubmit={deactivateAccount}
              className={`space-y-3 rounded-[28px] border p-5 ${
                isLightTheme
                  ? 'border-red-300 bg-red-50 text-[#1C1C1C]'
                  : 'border-[#FF943B]/35 bg-[#530901] text-white'
              }`}
            >
              <h2 className={`font-display text-[22px] leading-none ${isLightTheme ? 'text-red-700' : 'text-[#FF943B]'}`}>
                Deactivate Account
              </h2>
              <p className="text-[13px] opacity-80">
                Type <strong className="font-mono">DEACTIVATE</strong> to permanently disable this account.
              </p>
              <input
                value={deactivateText}
                onChange={(e) => setDeactivateText(e.target.value)}
                placeholder="Type DEACTIVATE"
                className="fd-input-dark"
              />
              <button
                type="submit"
                disabled={deactivateText !== 'DEACTIVATE'}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#dc2626] px-6 text-[13px] font-bold text-white transition disabled:opacity-40"
              >
                Deactivate Account
              </button>
            </form>
          </div>
        )}
      </main>

      <ConfirmDestructiveModal
        open={confirmAction !== null}
        title={confirmAction === 'logout' ? 'Sign out of QR Dine?' : 'Sign out all other devices?'}
        description={
          confirmAction === 'logout'
            ? 'You will need to sign in again to view your saved orders, loyalty points, and bookings.'
            : 'All other active sessions on other browsers or phones will be signed out immediately.'
        }
        confirmLabel={confirmAction === 'logout' ? 'Sign Out' : 'Revoke Sessions'}
        onCancel={() => setConfirmAction(null)}
        onConfirm={async () => {
          const act = confirmAction;
          setConfirmAction(null);
          if (act === 'logout') await logout();
          else if (act === 'revoke_sessions') await revokeOtherSessions();
        }}
      />
    </div>
  );
}
