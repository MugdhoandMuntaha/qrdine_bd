'use client';

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  ShoppingBag,
  QrCode,
  CreditCard,
  Store,
  ChefHat,
  RefreshCw,
  LogOut,
  Loader2,
  ExternalLink,
  CheckCircle2,
  Clock,
  PauseCircle,
  PlayCircle,
  Bell,
  Volume2,
  VolumeX,
  UtensilsCrossed,
  Droplets,
  Receipt,
  Sparkles,
} from 'lucide-react';
import { StatusBadge, orderStatusTone } from '@qrdine/ui/Badge';
import { PosOrderPanel } from '@qrdine/ui/restaurant/PosMenuTab';
import { TablesQrPanel, PaymentsClosingPanel } from '@qrdine/ui/restaurant/TablesPaymentsTab';
import { APP_URLS } from '@qrdine/ui/urls';
import { ThemeSwitcher } from '@qrdine/ui/ThemeSwitcher';

function fmt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
}

function formatElapsed(iso: string, nowMs: number): string {
  const diffMin = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  const rem = diffMin % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

function playAlertChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(660, now);
    gain1.gain.setValueAtTime(0.001, now);
    gain1.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.24);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880, now + 0.14);
    gain2.gain.setValueAtTime(0.001, now + 0.14);
    gain2.gain.exponentialRampToValueAtTime(0.14, now + 0.16);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.14);
    osc2.stop(now + 0.44);

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore autoplay/audio restriction failures
  }
}

type StaffTab = 'orders' | 'pos' | 'tables' | 'payments';
type ScopeFilter = 'all' | 'mine';
type StatusFilter = 'all' | 'ready' | 'new' | 'preparing';

interface OrderItemSummary {
  id: string;
  order_id: string;
  item_name_snapshot: string;
  variant_name_snapshot: string | null;
  quantity: number;
  item_status: string;
  special_instructions: string | null;
}

interface ActiveOrder {
  id: string;
  token_number: string;
  order_source: string;
  status: string;
  payment_status: string;
  payment_method: string;
  total_poisha: number | string;
  notes: string | null;
  table_id: string | null;
  table_number: string | null;
  table_name: string | null;
  assigned_waiter_user_id: string | null;
  has_active_ping: boolean;
  created_at: string;
  items?: OrderItemSummary[];
}

interface ServiceRequestItem {
  id: string;
  table_id: string | null;
  request_type: string;
  note: string | null;
  status: string;
  created_at: string;
  table_number: string | null;
  table_name: string | null;
  assigned_waiter_user_id: string | null;
}

interface OverviewData {
  restaurant: {
    id: string;
    slug: string;
    name: string;
    onboarding_status: string;
    operational_status: string;
  };
  businessDate: string;
  userId?: string;
  roleCode: string;
  permissions?: string[];
  kpi: {
    todayOrders: number;
    activeOrders: number;
    todayGrossPoisha: number;
    todayPaidPoisha: number;
    pendingCashCount: number;
    openServiceRequests: number;
  };
  activeOrders: ActiveOrder[];
  openServiceRequestsList?: ServiceRequestItem[];
}

const REQUEST_LABELS: Record<string, string> = {
  call_waiter: 'Call Waiter',
  water: 'Water',
  bill: 'Bill Please',
  cutlery: 'Cutlery',
  other: 'Assistance',
};

function requestIcon(type: string) {
  switch (type) {
    case 'water':
      return <Droplets className="h-3.5 w-3.5" strokeWidth={1.9} />;
    case 'bill':
      return <Receipt className="h-3.5 w-3.5" strokeWidth={1.9} />;
    case 'cutlery':
      return <UtensilsCrossed className="h-3.5 w-3.5" strokeWidth={1.9} />;
    default:
      return <Bell className="h-3.5 w-3.5" strokeWidth={1.9} />;
  }
}

export default function StaffPortalPage() {
  const router = useRouter();
  const [tab, setTab] = useState<StaffTab>('orders');
  const [scope, setScope] = useState<ScopeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const tabInitializedRef = useRef(false);
  const soundOnRef = useRef(true);
  soundOnRef.current = soundOn;

  useEffect(() => {
    try {
      const saved = localStorage.getItem('qrdine-staff-sound');
      if (saved === 'off') setSoundOn(false);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('qrdine-staff-sound', next ? 'on' : 'off');
      } catch {
        // ignore storage errors
      }
      if (next) playAlertChime();
      return next;
    });
  };

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/restaurant/overview');
      if (res.status === 401) {
        router.replace('/login');
        return;
      }
      const d: OverviewData & { error?: string } = await res.json();
      if (!res.ok) {
        setError(d.error || 'Could not load staff workspace');
        return;
      }
      setData(d);
      setError('');
      if (!tabInitializedRef.current) {
        tabInitializedRef.current = true;
        setTab(d.roleCode === 'waiter' ? 'orders' : 'pos');
      }
    } catch {
      setError('Network error loading staff portal');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const initId = setTimeout(() => {
      void loadOverview();
    }, 0);

    const es = new EventSource('/api/realtime/staff');
    es.addEventListener('connected', () => setLiveConnected(true));
    es.addEventListener('staff_event', (evt) => {
      void loadOverview();
      try {
        const payload = JSON.parse((evt as MessageEvent).data) as {
          type?: string;
          data?: { status?: string; nextStatus?: string };
        };
        const isServiceCall = payload.type === 'ServiceRequestCreated';
        const isReadyOrder =
          payload.type === 'OrderStatusChanged' &&
          (payload.data?.status === 'ready' || payload.data?.nextStatus === 'ready');
        if (soundOnRef.current && (isServiceCall || isReadyOrder)) {
          playAlertChime();
        }
      } catch {
        // ignore malformed event payload
      }
    });
    es.onerror = () => setLiveConnected(false);

    const pollInterval = setInterval(() => {
      void loadOverview();
      setNowMs(Date.now());
    }, 15000);

    const clockInterval = setInterval(() => {
      setNowMs(Date.now());
    }, 30000);

    return () => {
      clearTimeout(initId);
      clearInterval(pollInterval);
      clearInterval(clockInterval);
      es.close();
    };
  }, [loadOverview]);

  async function updateOrderStatus(orderId: string, nextStatus: string) {
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/restaurant/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'transition', nextStatus }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'Could not update order');
      }
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  }

  async function acknowledgePing(orderId: string) {
    setBusyId(`ping-${orderId}`);
    try {
      const res = await fetch(`/api/restaurant/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ack_ping' }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'Could not acknowledge customer ping');
      }
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  }

  async function resolveServiceRequest(serviceRequestId: string) {
    setBusyId(`sr-${serviceRequestId}`);
    try {
      const res = await fetch('/api/restaurant/tables', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resolve_service_request', serviceRequestId }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'Could not resolve service request');
      }
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  const permissions = data?.permissions ?? [];
  const roleCode = data?.roleCode ?? '';
  const canCash = permissions.includes('payments.cash_verify') || permissions.includes('closing.manage');
  const canKds = permissions.includes('kds.operate');
  const canAdmin = roleCode === 'owner' || roleCode === 'manager';
  const currentUserId = data?.userId ?? '';

  const visibleTabs = useMemo(() => {
    const base: Array<{
      id: StaffTab;
      label: string;
      shortLabel: string;
      icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    }> = [
      { id: 'orders', label: 'Live Service', shortLabel: 'Live', icon: Bell },
      { id: 'pos', label: 'Staff POS', shortLabel: 'POS', icon: ShoppingBag },
      { id: 'tables', label: 'Tables & QR', shortLabel: 'Tables', icon: QrCode },
    ];
    if (canCash) {
      base.push({ id: 'payments', label: 'Cash & Closing', shortLabel: 'Cash', icon: CreditCard });
    }
    return base;
  }, [canCash]);

  const allOrders = data?.activeOrders ?? [];
  const allRequests = data?.openServiceRequestsList ?? [];

  const myOrdersCount = useMemo(
    () => allOrders.filter((o) => currentUserId && o.assigned_waiter_user_id === currentUserId).length,
    [allOrders, currentUserId]
  );

  const scopedOrders = useMemo(
    () =>
      scope === 'mine' && currentUserId
        ? allOrders.filter((o) => o.assigned_waiter_user_id === currentUserId)
        : allOrders,
    [allOrders, scope, currentUserId]
  );

  const scopedRequests = useMemo(
    () =>
      scope === 'mine' && currentUserId
        ? allRequests.filter((sr) => sr.assigned_waiter_user_id === currentUserId)
        : allRequests,
    [allRequests, scope, currentUserId]
  );

  const readyCount = useMemo(
    () => scopedOrders.filter((o) => o.status === 'ready').length,
    [scopedOrders]
  );

  const newCount = useMemo(
    () => scopedOrders.filter((o) => o.status === 'submitted' || o.status === 'awaiting_verification').length,
    [scopedOrders]
  );

  const preparingCount = useMemo(
    () =>
      scopedOrders.filter(
        (o) => o.status === 'accepted' || o.status === 'preparing' || o.status === 'delayed'
      ).length,
    [scopedOrders]
  );

  const filteredOrders = useMemo(() => {
    switch (statusFilter) {
      case 'ready':
        return scopedOrders.filter((o) => o.status === 'ready');
      case 'new':
        return scopedOrders.filter(
          (o) => o.status === 'submitted' || o.status === 'awaiting_verification'
        );
      case 'preparing':
        return scopedOrders.filter(
          (o) => o.status === 'accepted' || o.status === 'preparing' || o.status === 'delayed'
        );
      default:
        return scopedOrders;
    }
  }, [scopedOrders, statusFilter]);

  const urgentBadgeCount =
    allOrders.filter((o) => o.status === 'ready').length + allRequests.length;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--accent-text)]" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="apple-card w-full max-w-md p-6 text-center">
          <h1 className="text-[18px] font-semibold text-[var(--label)]">Staff Portal Unavailable</h1>
          <p className="mt-2 text-[14px] text-[var(--label-2)]">
            {error || 'Please sign in with a staff account.'}
          </p>
          <button
            onClick={() => router.push('/login')}
            className="apple-btn-primary mt-5 !min-h-[42px] w-full"
          >
            Go to Staff Login
          </button>
        </div>
      </div>
    );
  }

  const rest = data.restaurant;
  const isWaiter = roleCode === 'waiter';

  return (
    <div className="min-h-screen text-[var(--label)]">
      <header data-refract="0.55" className="apple-glass apple-glass-text sticky top-0 z-30 border-b">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent-fill)] text-white">
              {isWaiter ? (
                <Bell className="h-5 w-5" strokeWidth={1.85} />
              ) : (
                <ShoppingBag className="h-5 w-5" strokeWidth={1.85} />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[var(--label)]">
                  {rest.name}
                </h1>
                <StatusBadge tone="accent">
                  {isWaiter ? 'Waiter Mode' : 'Staff POS'}
                </StatusBadge>
                <StatusBadge tone={orderStatusTone(rest.operational_status)}>
                  <span className="capitalize">{rest.operational_status}</span>
                </StatusBadge>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--label-2)]">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    liveConnected ? 'bg-[var(--green)]' : 'bg-[var(--orange)]'
                  }`}
                />
                <span>{liveConnected ? 'Live' : 'Polling'}</span>
                <span>·</span>
                <span className="font-semibold capitalize">{roleCode}</span>
                <span className="hidden sm:inline">· Day {data.businessDate}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundOn ? 'Mute alert chimes' : 'Enable alert chimes'}
              title={soundOn ? 'Alert chimes on' : 'Alert chimes muted'}
              className="apple-btn-secondary !w-[34px] !px-0"
            >
              {soundOn ? (
                <Volume2 className="h-3.5 w-3.5 text-[var(--accent-text)]" strokeWidth={1.85} />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[var(--label-3)]" strokeWidth={1.85} />
              )}
            </button>
            <ThemeSwitcher />
            {canKds && (
              <a href={APP_URLS.kitchen} className="apple-btn-primary hidden sm:inline-flex">
                <ChefHat className="h-3.5 w-3.5" strokeWidth={1.75} />
                Kitchen KDS
              </a>
            )}
            {canAdmin && (
              <a href={APP_URLS.admin} className="apple-btn-secondary hidden sm:inline-flex">
                <Store className="h-3.5 w-3.5" strokeWidth={1.75} />
                Admin
              </a>
            )}
            <a
              href={`${APP_URLS.customer}/r/${rest.slug}`}
              target="_blank"
              rel="noreferrer"
              className="apple-btn-secondary hidden sm:inline-flex"
            >
              Menu
              <ExternalLink className="h-3 w-3 text-[var(--label-2)]" strokeWidth={1.75} />
            </a>
            <button
              onClick={() => void loadOverview()}
              aria-label="Refresh"
              className="apple-btn-secondary !w-[34px] !px-0"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
            <button onClick={logout} aria-label="Sign Out" className="apple-btn-secondary">
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Desktop Tab Bar (mobile uses floating Liquid Glass bottom nav) */}
        <div className="hidden border-t border-[var(--separator)] bg-[var(--fill-2)]/45 md:block">
          <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 sm:px-6">
            {visibleTabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-[10px] px-3.5 text-[13px] font-semibold transition ${
                    active
                      ? 'bg-[var(--accent-fill)] text-white shadow-sm'
                      : 'text-[var(--label-2)] hover:bg-[var(--bg-cell)] hover:text-[var(--label)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.85} />
                  {t.label}
                  {t.id === 'orders' && urgentBadgeCount > 0 && (
                    <span
                      className={`ml-0.5 inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                        active ? 'bg-white/25 text-white' : 'bg-[var(--red)] text-white'
                      }`}
                    >
                      {urgentBadgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-28 pt-5 sm:px-6 md:pb-10">
        {error && (
          <div className="mb-4 rounded-[14px] border border-[var(--red)]/30 bg-[var(--red)]/10 px-4 py-3 text-[13px] font-medium text-[var(--red)]">
            {error}
          </div>
        )}

        {/* Compact Front-of-House KPIs */}
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="apple-card p-4">
            <div className="text-[12px] font-medium text-[var(--label-2)]">Active Orders</div>
            <div className="mt-1 text-[24px] font-bold tabular-nums text-[var(--label)]">
              {data.kpi.activeOrders}
            </div>
          </div>
          <div className="apple-card p-4">
            <div className="text-[12px] font-medium text-[var(--label-2)]">Ready to Serve</div>
            <div className="mt-1 text-[24px] font-bold tabular-nums text-[var(--green)]">
              {allOrders.filter((o) => o.status === 'ready').length}
            </div>
          </div>
          <div className="apple-card p-4">
            <div className="text-[12px] font-medium text-[var(--label-2)]">Guest Calls</div>
            <div className="mt-1 text-[24px] font-bold tabular-nums text-[var(--orange)]">
              {allRequests.length}
            </div>
          </div>
          <div className="apple-card p-4">
            <div className="text-[12px] font-medium text-[var(--label-2)]">
              {canCash ? "Today's Paid" : 'Pending Cash'}
            </div>
            <div className="mt-1 text-[24px] font-bold tabular-nums text-[var(--accent-text)]">
              {canCash ? fmt(data.kpi.todayPaidPoisha) : data.kpi.pendingCashCount}
            </div>
          </div>
        </div>

        {/* LIVE SERVICE (WAITER & FOH) TAB */}
        {tab === 'orders' && (
          <div className="space-y-5">
            {/* Scope & Status Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label="Table assignment filter" className="apple-segmented">
                <button
                  type="button"
                  aria-pressed={scope === 'all'}
                  onClick={() => setScope('all')}
                  className="apple-segmented-btn"
                >
                  All Tables ({allOrders.length})
                </button>
                <button
                  type="button"
                  aria-pressed={scope === 'mine'}
                  onClick={() => setScope('mine')}
                  className="apple-segmented-btn"
                >
                  My Tables ({myOrdersCount})
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${scopedOrders.length})` },
                    { id: 'ready', label: `Ready (${readyCount})` },
                    { id: 'new', label: `New (${newCount})` },
                    { id: 'preparing', label: `Preparing (${preparingCount})` },
                  ] as const
                ).map((pill) => {
                  const active = statusFilter === pill.id;
                  const readyHighlight = pill.id === 'ready' && readyCount > 0 && !active;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setStatusFilter(pill.id)}
                      className={`inline-flex min-h-[32px] items-center rounded-full px-3 text-[12px] font-semibold transition ${
                        active
                          ? 'bg-[var(--accent-fill)] text-white'
                          : readyHighlight
                            ? 'border border-[var(--green)]/40 bg-[var(--green)]/12 text-[var(--green)]'
                            : 'border border-[var(--separator)] bg-[var(--bg-cell)] text-[var(--label-2)] hover:text-[var(--label)]'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Incoming Guest Service Requests */}
            {scopedRequests.length > 0 && (
              <section className="apple-card overflow-hidden border-[var(--orange)]/35">
                <div className="flex items-center justify-between border-b border-[var(--separator)] bg-[var(--orange)]/10 px-4 py-3">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--orange)]">
                    <Bell className="h-4 w-4 animate-pulse" strokeWidth={2} />
                    Incoming Guest Calls ({scopedRequests.length})
                  </div>
                  <span className="text-[12px] text-[var(--label-2)]">Tap Resolve once served</span>
                </div>
                <div className="divide-y divide-[var(--separator)]">
                  {scopedRequests.map((sr) => (
                    <div
                      key={sr.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-semibold text-[var(--label)]">
                            {sr.table_number ? `Table ${sr.table_number}` : 'Guest Table'}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--orange)]/15 px-2.5 py-0.5 text-[12px] font-semibold text-[var(--orange)]">
                            {requestIcon(sr.request_type)}
                            {REQUEST_LABELS[sr.request_type] || sr.request_type}
                          </span>
                          <span className="text-[12px] text-[var(--label-2)]">
                            {formatElapsed(sr.created_at, nowMs)}
                          </span>
                        </div>
                        {sr.note && (
                          <p className="mt-1 text-[13px] text-[var(--label-2)]">&ldquo;{sr.note}&rdquo;</p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={busyId === `sr-${sr.id}`}
                        onClick={() => void resolveServiceRequest(sr.id)}
                        className="apple-btn-primary !min-h-[36px] shrink-0"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {busyId === `sr-${sr.id}` ? 'Resolving…' : 'Resolve'}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Active Orders Grid */}
            <section className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[13px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
                  Active Orders
                </h2>
                <span className="text-[12px] tabular-nums text-[var(--label-2)]">
                  {filteredOrders.length} shown
                </span>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="apple-card px-6 py-12 text-center">
                  <Sparkles className="mx-auto h-7 w-7 text-[var(--label-3)]" strokeWidth={1.5} />
                  <p className="mt-2.5 text-[15px] font-semibold text-[var(--label)]">
                    {scope === 'mine' ? 'No active orders on your tables' : 'All caught up'}
                  </p>
                  <p className="mt-1 text-[13px] text-[var(--label-2)]">
                    {scope === 'mine'
                      ? 'Switch to All Tables or assign tables to your account from Tables & QR.'
                      : 'New customer QR orders and Staff POS orders will appear here live.'}
                  </p>
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {filteredOrders.map((ord) => {
                    const isReady = ord.status === 'ready';
                    const isBusy = busyId === ord.id;
                    const items = ord.items ?? [];
                    return (
                      <article
                        key={ord.id}
                        className={`apple-card flex flex-col justify-between p-4 ${
                          isReady ? 'border-[var(--green)]/50 ring-1 ring-[var(--green)]/25' : ''
                        }`}
                      >
                        <div>
                          {/* Header */}
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[19px] font-bold tracking-tight text-[var(--label)]">
                                  #{ord.token_number}
                                </span>
                                <span className="text-[12px] text-[var(--label-2)]">
                                  {formatElapsed(ord.created_at, nowMs)}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[13px] font-medium text-[var(--label-2)]">
                                {ord.table_number ? `Table ${ord.table_number}` : ord.order_source}
                                {' · '}
                                <span className="capitalize">{ord.payment_method}</span>
                              </p>
                            </div>
                            <StatusBadge tone={orderStatusTone(ord.status)}>
                              <span className="capitalize">{ord.status.replace(/_/g, ' ')}</span>
                            </StatusBadge>
                          </div>

                          {/* Active Customer Ping Alert */}
                          {ord.has_active_ping && (
                            <div className="mt-3 flex items-center justify-between gap-2 rounded-[12px] border border-[var(--orange)]/35 bg-[var(--orange)]/12 px-3 py-2">
                              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--orange)]">
                                <Bell className="h-3.5 w-3.5 animate-pulse" />
                                Customer pinged for update
                              </span>
                              <button
                                type="button"
                                disabled={busyId === `ping-${ord.id}`}
                                onClick={() => void acknowledgePing(ord.id)}
                                className="rounded-[8px] bg-[var(--orange)] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:brightness-105 disabled:opacity-50"
                              >
                                {busyId === `ping-${ord.id}` ? '…' : 'Acknowledge'}
                              </button>
                            </div>
                          )}

                          {/* Dish Checklist */}
                          {items.length > 0 && (
                            <ul className="mt-3 divide-y divide-[var(--separator)] rounded-[12px] border border-[var(--separator)] bg-[var(--fill-2)]/40">
                              {items.map((it) => (
                                <li
                                  key={it.id}
                                  className="flex items-start justify-between gap-2 px-3 py-2 text-[13px]"
                                >
                                  <div className="min-w-0">
                                    <p className="font-medium text-[var(--label)]">
                                      <span className="font-mono font-bold tabular-nums text-[var(--accent-text)]">
                                        {it.quantity}×
                                      </span>{' '}
                                      {it.item_name_snapshot}
                                      {it.variant_name_snapshot && (
                                        <span className="text-[var(--label-2)]">
                                          {' '}
                                          ({it.variant_name_snapshot})
                                        </span>
                                      )}
                                    </p>
                                    {it.special_instructions && (
                                      <p className="mt-0.5 text-[12px] italic text-[var(--label-2)]">
                                        {it.special_instructions}
                                      </p>
                                    )}
                                  </div>
                                  <span
                                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                                      it.item_status === 'ready'
                                        ? 'bg-[var(--green)]/15 text-[var(--green)]'
                                        : it.item_status === 'preparing'
                                          ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                                          : 'bg-[var(--fill)] text-[var(--label-2)]'
                                    }`}
                                  >
                                    {it.item_status}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}

                          {ord.notes && (
                            <p className="mt-2.5 rounded-[10px] bg-[var(--fill-2)]/65 px-3 py-1.5 text-[12px] text-[var(--label-2)]">
                              Note: {ord.notes}
                            </p>
                          )}
                        </div>

                        <div className="mt-3.5 space-y-3 border-t border-[var(--separator)] pt-3">
                          <div className="flex items-center justify-between text-[14px]">
                            <span className="font-mono font-semibold tabular-nums text-[var(--label)]">
                              {fmt(ord.total_poisha)}
                            </span>
                            <StatusBadge tone={orderStatusTone(ord.payment_status)}>
                              <span className="capitalize">{ord.payment_status}</span>
                            </StatusBadge>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {ord.status === 'submitted' && (
                              <button
                                disabled={isBusy}
                                onClick={() => void updateOrderStatus(ord.id, 'accepted')}
                                className="apple-btn-primary !min-h-[38px] flex-1"
                              >
                                <PlayCircle className="h-4 w-4" />
                                Accept
                              </button>
                            )}
                            {(ord.status === 'accepted' ||
                              ord.status === 'preparing' ||
                              ord.status === 'delayed') && (
                              <button
                                disabled={isBusy}
                                onClick={() => void updateOrderStatus(ord.id, 'ready')}
                                className="apple-btn-primary !min-h-[38px] flex-1"
                              >
                                <Clock className="h-4 w-4" />
                                Mark Ready
                              </button>
                            )}
                            {ord.status === 'ready' && (
                              <button
                                disabled={isBusy}
                                onClick={() => void updateOrderStatus(ord.id, 'collected')}
                                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-[var(--green)] px-3 text-[13px] font-semibold text-white transition hover:brightness-105 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                Serve / Collected
                              </button>
                            )}
                            {ord.status === 'awaiting_verification' &&
                              (canCash ? (
                                <button
                                  type="button"
                                  onClick={() => setTab('payments')}
                                  className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-[var(--orange)] px-3 text-[13px] font-semibold text-white transition hover:brightness-105"
                                >
                                  <PauseCircle className="h-4 w-4" />
                                  Verify Cash
                                </button>
                              ) : (
                                <span className="inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-[10px] bg-[var(--fill-2)] px-3 text-[12px] font-medium text-[var(--label-2)]">
                                  <PauseCircle className="h-3.5 w-3.5" />
                                  Cashier Verification Pending
                                </span>
                              ))}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {tab === 'pos' && <PosOrderPanel onCreated={loadOverview} />}
        {tab === 'tables' && <TablesQrPanel />}
        {tab === 'payments' && canCash && <PaymentsClosingPanel />}
      </main>

      {/* Mobile-First Floating Liquid Glass Bottom Tab Bar */}
      <nav
        aria-label="Staff Navigation"
        data-refract="0.9"
        className="apple-glass apple-glass-text fixed inset-x-0 bottom-[calc(10px+env(safe-area-inset-bottom))] z-30 mx-auto flex min-h-[58px] w-[min(92vw,390px)] items-center justify-around rounded-[28px] border px-2 shadow-lg md:hidden"
      >
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`relative flex min-h-[44px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-3 text-[11px] transition ${
                active
                  ? 'font-semibold text-[var(--accent-text)]'
                  : 'font-medium text-[var(--label-2)]'
              }`}
            >
              <Icon className="h-[19px] w-[19px]" strokeWidth={1.85} />
              <span>{t.shortLabel}</span>
              {t.id === 'orders' && urgentBadgeCount > 0 && (
                <span className="absolute right-2 top-1 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[var(--red)] px-1 text-[10px] font-bold leading-[16px] text-white tabular-nums">
                  {urgentBadgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
