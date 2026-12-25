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
  Home,
  UtensilsCrossed,
} from 'lucide-react';
import { StatusBadge, orderStatusTone } from '@qrdine/ui/Badge';
import { CustomerTopBar } from '@/components/CustomerTopBar';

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
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-[var(--accent-text)]" />
      </div>
    );
  }

  const verified = Boolean(profile?.identity?.isVerifiedCustomer);
  const lastHref = lastRest
    ? (() => {
        const qs = new URLSearchParams();
        if (lastRest.tableId) qs.set('tableId', lastRest.tableId);
        if (lastRest.tableNumber) qs.set('tableNumber', lastRest.tableNumber);
        const q = qs.toString();
        return q ? `/r/${encodeURIComponent(lastRest.slug)}?${q}` : `/r/${encodeURIComponent(lastRest.slug)}`;
      })()
    : null;

  return (
    <div className="min-h-screen pb-28 text-[var(--label)]">
      <CustomerTopBar
        backHref="/"
        backLabel="Home"
        title="My Account"
        rightSlot={
          <button
            type="button"
            onClick={() => void logout()}
            aria-label="Sign Out"
            className="apple-btn-secondary !min-h-[32px] !w-[32px] !px-0"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        }
      />

      <main className="mx-auto max-w-[680px] space-y-5 px-4 pt-5">
        {/* Identity Summary Card */}
        <section className="apple-card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[18px] font-semibold text-[var(--accent-text)]">
              {(fullName || profile?.identity?.email || 'U').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[17px] font-semibold tracking-[-0.015em] text-[var(--label)]">
                {fullName || 'QR Dine Guest'}
              </p>
              <p className="truncate text-[13px] text-[var(--label-2)]">
                {profile?.identity?.email || profile?.identity?.phone}
              </p>
            </div>
          </div>
          <StatusBadge tone={verified ? 'success' : 'warning'}>
            {verified ? 'Verified' : 'Unverified Email'}
          </StatusBadge>
        </section>

        {/* Return to Last Restaurant shortcut */}
        {lastRest && lastHref && (
          <Link
            href={lastHref}
            className="apple-card flex min-h-[54px] items-center justify-between gap-3 px-4 py-2.5 transition hover:bg-[var(--fill-2)]/40"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[var(--accent-soft)] text-[var(--accent-text)]">
                <UtensilsCrossed className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <p className="truncate text-[14px] font-medium text-[var(--label)]">
                Return to <strong>{lastRest.name}</strong>
                {lastRest.tableNumber ? ` · Table ${lastRest.tableNumber}` : ''}
              </p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[var(--label-3)]" />
          </Link>
        )}

        {/* Pill Navigation */}
        <div className="-mx-4 overflow-x-auto px-4">
          <div className="apple-segmented inline-flex min-w-full sm:min-w-0">
            {TABS.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className="apple-segmented-btn shrink-0 !min-h-[34px] !px-3.5"
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Status Toast */}
        {msg && (
          <div
            role="status"
            className={`flex items-center gap-2 rounded-[14px] border px-4 py-3 text-[13px] font-medium ${
              msg.type === 'ok'
                ? 'border-[var(--green)]/25 bg-[var(--green)]/12 text-[var(--green)]'
                : 'border-[var(--red)]/25 bg-[var(--red)]/10 text-[var(--red)]'
            }`}
          >
            {msg.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{msg.text}</span>
          </div>
        )}

        {/* ORDERS TAB */}
        {tab === 'orders' && (
          <section className="apple-card divide-y divide-[var(--separator)] overflow-hidden">
            {orders.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <Receipt className="mx-auto h-7 w-7 text-[var(--label-3)]" strokeWidth={1.5} />
                <p className="mt-2.5 text-[15px] font-semibold text-[var(--label)]">No Orders Yet</p>
                <p className="mt-1 text-[13px] text-[var(--label-2)]">
                  Scan a table QR code or browse a restaurant to place your first order.
                </p>
                <Link href="/" className="apple-btn-primary mt-4 inline-flex">
                  Browse Restaurants
                </Link>
              </div>
            ) : (
              orders.map((o) => (
                <Link
                  key={o.id}
                  href={`/r/${encodeURIComponent(o.restaurant_slug)}`}
                  className="flex min-h-[72px] items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-[var(--fill-2)]/40"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[14px] font-semibold text-[var(--label)]">
                        #{o.token_number}
                      </span>
                      <StatusBadge tone={orderStatusTone(o.status)} className="!px-2 !py-0">
                        <span className="capitalize">{o.status.replace(/_/g, ' ')}</span>
                      </StatusBadge>
                    </div>
                    <p className="mt-0.5 truncate text-[14px] font-medium text-[var(--label)]">
                      {o.restaurant_name}
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-1 text-[12px] text-[var(--label-2)]">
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
                      <p className="font-mono text-[15px] font-semibold tabular-nums text-[var(--label)]">
                        {fmt(o.total_poisha)}
                      </p>
                      <p className="text-[12px] capitalize text-[var(--label-2)]">
                        {o.payment_status}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-[var(--label-3)]" />
                  </div>
                </Link>
              ))
            )}
          </section>
        )}

        {/* BOOKINGS TAB */}
        {tab === 'bookings' && (
          <section className="apple-card divide-y divide-[var(--separator)] overflow-hidden">
            {bookings.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <Calendar className="mx-auto h-7 w-7 text-[var(--label-3)]" strokeWidth={1.5} />
                <p className="mt-2.5 text-[15px] font-semibold text-[var(--label)]">No Reservations</p>
                <p className="mt-1 text-[13px] text-[var(--label-2)]">
                  Your confirmed table bookings will show up here.
                </p>
              </div>
            ) : (
              bookings.map((b) => (
                <div key={b.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[15px] font-semibold text-[var(--label)]">{b.restaurant_name}</p>
                      <StatusBadge tone={orderStatusTone(b.status)}>
                        <span className="capitalize">{b.status.replace(/_/g, ' ')}</span>
                      </StatusBadge>
                    </div>
                    <p className="mt-0.5 text-[13px] text-[var(--label-2)]">
                      {b.party_size} guests · {b.table_number ? `Table ${b.table_number}` : 'Any table'}
                    </p>
                    <p className="mt-0.5 font-mono text-[12px] text-[var(--label-2)]">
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
                    className="apple-btn-secondary shrink-0 !min-h-[32px] !px-3 !text-[12px]"
                  >
                    Menu
                  </Link>
                </div>
              ))
            )}
          </section>
        )}

        {/* REWARDS TAB */}
        {tab === 'rewards' && (
          <div className="space-y-4">
            {/* Loyalty Balances */}
            <section className="apple-card overflow-hidden">
              <div className="flex items-center gap-2 border-b border-[var(--separator)] px-4 py-3">
                <Award className="h-4 w-4 text-[var(--accent-text)]" strokeWidth={1.75} />
                <h2 className="text-[15px] font-semibold text-[var(--label)]">Loyalty Points</h2>
              </div>
              {!wallet || wallet.accounts.length === 0 ? (
                <p className="px-4 py-8 text-center text-[13px] text-[var(--label-2)]">
                  Earn points automatically when you place orders at participating restaurants.
                </p>
              ) : (
                <div className="divide-y divide-[var(--separator)]">
                  {wallet.accounts.map((acc) => (
                    <div key={acc.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
                      <div>
                        <p className="text-[15px] font-semibold text-[var(--label)]">{acc.restaurant_name}</p>
                        <p className="text-[12px] capitalize text-[var(--label-2)]">
                          Tier: {acc.tier} · Lifetime {acc.lifetime_points} pts
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-[20px] font-bold tabular-nums text-[var(--accent-text)]">
                          {acc.points_balance}
                        </p>
                        <p className="text-[12px] text-[var(--label-2)]">points</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Redeemable Rewards */}
            {wallet && wallet.rewards.length > 0 && (
              <section className="apple-card overflow-hidden">
                <div className="flex items-center gap-2 border-b border-[var(--separator)] px-4 py-3">
                  <Gift className="h-4 w-4 text-[var(--accent-text)]" strokeWidth={1.75} />
                  <h2 className="text-[15px] font-semibold text-[var(--label)]">Available Rewards</h2>
                </div>
                <div className="divide-y divide-[var(--separator)]">
                  {wallet.rewards.map((rw) => (
                    <div key={rw.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[var(--label)]">{rw.name}</p>
                        <p className="text-[12px] text-[var(--label-2)]">
                          {rw.restaurant_name} · {rw.points_required} pts
                        </p>
                        {rw.description && (
                          <p className="mt-0.5 text-[12px] text-[var(--label-2)]">{rw.description}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void redeemReward(rw.restaurant_id, rw.id)}
                        className="apple-btn-primary shrink-0 !min-h-[34px] !px-3.5 !text-[12px]"
                      >
                        Redeem
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Active Vouchers */}
            {wallet && wallet.redemptions.length > 0 && (
              <section className="apple-card overflow-hidden">
                <div className="border-b border-[var(--separator)] px-4 py-3">
                  <h2 className="text-[15px] font-semibold text-[var(--label)]">Your Vouchers</h2>
                </div>
                <div className="divide-y divide-[var(--separator)]">
                  {wallet.redemptions.map((rd) => (
                    <div key={rd.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div>
                        <p className="text-[14px] font-semibold text-[var(--label)]">{rd.reward_name}</p>
                        <p className="text-[12px] text-[var(--label-2)]">{rd.restaurant_name}</p>
                      </div>
                      <div className="text-right">
                        <span className="inline-block rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[12px] font-semibold text-[var(--accent-text)]">
                          {rd.voucher_code}
                        </span>
                        <p className="mt-0.5 text-[12px] capitalize text-[var(--label-2)]">{rd.status}</p>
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
            <form onSubmit={saveGlobalProfile} className="apple-card space-y-4 p-5">
              <h2 className="text-[16px] font-semibold text-[var(--label)]">Personal Details</h2>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[var(--label-2)]">Full Name</label>
                  <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="apple-field" />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[var(--label-2)]">Phone</label>
                  <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="apple-field" />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[var(--label-2)]">WhatsApp</label>
                  <input type="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} className="apple-field" />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[var(--label-2)]">City</label>
                  <input value={defaultCity} onChange={(e) => setDefaultCity(e.target.value)} className="apple-field" />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[var(--label-2)]">Dietary Notes</label>
                <input
                  value={dietaryNotes}
                  onChange={(e) => setDietaryNotes(e.target.value)}
                  placeholder="Halal, allergies, spice preference…"
                  className="apple-field"
                />
              </div>
              <button type="submit" disabled={savingProfile} className="apple-btn-primary !min-h-[42px] w-full sm:w-auto">
                {savingProfile ? 'Saving…' : 'Save Changes'}
              </button>
            </form>

            {profile && profile.tenantProfiles.length > 0 && (
              <section className="apple-card overflow-hidden">
                <div className="flex items-center gap-2 border-b border-[var(--separator)] px-4 py-3">
                  <Mail className="h-4 w-4 text-[var(--accent-text)]" strokeWidth={1.75} />
                  <h2 className="text-[15px] font-semibold text-[var(--label)]">Email Preferences</h2>
                </div>
                <div className="divide-y divide-[var(--separator)]">
                  {profile.tenantProfiles.map((tp) => (
                    <div key={tp.customer_id} className="flex items-center justify-between gap-3 px-4 py-3.5">
                      <div>
                        <p className="text-[14px] font-semibold text-[var(--label)]">{tp.restaurant_name}</p>
                        <p className="text-[12px] text-[var(--label-2)]">
                          {tp.total_orders} orders · {fmt(tp.total_spent_poisha)} spent
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleTenantMarketing(tp.restaurant_id, !tp.marketing_opt_in)}
                        className={tp.marketing_opt_in ? 'apple-btn-primary !min-h-[32px] !text-[12px]' : 'apple-btn-secondary !min-h-[32px] !text-[12px]'}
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
            <form onSubmit={changePassword} className="apple-card space-y-4 p-5">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[var(--accent-text)]" strokeWidth={1.75} />
                <h2 className="text-[16px] font-semibold text-[var(--label)]">Change Password</h2>
              </div>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="apple-field"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (8+ characters)"
                className="apple-field"
              />
              <button type="submit" className="apple-btn-primary !min-h-[42px] w-full sm:w-auto">
                Update Password
              </button>
            </form>

            {profile && (
              <section className="apple-card overflow-hidden">
                <div className="flex items-center justify-between border-b border-[var(--separator)] px-4 py-3">
                  <h2 className="text-[15px] font-semibold text-[var(--label)]">Active Sessions</h2>
                  <button
                    type="button"
                    onClick={() => void revokeOtherSessions()}
                    className="text-[12px] font-semibold text-[var(--accent-text)] hover:underline"
                  >
                    Sign Out Others
                  </button>
                </div>
                <div className="divide-y divide-[var(--separator)]">
                  {profile.sessions.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 px-4 py-3 text-[13px]">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[var(--label)]">
                          {s.isCurrent ? 'This Device' : s.ipAddress || 'Other Device'}
                        </p>
                        <p className="truncate text-[12px] text-[var(--label-2)]">
                          {new Date(s.createdAt).toLocaleString('en-BD')}
                        </p>
                      </div>
                      {s.isCurrent && <StatusBadge tone="success">Current</StatusBadge>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <form onSubmit={deactivateAccount} className="apple-card space-y-3 border-[var(--red)]/25 p-5">
              <h2 className="text-[15px] font-semibold text-[var(--red)]">Deactivate Account</h2>
              <p className="text-[13px] text-[var(--label-2)]">
                Type <strong className="font-mono text-[var(--label)]">DEACTIVATE</strong> to permanently disable this account.
              </p>
              <input
                value={deactivateText}
                onChange={(e) => setDeactivateText(e.target.value)}
                placeholder="Type DEACTIVATE"
                className="apple-field"
              />
              <button
                type="submit"
                disabled={deactivateText !== 'DEACTIVATE'}
                className="apple-btn-destructive !min-h-[40px] disabled:opacity-40"
              >
                Deactivate Account
              </button>
            </form>
          </div>
        )}
      </main>

      {/* Floating Liquid Glass Bottom Tab Bar */}
      <nav
        aria-label="Account Navigation"
        data-refract="0.9"
        className="apple-glass apple-glass-text fixed inset-x-0 bottom-[calc(10px+env(safe-area-inset-bottom))] z-30 mx-auto flex min-h-[58px] w-[min(92vw,390px)] items-center justify-around rounded-[28px] border px-2 shadow-lg"
      >
        <Link
          href="/"
          className="flex min-h-[44px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-3 text-[11px] font-medium text-[var(--label-2)]"
        >
          <Home className="h-[19px] w-[19px]" strokeWidth={1.85} />
          Home
        </Link>
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`flex min-h-[44px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-3 text-[11px] font-medium ${
            tab === 'orders' ? 'font-semibold text-[var(--accent-text)]' : 'text-[var(--label-2)]'
          }`}
        >
          <Receipt className="h-[19px] w-[19px]" strokeWidth={1.85} />
          Orders
        </button>
        <button
          type="button"
          onClick={() => setTab('rewards')}
          className={`flex min-h-[44px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-3 text-[11px] font-medium ${
            tab === 'rewards' ? 'font-semibold text-[var(--accent-text)]' : 'text-[var(--label-2)]'
          }`}
        >
          <Gift className="h-[19px] w-[19px]" strokeWidth={1.85} />
          Rewards
        </button>
        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`flex min-h-[44px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-3 text-[11px] font-medium ${
            tab === 'profile' || tab === 'security' ? 'font-semibold text-[var(--accent-text)]' : 'text-[var(--label-2)]'
          }`}
        >
          <User className="h-[19px] w-[19px]" strokeWidth={1.85} />
          Profile
        </button>
      </nav>
    </div>
  );
}
