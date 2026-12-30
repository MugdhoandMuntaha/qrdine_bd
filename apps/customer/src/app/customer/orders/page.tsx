'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Loader2,
  LogOut,
  Receipt,
  Clock,
  ChevronRight,
  User,
  Calendar,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Mail,
  Award,
  Gift,
  UtensilsCrossed,
  ArrowRight,
} from 'lucide-react';
import { CustomerTopBar } from '@/components/CustomerTopBar';
import { useCustomerTheme } from '@/lib/theme';
import { useLiveSync } from '@qrdine/ui/useLiveSync';

interface CustomerOrder {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_slug: string;
  token_number: string;
  status: string;
  payment_status: string;
  payment_method: string;
  total_poisha: number | string;
  created_at: string;
  estimated_ready_at: string | null;
}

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
  transactions: Array<{
    id: string;
    restaurant_name: string;
    tx_type: string;
    points_delta: number;
    note: string | null;
    created_at: string;
  }>;
}

interface LastRestaurant {
  slug: string;
  name: string;
  tableId?: string | null;
  tableNumber?: string | null;
  themePreset?: string | null;
}

function fmt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
}

type AccountTab = 'orders' | 'bookings' | 'rewards' | 'profile' | 'security';

const TABS: Array<{ id: AccountTab; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }> = [
  { id: 'orders', label: 'Orders', icon: Receipt },
  { id: 'bookings', label: 'Bookings', icon: Calendar },
  { id: 'rewards', label: 'Rewards', icon: Gift },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'security', label: 'Security', icon: ShieldCheck },
];

export default function CustomerOrdersPage() {
  useCustomerTheme();
  const router = useRouter();
  const [tab, setTab] = useState<AccountTab>('orders');
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [wallet, setWallet] = useState<LoyaltyWalletData | null>(null);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [lastRest, setLastRest] = useState<LastRestaurant | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [defaultCity, setDefaultCity] = useState('');
  const [dietaryNotes, setDietaryNotes] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deactivateText, setDeactivateText] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const meRes = await fetch('/api/auth/me');
      const me = await meRes.json();
      if (!me.authenticated) {
        router.replace('/login?next=/customer/orders');
        return;
      }

      const [ordRes, bkRes, profRes, loyRes] = await Promise.all([
        fetch('/api/public/customer/orders'),
        fetch('/api/public/customer/bookings'),
        fetch('/api/public/customer/profile'),
        fetch('/api/public/customer/loyalty'),
      ]);

      if (ordRes.ok) {
        const d = await ordRes.json();
        setOrders(d.orders || []);
      }
      if (bkRes.ok) {
        const b = await bkRes.json();
        setBookings(b.bookings || []);
      }
      if (loyRes.ok) {
        setWallet(await loyRes.json());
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
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    try {
      const requestedTab = new URLSearchParams(window.location.search).get('tab');
      if (
        requestedTab === 'orders' ||
        requestedTab === 'bookings' ||
        requestedTab === 'rewards' ||
        requestedTab === 'profile' ||
        requestedTab === 'security'
      ) {
        setTab(requestedTab);
      }
      const raw = localStorage.getItem('qrdine_last_restaurant');
      if (raw) {
        const parsed = JSON.parse(raw) as LastRestaurant;
        if (parsed?.slug && parsed?.name) setLastRest(parsed);
      }
    } catch {
      // ignore
    }
    void loadAll();
  }, [loadAll]);

  const syncLiveData = useCallback(async () => {
    try {
      const [ordRes, bkRes, loyRes] = await Promise.all([
        fetch('/api/public/customer/orders', { cache: 'no-store' }),
        fetch('/api/public/customer/bookings', { cache: 'no-store' }),
        fetch('/api/public/customer/loyalty', { cache: 'no-store' }),
      ]);
      if (ordRes.ok) {
        const d = await ordRes.json();
        setOrders(d.orders || []);
      }
      if (bkRes.ok) {
        const b = await bkRes.json();
        setBookings(b.bookings || []);
      }
      if (loyRes.ok) {
        setWallet(await loyRes.json());
      }
    } catch {
      // ignore transient network error during background sync
    }
  }, []);

  useLiveSync({
    onSync: syncLiveData,
    intervalMs: 5000,
    enabled: !loading,
  });

  async function saveGlobalProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setMsg(null);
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
      setMsg({ type: 'ok', text: 'Profile updated.' });
      await loadAll();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Update failed' });
    } finally {
      setSavingProfile(false);
    }
  }

  async function toggleTenantMarketing(restaurantId: string, nextOptIn: boolean) {
    setMsg(null);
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
      setMsg({ type: 'err', text: j.error || 'Failed to update marketing preference' });
      return;
    }
    setMsg({
      type: 'ok',
      text: nextOptIn
        ? 'Subscribed to promotional emails for this restaurant.'
        : 'Unsubscribed from promotional emails for this restaurant.',
    });
    await loadAll();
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
    const res = await fetch('/api/public/customer/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'revoke_other_sessions' }),
    });
    const j = await res.json();
    if (res.ok) {
      setMsg({ type: 'ok', text: j.message || 'Other sessions signed out.' });
      await loadAll();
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
    setMsg({ type: 'ok', text: `Reward redeemed! Voucher code: ${j.voucherCode}` });
    await loadAll();
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  if (loading) {
    return (
      <div className="ct-shell flex min-h-screen items-center justify-center">
        <Loader2 className="ct-spinner h-8 w-8 animate-spin" />
      </div>
    );
  }

  const verified = Boolean(profile?.identity?.isVerifiedCustomer);
  const lastHref = lastRest
    ? (() => {
        const qs = new URLSearchParams();
        if (lastRest.tableId) qs.set('tableId', lastRest.tableId);
        if (lastRest.tableNumber) qs.set('tableNumber', lastRest.tableNumber);
        if (lastRest.themePreset && lastRest.themePreset !== 'food_pop_maroon') {
          qs.set('theme', lastRest.themePreset);
        }
        const q = qs.toString();
        return q ? `/r/${encodeURIComponent(lastRest.slug)}?${q}` : `/r/${encodeURIComponent(lastRest.slug)}`;
      })()
    : null;

  return (
    <div className="ct-shell ct-themed-surface min-h-screen pb-16">
      <CustomerTopBar
        backHref="/"
        backLabel="Home"
        title="My Account"
        rightSlot={
          <button
            type="button"
            onClick={() => void logout()}
            aria-label="Sign Out"
            className="fd-icon-btn"
          >
            <LogOut className="h-4.5 w-4.5" strokeWidth={2.2} />
          </button>
        }
      />

      <main className="mx-auto max-w-[520px] space-y-5 px-4 pt-2 md:max-w-[720px]">
        {/* Mustard Gold Identity Summary Card */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-[30px] bg-[#DE950C] p-5 text-black">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-full bg-black font-display text-[24px] leading-none text-[#FF943B]">
              {(fullName || profile?.identity?.email || 'U').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[19px] font-bold leading-tight text-black">
                {fullName || 'QR Dine Guest'}
              </p>
              <p className="truncate text-[13px] font-medium text-black/75">
                {profile?.identity?.email || profile?.identity?.phone}
              </p>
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

        {/* Cobalt Blue Shortcut to Last Restaurant */}
        {lastRest && lastHref && (
          <Link
            href={lastHref}
            className="flex min-h-[68px] items-center justify-between gap-3 rounded-[26px] bg-[#0C8FDE] px-5 py-3 text-black transition active:scale-[0.99]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/14 text-black">
                <UtensilsCrossed className="h-4.5 w-4.5" strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-black/65">
                  Return To Menu
                </p>
                <p className="truncate text-[15px] font-bold text-black">
                  {lastRest.name}
                  {lastRest.tableNumber ? ` · Table ${lastRest.tableNumber}` : ''}
                </p>
              </div>
            </div>
            <span className="fd-pill-white shrink-0 px-4 py-2 text-[12px]">
              Open
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.4} />
            </span>
          </Link>
        )}

        {/* Active-Only Icon Pill Tabs matching Screen 2 Categories */}
        <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex h-[44px] shrink-0 items-center rounded-full text-[13px] transition active:scale-95 ${
                  active
                    ? 'gap-2 bg-[#FF943B] pl-1.5 pr-4 font-bold text-black'
                    : 'bg-[#7F2A20] px-4 font-semibold text-white hover:bg-[#923429]'
                }`}
              >
                {active && (
                  <span className="flex h-[32px] w-[32px] items-center justify-center rounded-full bg-[#6D0D02] text-[#FF943B]">
                    <Icon className="h-4 w-4" strokeWidth={2.2} />
                  </span>
                )}
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Status Toast */}
        {msg && (
          <div
            role="status"
            className={`flex items-center gap-2 rounded-full px-4 py-3 text-[13px] font-bold ${
              msg.type === 'ok' ? 'bg-[#DE950C] text-black' : 'bg-[#7F2A20] text-[#FF943B]'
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

        {/* ORDERS TAB */}
        {tab === 'orders' && (
          <section className="fd-card-maroon overflow-hidden">
            {orders.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Receipt className="mx-auto h-8 w-8 text-[#FF943B]" strokeWidth={1.8} />
                <p className="font-display mt-3 text-[24px] text-white">No Orders Yet</p>
                <p className="mx-auto mt-1 max-w-xs text-[13px] text-white/75">
                  Scan the QR code on your restaurant table to place your first order.
                </p>
                <Link href="/scan" className="fd-pill-white mt-5 min-h-[46px] px-6 text-[14px]">
                  Scan Table QR
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-white/12">
                {orders.map((o) => (
                  <Link
                    key={o.id}
                    href={`/r/${encodeURIComponent(o.restaurant_slug)}`}
                    className="flex min-h-[76px] items-center justify-between gap-3 px-5 py-4 transition hover:bg-white/5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[15px] font-bold text-[#FF943B]">
                          #{o.token_number}
                        </span>
                        <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold capitalize text-white">
                          {o.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[15px] font-bold text-white">
                        {o.restaurant_name}
                      </p>
                      <p className="mt-0.5 inline-flex items-center gap-1 text-[12px] text-white/65">
                        <Clock className="h-3 w-3" />
                        {new Date(o.created_at).toLocaleString('en-BD', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right">
                        <p className="font-mono text-[16px] font-bold tabular-nums text-white">
                          {fmt(o.total_poisha)}
                        </p>
                        <p className="text-[12px] capitalize text-white/65">{o.payment_status}</p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-white/50" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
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

        {/* REWARDS TAB */}
        {tab === 'rewards' && (
          <div className="space-y-4">
            <section className="fd-card-maroon overflow-hidden">
              <div className="flex items-center gap-2 border-b border-white/12 px-5 py-3.5">
                <Award className="h-4.5 w-4.5 text-[#FF943B]" strokeWidth={2.2} />
                <h2 className="font-display text-[22px] leading-none text-[#FF943B]">Loyalty Points</h2>
              </div>
              {!wallet || wallet.accounts.length === 0 ? (
                <p className="px-5 py-10 text-center text-[13px] text-white/75">
                  Earn points automatically when you order at participating restaurants.
                </p>
              ) : (
                <div className="divide-y divide-white/12">
                  {wallet.accounts.map((acc) => (
                    <div key={acc.id} className="flex items-center justify-between gap-3 px-5 py-4">
                      <div>
                        <p className="text-[15px] font-bold text-white">{acc.restaurant_name}</p>
                        <p className="text-[12px] capitalize text-white/70">
                          Tier: {acc.tier} · Lifetime {acc.lifetime_points} pts
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-display text-[28px] leading-none text-[#FF943B]">
                          {acc.points_balance}
                        </p>
                        <p className="text-[11px] font-semibold uppercase text-white/60">points</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {wallet && wallet.rewards.length > 0 && (
              <section className="fd-card-maroon overflow-hidden">
                <div className="flex items-center gap-2 border-b border-white/12 px-5 py-3.5">
                  <Gift className="h-4.5 w-4.5 text-[#FF943B]" strokeWidth={2.2} />
                  <h2 className="font-display text-[22px] leading-none text-[#FF943B]">Available Rewards</h2>
                </div>
                <div className="divide-y divide-white/12">
                  {wallet.rewards.map((rw) => (
                    <div key={rw.id} className="flex items-center justify-between gap-3 px-5 py-4">
                      <div className="min-w-0">
                        <p className="text-[14px] font-bold text-white">{rw.name}</p>
                        <p className="text-[12px] text-white/70">
                          {rw.restaurant_name} · {rw.points_required} pts
                        </p>
                        {rw.description && (
                          <p className="mt-0.5 text-[12px] text-white/60">{rw.description}</p>
                        )}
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
                  <h2 className="font-display text-[22px] leading-none text-[#FF943B]">Your Vouchers</h2>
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

        {/* PROFILE TAB */}
        {tab === 'profile' && (
          <div className="space-y-4">
            <form onSubmit={saveGlobalProfile} className="fd-card-maroon space-y-4 p-5">
              <h2 className="font-display text-[22px] leading-none text-[#FF943B]">Personal Details</h2>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-white/75">Full Name</label>
                  <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="fd-input-dark" />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-white/75">Phone</label>
                  <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="fd-input-dark" />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-white/75">WhatsApp</label>
                  <input type="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} className="fd-input-dark" />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-white/75">City</label>
                  <input value={defaultCity} onChange={(e) => setDefaultCity(e.target.value)} className="fd-input-dark" />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-[12px] font-semibold text-white/75">Dietary Notes</label>
                <input
                  value={dietaryNotes}
                  onChange={(e) => setDietaryNotes(e.target.value)}
                  placeholder="Halal, allergies, spice preference…"
                  className="fd-input-dark"
                />
              </div>
              <button type="submit" disabled={savingProfile} className="fd-pill-white min-h-[48px] w-full text-[14px] sm:w-auto sm:px-8">
                {savingProfile ? 'Saving…' : 'Save Changes'}
              </button>
            </form>

            {profile && profile.tenantProfiles.length > 0 && (
              <section className="fd-card-maroon overflow-hidden">
                <div className="flex items-center gap-2 border-b border-white/12 px-5 py-3.5">
                  <Mail className="h-4.5 w-4.5 text-[#FF943B]" strokeWidth={2.2} />
                  <h2 className="font-display text-[22px] leading-none text-[#FF943B]">Email Preferences</h2>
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

        {/* SECURITY TAB */}
        {tab === 'security' && (
          <div className="space-y-4">
            <form onSubmit={changePassword} className="fd-card-maroon space-y-4 p-5">
              <div className="flex items-center gap-2">
                <Lock className="h-4.5 w-4.5 text-[#FF943B]" strokeWidth={2.2} />
                <h2 className="font-display text-[22px] leading-none text-[#FF943B]">Change Password</h2>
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
                  <h2 className="font-display text-[22px] leading-none text-[#FF943B]">Active Sessions</h2>
                  <button
                    type="button"
                    onClick={() => void revokeOtherSessions()}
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

            <form onSubmit={deactivateAccount} className="rounded-[28px] border border-[#FF943B]/35 bg-[#530901] p-5 space-y-3">
              <h2 className="font-display text-[22px] leading-none text-[#FF943B]">Deactivate Account</h2>
              <p className="text-[13px] text-white/80">
                Type <strong className="font-mono text-white">DEACTIVATE</strong> to permanently disable this account.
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
    </div>
  );
}
