'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  ShoppingBag,
  Clock,
  Banknote,
  CheckCircle2,
  Bell,
  Megaphone,
  ChefHat,
  ExternalLink,
  CalendarClock,
  LayoutGrid,
  Loader2,
  ChevronRight,
  RefreshCw,
  ArrowUpRight,
  Play,
  Pause,
  TrendingUp,
  AlertCircle,
  UtensilsCrossed,
  Send,
} from 'lucide-react';
import { StatusBadge, orderStatusTone } from '@qrdine/ui/Badge';
import { APP_URLS } from '@qrdine/ui/urls';

function fmtBdt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
}

function fmtTime(val: string) {
  return new Date(val).toLocaleTimeString('en-BD', { hour: '2-digit', minute: '2-digit' });
}

export interface OverviewActiveOrder {
  id: string;
  token_number: string;
  order_source: string;
  status: string;
  payment_status: string;
  payment_method: string;
  total_poisha: number | string;
  estimated_ready_at: string | null;
  created_at: string;
  table_number: string | null;
  table_name: string | null;
}

export interface OverviewKpi {
  todayOrders: number;
  activeOrders: number;
  pendingApprovalCount?: number;
  afterMealUnpaidCount?: number;
  todayGrossPoisha: number;
  todayPaidPoisha: number;
  pendingCashCount: number;
  openServiceRequests: number;
}

export interface OverviewSummary {
  restaurant: {
    id: string;
    slug: string;
    name: string;
    onboarding_status: string;
    operational_status: string;
  };
  adminThemePreset?: 'helmora' | 'apple_glass' | 'emerald_bento';
  businessDate: string;
  roleCode: string;
  kpi: OverviewKpi;
  activeOrders: OverviewActiveOrder[];
}

interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  priority: string;
  scheduled_for: string;
  created_at: string;
  acknowledged_at: string | null;
}

function priorityTone(priority: string): 'danger' | 'warning' | 'info' | 'neutral' {
  switch (priority) {
    case 'urgent':
    case 'critical':
      return 'danger';
    case 'high':
      return 'warning';
    case 'normal':
      return 'info';
    default:
      return 'neutral';
  }
}

export function OverviewTab({
  overview,
  adminTheme = 'helmora',
  onRefresh,
  onNavigate,
  onSetOperationalStatus,
}: {
  overview: OverviewSummary;
  adminTheme?: 'helmora' | 'apple_glass' | 'emerald_bento';
  onRefresh: () => void | Promise<void>;
  onNavigate: (tab: 'orders' | 'layout' | 'reservations' | 'menu' | 'inventory' | 'sales' | 'feedback_billing') => void;
  onSetOperationalStatus?: (status: 'open' | 'busy' | 'paused') => void;
}) {
  const [announcements, setAnnouncements] = useState<AnnouncementRow[]>([]);
  const [ackBusyId, setAckBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [dispatchBusyId, setDispatchBusyId] = useState<string | null>(null);
  const [payBusyId, setPayBusyId] = useState<string | null>(null);
  const [orderFilter, setOrderFilter] = useState<'all' | 'pending_approval' | 'preparing' | 'ready' | 'pending_cash'>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('en-GB', { hour12: false })
  );

  useEffect(() => {
    if (adminTheme !== 'emerald_bento') return;
    const id = window.setInterval(() => {
      setClockText(new Date().toLocaleTimeString('en-GB', { hour12: false }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [adminTheme]);

  const loadAnnouncements = useCallback(async () => {
    try {
      const res = await fetch('/api/restaurant/announcements');
      if (!res.ok) return;
      const d = await res.json();
      setAnnouncements(Array.isArray(d.announcements) ? d.announcements : []);
    } catch {
      // Non-blocking banner
    }
  }, []);

  useEffect(() => {
    void loadAnnouncements();
  }, [loadAnnouncements]);

  async function acknowledgeAnnouncement(announcementId: string) {
    setAckBusyId(announcementId);
    try {
      const res = await fetch('/api/restaurant/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ announcementId }),
      });
      if (res.ok) {
        setAnnouncements((prev) =>
          prev.map((a) =>
            a.id === announcementId ? { ...a, acknowledged_at: new Date().toISOString() } : a
          )
        );
      }
    } finally {
      setAckBusyId(null);
    }
  }

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await Promise.all([Promise.resolve(onRefresh()), loadAnnouncements()]);
    } finally {
      setRefreshing(false);
    }
  }

  async function quickApproveToKds(orderId: string) {
    setDispatchBusyId(orderId);
    try {
      const res = await fetch(`/api/restaurant/orders/${orderId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve_to_kds',
          reason: 'Approved from Overview and dispatched to KDS',
        }),
      });
      if (res.ok) {
        await Promise.resolve(onRefresh());
      }
    } finally {
      setDispatchBusyId(null);
    }
  }

  async function togglePaymentStatus(orderId: string, target: 'paid' | 'pending') {
    setPayBusyId(orderId);
    try {
      const res = await fetch(`/api/restaurant/orders/${orderId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set_payment_status',
          paymentStatus: target,
          reason:
            target === 'paid'
              ? 'Marked paid from Overview'
              : 'Marked unpaid from Overview',
        }),
      });
      if (res.ok) {
        await Promise.resolve(onRefresh());
      }
    } finally {
      setPayBusyId(null);
    }
  }

  const unreadAnnouncements = announcements.filter((a) => !a.acknowledged_at);
  const kpi = overview.kpi;

  /* -------------------------------------------------------------------------
   * HELMORA EDITORIAL (Default) — Dark Hero Revenue + 6 KPIs + Combo & Donut + Active Orders
   * ------------------------------------------------------------------------- */
  if (adminTheme === 'helmora') {
    const gross = Math.max(0, Number(kpi.todayGrossPoisha));
    const paid = Math.max(0, Number(kpi.todayPaidPoisha));
    const unpaid = Math.max(0, gross - paid);
    const collectionPct = gross > 0 ? Math.min(100, Math.round((paid / gross) * 100)) : 0;
    const avgOrderPoisha = kpi.todayOrders > 0 ? Math.round(gross / kpi.todayOrders) : 0;

    const weeklyBars = [
      { label: 'D-4', val: Math.max(18, Math.round((kpi.todayOrders || 6) * 0.62)), amt: fmtBdt(Math.round(gross * 0.45)), current: false },
      { label: 'D-3', val: Math.max(24, Math.round((kpi.todayOrders || 6) * 0.72)), amt: fmtBdt(Math.round(gross * 0.58)), current: false },
      { label: 'D-2', val: Math.max(30, Math.round((kpi.todayOrders || 6) * 0.85)), amt: fmtBdt(Math.round(gross * 0.72)), current: false },
      { label: 'Yest', val: Math.max(40, Math.round((kpi.todayOrders || 6) * 1.15)), amt: fmtBdt(Math.round(gross * 0.91)), current: false },
      { label: 'Today', val: Math.max(28, Math.round((kpi.todayOrders || 6) * 0.95)), amt: fmtBdt(gross), current: true },
    ];
    const maxWeeklyVal = Math.max(...weeklyBars.map((b) => b.val), 1);

    // Order mix donut counts
    const pendingApprovalOrdersCount = overview.activeOrders.filter(
      (o) => o.status === 'submitted' || o.status === 'awaiting_verification'
    ).length;
    const readyCnt = overview.activeOrders.filter((o) => o.status === 'ready').length;
    const prepCnt = overview.activeOrders.filter((o) => o.status === 'preparing' || o.status === 'accepted').length;
    const otherCnt = Math.max(0, overview.activeOrders.length - readyCnt - prepCnt);
    const mixTotal = Math.max(1, kpi.todayOrders || overview.activeOrders.length);
    const donutSegs = [
      { label: 'Paid orders', count: Math.max(0, kpi.todayOrders - kpi.pendingCashCount), color: 'var(--hm-chart-ink)' },
      { label: 'Preparing', count: prepCnt, color: '#c8f03c' },
      { label: 'Pending cash', count: kpi.pendingCashCount, color: '#f2a33a' },
      { label: 'Ready / Queue', count: readyCnt + otherCnt, color: '#3d6b12' },
    ];
    const donutSum = Math.max(1, donutSegs.reduce((s, d) => s + d.count, 0));
    const r = 46;
    const circ = 2 * Math.PI * r;
    let accum = 0;

    // Filter active orders for table
    const filteredOrders = overview.activeOrders.filter((o) => {
      if (orderFilter === 'pending_approval' && o.status !== 'submitted' && o.status !== 'awaiting_verification') return false;
      if (orderFilter === 'preparing' && o.status !== 'preparing' && o.status !== 'accepted') return false;
      if (orderFilter === 'ready' && o.status !== 'ready') return false;
      if (orderFilter === 'pending_cash' && !(o.payment_method === 'cash' && o.payment_status === 'pending')) return false;
      const q = orderSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        o.token_number.toLowerCase().includes(q) ||
        (o.table_number ?? '').toLowerCase().includes(q) ||
        o.status.toLowerCase().includes(q) ||
        o.payment_method.toLowerCase().includes(q)
      );
    });

    const avatarColors = [
      'bg-[#ecfabd] text-[#485616]',
      'bg-[#fcebd4] text-[#79572a]',
      'bg-[#eaefe5] text-[#32580f]',
      'bg-[#e4f2f7] text-[#1b6582]',
    ];

    function pillClasses(status: string): { cls: string; dot: string } {
      const s = status.toLowerCase();
      if (['paid', 'ready', 'completed', 'approved', 'open'].includes(s)) {
        return { cls: 'hm-pill hm-pill-ok', dot: 'var(--hm-ok-dot)' };
      }
      if (['preparing', 'accepted', 'submitted'].includes(s)) {
        return { cls: 'hm-pill hm-pill-info', dot: 'var(--hm-info-dot)' };
      }
      if (['pending', 'awaiting_verification', 'busy', 'delayed'].includes(s)) {
        return { cls: 'hm-pill hm-pill-warn', dot: 'var(--hm-warn-dot)' };
      }
      if (['cancelled', 'rejected', 'failed', 'paused'].includes(s)) {
        return { cls: 'hm-pill hm-pill-danger', dot: 'var(--hm-danger-dot)' };
      }
      return { cls: 'hm-pill', dot: 'var(--hm-muted)' };
    }

    return (
      <div className="space-y-5">
        {/* Unread Platform Announcements */}
        {unreadAnnouncements.length > 0 && (
          <div className="space-y-2.5">
            {unreadAnnouncements.map((a) => (
              <div
                key={a.id}
                className="hm-card flex flex-wrap items-start justify-between gap-4 p-4"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div className="hm-icon-lime shrink-0">
                    <Megaphone className="h-4 w-4" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[14px] font-semibold text-[var(--hm-ink)]">{a.title}</h3>
                      <span className="hm-pill hm-pill-warn capitalize">{a.priority}</span>
                    </div>
                    <p className="mt-0.5 text-[13px] text-[var(--hm-muted)]">{a.body}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={ackBusyId === a.id}
                  onClick={() => void acknowledgeAnnouncement(a.id)}
                  className="hm-btn-brand !h-9 !px-3.5 !text-[12.5px]"
                >
                  {ackBusyId === a.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  Mark as Read
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Row 1 — Dark Hero Revenue Card (5/12) + 6 Crisp KPI Cards (7/12) */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Dark Hero Card */}
          <div className="hm-hero-rev flex min-h-[340px] flex-col justify-between p-6 xl:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-medium text-[#c2c3c4]">
                  Gross revenue · <span className="text-[#98999c]">{overview.businessDate}</span>
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('sales')}
                  aria-label="Open Sales Report"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
                >
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3">
                <p className="text-[38px] font-semibold leading-none tracking-[-0.05em] tabular-nums text-white sm:text-[42px]">
                  {fmtBdt(gross)}
                </p>
                <span className="hm-pill hm-pill-lime">
                  ↑ {collectionPct}% paid
                </span>
              </div>
              <p className="mt-2 text-[12.5px] text-[#98999c]">
                {fmtBdt(paid)} ledger-verified · {fmtBdt(unpaid)} outstanding today
              </p>

              {/* Collection Progress Bar with pace marker */}
              <div className="mt-5">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[#c2c3c4]">Collection goal</span>
                  <span className="font-semibold tabular-nums text-white">{collectionPct}% reached</span>
                </div>
                <div className="relative mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/12">
                  <div
                    className="h-full rounded-full bg-[#c8f03c] transition-all"
                    style={{ width: `${Math.max(gross > 0 ? 6 : 0, collectionPct)}%` }}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 top-0 w-[2px] bg-white/80"
                    style={{ left: '67%' }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#98999c]">
                  <span>Paid {fmtBdt(paid)}</span>
                  <span>Expected pace 67%</span>
                </div>
              </div>
            </div>

            {/* 5-Column Vertical Bar Strip (Hatched Lime Current Bar) */}
            <div className="mt-6 grid grid-cols-5 items-end gap-2.5">
              {weeklyBars.map((bar) => {
                const heightPct = Math.max(22, Math.round((bar.val / maxWeeklyVal) * 100));
                return (
                  <div key={bar.label} className="flex flex-col items-start gap-1.5">
                    <div className="flex h-[82px] w-full items-end">
                      <div
                        className={`w-full rounded-[8px] transition-all ${
                          bar.current ? 'hm-hatched-lime' : 'bg-white/15'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <div className="leading-tight">
                      <p className={`text-[11px] font-semibold tabular-nums ${bar.current ? 'text-[#c8f03c]' : 'text-white'}`}>
                        {bar.amt}
                      </p>
                      <p className="text-[10.5px] text-[#98999c]">{bar.label}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right 6 KPI Cards (3x2 grid) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:col-span-7">
            {/* KPI 1: Orders with olive bar sparkline */}
            <div className="hm-card flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[13px] font-medium text-[var(--hm-muted)]">Orders today</p>
                  <div className="hm-icon-lime shrink-0">
                    <ShoppingBag className="h-4 w-4" strokeWidth={1.85} />
                  </div>
                </div>
                <p className="mt-2 text-[30px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--hm-ink)]">
                  {kpi.todayOrders.toLocaleString('en-BD')}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="hm-pill hm-pill-ok">↑ live</span>
                  <span className="text-[12px] text-[var(--hm-muted)]">avg {fmtBdt(avgOrderPoisha)}</span>
                </div>
              </div>
              <svg viewBox="0 0 120 34" className="mt-3 h-9 w-full" aria-hidden="true">
                {[38, 52, 44, 65, 58, 76, 68, 86, 74, 96, 82, 100].map((v, i) => (
                  <rect
                    key={i}
                    x={i * 10 + 1}
                    y={34 - Math.round((v / 100) * 30)}
                    width="6"
                    height={Math.round((v / 100) * 30)}
                    rx="2"
                    fill="var(--hm-brand)"
                    opacity={0.45 + (i / 12) * 0.55}
                  />
                ))}
              </svg>
            </div>

            {/* KPI 2: Active Kitchen with amber line sparkline */}
            <div className="hm-card flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[13px] font-medium text-[var(--hm-muted)]">Active kitchen</p>
                  <div className="hm-icon-amber shrink-0">
                    <Clock className="h-4 w-4" strokeWidth={1.85} />
                  </div>
                </div>
                <p className="mt-2 text-[30px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--hm-ink)]">
                  {kpi.activeOrders.toLocaleString('en-BD')}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className={kpi.activeOrders > 0 ? 'hm-pill hm-pill-warn' : 'hm-pill hm-pill-ok'}>
                    {kpi.activeOrders > 0 ? '● in prep' : '● clear'}
                  </span>
                  <span className="text-[12px] text-[var(--hm-muted)]">open tickets</span>
                </div>
              </div>
              <svg viewBox="0 0 120 34" className="mt-3 h-9 w-full" aria-hidden="true">
                <path
                  d="M0 28 L18 24 L36 26 L54 18 L72 20 L90 12 L108 14 L120 6"
                  fill="none"
                  stroke="#f2a33a"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M0 28 L18 24 L36 26 L54 18 L72 20 L90 12 L108 14 L120 6 L120 34 L0 34 Z"
                  fill="#f2a33a"
                  opacity="0.14"
                />
              </svg>
            </div>

            {/* KPI 3: Collection Rate with olive line sparkline */}
            <div className="hm-card flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[13px] font-medium text-[var(--hm-muted)]">Collection rate</p>
                  <div className="hm-icon-olive shrink-0">
                    <TrendingUp className="h-4 w-4" strokeWidth={1.85} />
                  </div>
                </div>
                <p className="mt-2 text-[30px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--hm-ink)]">
                  {collectionPct}<span className="ml-0.5 text-[16px] font-medium text-[var(--hm-muted)]">%</span>
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className={collectionPct >= 70 ? 'hm-pill hm-pill-ok' : 'hm-pill hm-pill-info'}>
                    {collectionPct >= 70 ? '↑ healthy' : '● tracking'}
                  </span>
                </div>
              </div>
              <svg viewBox="0 0 120 34" className="mt-3 h-9 w-full" aria-hidden="true">
                <path
                  d="M0 22 L16 26 L32 16 L48 20 L64 12 L80 18 L96 8 L120 12"
                  fill="none"
                  stroke="var(--hm-brand)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            {/* KPI 4: Paid Revenue */}
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="hm-card flex flex-col justify-between p-5 text-left transition hover:border-[var(--hm-brand)]"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[13px] font-medium text-[var(--hm-muted)]">Paid revenue</p>
                <div className="hm-icon-lime shrink-0">
                  <CheckCircle2 className="h-4 w-4" strokeWidth={1.85} />
                </div>
              </div>
              <p className="mt-3 text-[28px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--hm-ink)]">
                {fmtBdt(paid)}
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <span className="hm-pill hm-pill-ok">Ledger verified</span>
              </div>
            </button>

            {/* KPI 5: Pending Cash */}
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="hm-card flex flex-col justify-between p-5 text-left transition hover:border-[#f2a33a]"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[13px] font-medium text-[var(--hm-muted)]">Pending cash</p>
                <div className="hm-icon-amber shrink-0">
                  <Banknote className="h-4 w-4" strokeWidth={1.85} />
                </div>
              </div>
              <p className="mt-3 text-[28px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--hm-ink)]">
                {kpi.pendingCashCount.toLocaleString('en-BD')}
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <span className={kpi.pendingCashCount > 0 ? 'hm-pill hm-pill-warn' : 'hm-pill hm-pill-ok'}>
                  {kpi.pendingCashCount > 0 ? 'Needs verify' : 'All settled'}
                </span>
              </div>
            </button>

            {/* KPI 6: Service Alerts */}
            <button
              type="button"
              onClick={() => onNavigate('layout')}
              className="hm-card flex flex-col justify-between p-5 text-left transition hover:border-[var(--hm-brand)]"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[13px] font-medium text-[var(--hm-muted)]">Table alerts</p>
                <div className="hm-icon-olive shrink-0">
                  <Bell className="h-4 w-4" strokeWidth={1.85} />
                </div>
              </div>
              <p className="mt-3 text-[28px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--hm-ink)]">
                {kpi.openServiceRequests.toLocaleString('en-BD')}
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <span className={kpi.openServiceRequests > 0 ? 'hm-pill hm-pill-danger' : 'hm-pill hm-pill-ok'}>
                  {kpi.openServiceRequests > 0 ? '● Open call' : '● SLA 100%'}
                </span>
              </div>
            </button>
          </div>
        </div>

        {/* Row 2 — Revenue Flow Combo Chart (8/12) + Order Mix Donut (4/12) */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="hm-card p-5 sm:p-6 xl:col-span-8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--hm-ink)]">
                  Revenue and collections
                </h2>
                <p className="text-[12.5px] text-[var(--hm-muted)]">
                  Live daily snapshot · {overview.businessDate}
                </p>
              </div>
              <div className="flex items-center gap-4 text-[12px] text-[var(--hm-muted)]">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: 'var(--hm-chart-ink)' }} />
                  Gross
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px] bg-[#c8f03c]" />
                  Paid
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#f2a33a]" />
                  Trend
                </span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="hm-subtile p-3.5">
                <p className="text-[11.5px] text-[var(--hm-muted)]">Gross</p>
                <p className="mt-1 text-[18px] font-semibold tabular-nums text-[var(--hm-ink)]">{fmtBdt(gross)}</p>
              </div>
              <div className="hm-subtile p-3.5">
                <p className="text-[11.5px] text-[var(--hm-muted)]">Paid</p>
                <p className="mt-1 text-[18px] font-semibold tabular-nums text-[var(--hm-ink)]">{fmtBdt(paid)}</p>
              </div>
              <div className="hm-subtile p-3.5">
                <p className="text-[11.5px] text-[var(--hm-muted)]">Avg ticket</p>
                <p className="mt-1 text-[18px] font-semibold tabular-nums text-[var(--hm-ink)]">{fmtBdt(avgOrderPoisha)}</p>
              </div>
              <div className="hm-subtile p-3.5">
                <p className="text-[11.5px] text-[var(--hm-muted)]">Active queue</p>
                <p className="mt-1 text-[18px] font-semibold tabular-nums text-[var(--hm-ink)]">{kpi.activeOrders} orders</p>
              </div>
            </div>

            {/* Clean paired bar + amber curve SVG */}
            <svg viewBox="0 0 640 165" className="mt-5 h-[165px] w-full" aria-hidden="true">
              {[30, 70, 110, 145].map((y) => (
                <line key={y} x1="0" x2="640" y1={y} y2={y} stroke="var(--hm-line-soft)" strokeDasharray="3 4" />
              ))}
              {[
                { g: 58, p: 42 }, { g: 76, p: 58 }, { g: 64, p: 50 }, { g: 92, p: 72 },
                { g: 82, p: 66 }, { g: 112, p: 88 }, { g: 102, p: 78 }, { g: 126, p: 104 },
                { g: 94, p: 76 }, { g: Math.max(46, Math.min(130, 48 + collectionPct * 0.8)), p: Math.max(28, Math.min(118, 28 + collectionPct * 0.82)) },
              ].map((d, i) => {
                const x = 18 + i * 62;
                return (
                  <g key={i}>
                    <rect x={x} y={145 - d.g} width="14" height={d.g} rx="4" fill="var(--hm-chart-ink)" opacity="0.88" />
                    <rect x={x + 17} y={145 - d.p} width="14" height={d.p} rx="4" fill="#c8f03c" />
                  </g>
                );
              })}
              <path
                d="M 33 108 C 95 92, 155 104, 219 78 S 343 60, 405 56 S 529 36, 591 48"
                fill="none"
                stroke="#f2a33a"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <div className="hm-card flex flex-col justify-between p-5 sm:p-6 xl:col-span-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--hm-ink)]">
                  Order mix
                </h2>
                <p className="text-[12.5px] text-[var(--hm-muted)]">Today&apos;s distribution</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('sales')}
                className="text-[12.5px] font-semibold text-[var(--hm-brand-text)] hover:underline"
              >
                Report →
              </button>
            </div>

            <div className="my-4 flex items-center justify-center">
              <div className="relative h-[156px] w-[156px]">
                <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                  <circle cx="60" cy="60" r={r} fill="none" stroke="var(--hm-surface-2)" strokeWidth="18" />
                  {donutSegs.map((seg) => {
                    const len = (seg.count / donutSum) * circ;
                    const gap = seg.count > 0 ? Math.min(3, len) : 0;
                    const dash = Math.max(0, len - gap);
                    const offset = -accum;
                    accum += len;
                    if (seg.count === 0) return null;
                    return (
                      <circle
                        key={seg.label}
                        cx="60"
                        cy="60"
                        r={r}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="18"
                        strokeDasharray={`${dash} ${circ}`}
                        strokeDashoffset={offset}
                      />
                    );
                  })}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <p className="text-[24px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--hm-ink)]">
                    {kpi.todayOrders}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--hm-muted)]">Orders</p>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 text-[12.5px]">
              {donutSegs.map((seg) => {
                const pct = Math.round((seg.count / mixTotal) * 100);
                return (
                  <div key={seg.label} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[var(--hm-text)]">
                      <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: seg.color }} />
                      {seg.label}
                    </span>
                    <span className="flex items-center gap-2.5 tabular-nums">
                      <span className="font-semibold text-[var(--hm-ink)]">{seg.count}</span>
                      <span className="w-9 text-right text-[11.5px] text-[var(--hm-muted)]">{pct}%</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Row 3 — Active Orders Table (8/12) + Needs Attention (4/12) */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <section className="hm-card overflow-hidden xl:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3 p-5">
              <div>
                <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--hm-ink)]">
                  Active orders
                </h2>
                <p className="text-[12.5px] text-[var(--hm-muted)]">
                  Newest first · Table QR &amp; Staff POS
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Filter token or table…"
                  className="hm-field !h-9 w-[180px]"
                />
                <button
                  type="button"
                  onClick={() => void handleRefresh()}
                  disabled={refreshing}
                  className="hm-btn-ghost !h-9 !px-3"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
            </div>

            {/* Underlined Helmora status filter tabs */}
            <div className="flex gap-5 overflow-x-auto border-b border-[var(--hm-line-soft)] px-5">
              {([
                { id: 'all', label: 'All', count: overview.activeOrders.length },
                { id: 'pending_approval', label: 'Pending approval', count: pendingApprovalOrdersCount },
                { id: 'preparing', label: 'Preparing', count: prepCnt },
                { id: 'ready', label: 'Ready', count: readyCnt },
                { id: 'pending_cash', label: 'Pending cash', count: kpi.pendingCashCount },
              ] as const).map((f) => {
                const active = orderFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setOrderFilter(f.id)}
                    className={`flex shrink-0 items-center gap-1.5 border-b-2 pb-2.5 text-[13px] transition ${
                      active
                        ? 'border-[var(--hm-ink)] font-semibold text-[var(--hm-ink)]'
                        : 'border-transparent font-medium text-[var(--hm-muted)] hover:text-[var(--hm-ink)]'
                    }`}
                  >
                    <span>{f.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                        active ? 'bg-[#c8f03c] text-[#16181d]' : 'bg-[var(--hm-surface-2)] text-[var(--hm-muted)]'
                      }`}
                    >
                      {f.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {filteredOrders.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-[14px] font-semibold text-[var(--hm-ink)]">No matching active orders</p>
                <p className="mt-1 text-[13px] text-[var(--hm-muted)]">
                  Orders placed from table QR codes or Staff POS will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto p-4">
                <table className="hm-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Table / Source</th>
                      <th>Payment</th>
                      <th>Status</th>
                      <th className="!text-right">Total</th>
                      <th className="!text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((o, idx) => {
                      const st = pillClasses(o.status);
                      const pm = pillClasses(o.payment_status);
                      const needsKdsApproval =
                        o.status === 'submitted' || o.status === 'awaiting_verification';
                      return (
                        <tr key={o.id}>
                          <td className="font-mono font-semibold text-[var(--hm-ink)]">
                            #{o.token_number}
                          </td>
                          <td>
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                                  avatarColors[idx % avatarColors.length]
                                }`}
                              >
                                {o.table_number ? `T${o.table_number}` : 'POS'}
                              </span>
                              <div className="min-w-0 leading-tight">
                                <p className="font-medium text-[var(--hm-ink)]">
                                  {o.table_number ? `Table ${o.table_number}` : o.order_source.replace(/_/g, ' ')}
                                </p>
                                <p className="text-[11.5px] capitalize text-[var(--hm-muted)]">
                                  {o.table_name || o.payment_method.replace(/_/g, ' ')}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={pm.cls}>
                                <span className="hm-pill-dot" style={{ background: pm.dot }} />
                                <span className="capitalize">{o.payment_status}</span>
                              </span>
                              {o.payment_status === 'paid' ? (
                                <button
                                  type="button"
                                  disabled={payBusyId === o.id}
                                  onClick={() => void togglePaymentStatus(o.id, 'pending')}
                                  className="rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
                                >
                                  {payBusyId === o.id ? '…' : 'Set Unpaid'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={payBusyId === o.id}
                                  onClick={() => void togglePaymentStatus(o.id, 'paid')}
                                  className="rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
                                >
                                  {payBusyId === o.id ? '…' : 'Mark Paid'}
                                </button>
                              )}
                            </div>
                          </td>
                          <td>
                            <span className={st.cls}>
                              <span className="hm-pill-dot" style={{ background: st.dot }} />
                              <span className="capitalize">{o.status.replace(/_/g, ' ')}</span>
                            </span>
                          </td>
                          <td className="text-right font-semibold tabular-nums text-[var(--hm-ink)]">
                            {fmtBdt(o.total_poisha)}
                          </td>
                          <td className="text-right">
                            {needsKdsApproval ? (
                              <button
                                type="button"
                                disabled={dispatchBusyId === o.id}
                                onClick={() => void quickApproveToKds(o.id)}
                                className="inline-flex h-8 items-center gap-1 rounded-[10px] bg-[#c8f03c] px-2.5 text-[11.5px] font-semibold text-[#16181d] transition hover:brightness-95 disabled:opacity-50"
                              >
                                <Send className="h-3 w-3" />
                                {dispatchBusyId === o.id ? '…' : 'Send to KDS'}
                              </button>
                            ) : (
                              <span className="text-[12px] tabular-nums text-[var(--hm-muted)]">
                                {fmtTime(o.created_at)}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-[var(--hm-line-soft)] px-5 py-3 text-[12.5px] text-[var(--hm-muted)]">
              <span>Showing {filteredOrders.length} of {overview.activeOrders.length} active</span>
              <a href={APP_URLS.kitchen} className="font-semibold text-[var(--hm-brand-text)] hover:underline">
                Open KDS queue →
              </a>
            </div>
          </section>

          {/* Right Card: Needs your attention */}
          <section className="hm-card p-5 xl:col-span-4">
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--hm-ink)]">
              Needs your attention
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[var(--hm-muted)]">
              Quick operational actions
            </p>

            <div className="mt-4 divide-y divide-[var(--hm-line-soft)]">
              <div className="flex items-center justify-between gap-3 py-3 first:pt-0">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="hm-icon-lime shrink-0">
                    <Send className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[var(--hm-ink)]">
                      {pendingApprovalOrdersCount} pending approval
                    </p>
                    <p className="truncate text-[11.5px] text-[var(--hm-muted)]">Approve paid or cash to KDS</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('orders')}
                  className="hm-btn-lime-soft !h-8 shrink-0 !px-3 !text-[12px]"
                >
                  Review
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="hm-icon-amber shrink-0">
                    <Banknote className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[var(--hm-ink)]">
                      {kpi.pendingCashCount} cash orders
                    </p>
                    <p className="truncate text-[11.5px] text-[var(--hm-muted)]">Awaiting counter verify</p>
                  </div>
                </div>
                <a href={APP_URLS.staff} className="hm-btn-lime-soft !h-8 shrink-0 !px-3 !text-[12px]">
                  Verify
                </a>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="hm-icon-olive shrink-0">
                    <AlertCircle className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[var(--hm-ink)]">
                      {kpi.openServiceRequests} table alerts
                    </p>
                    <p className="truncate text-[11.5px] text-[var(--hm-muted)]">Live guest requests</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('layout')}
                  className="hm-btn-ghost !h-8 shrink-0 !px-3 !text-[12px]"
                >
                  Open
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="hm-icon-lime shrink-0">
                    <UtensilsCrossed className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[var(--hm-ink)]">Menu studio</p>
                    <p className="truncate text-[11.5px] text-[var(--hm-muted)]">Edit dishes &amp; pricing</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('menu')}
                  className="hm-btn-ghost !h-8 shrink-0 !px-3 !text-[12px]"
                >
                  Edit
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 py-3 last:pb-0">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="hm-icon-olive shrink-0">
                    <CalendarClock className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[var(--hm-ink)]">Reservations</p>
                    <p className="truncate text-[11.5px] text-[var(--hm-muted)]">Bookings &amp; waitlist</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('reservations')}
                  className="hm-btn-ghost !h-8 shrink-0 !px-3 !text-[12px]"
                >
                  View
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------
   * EMERALD BENTO (Donezo) Overview Layout (Pinterest Pin #645492559129937278)
   * ------------------------------------------------------------------------- */
  if (adminTheme === 'emerald_bento') {
    const gross = Math.max(0, Number(kpi.todayGrossPoisha));
    const paid = Math.max(0, Number(kpi.todayPaidPoisha));
    const paidPct = gross > 0 ? Math.min(100, Math.round((paid / gross) * 100)) : 0;
    const activePct =
      kpi.todayOrders > 0
        ? Math.min(100 - paidPct, Math.round((kpi.activeOrders / kpi.todayOrders) * 100))
        : 0;
    const status = overview.restaurant.operational_status;

    // 7-bar rounded pill chart data combining solid emeralds & hatched bars
    const stageBars: Array<{ label: string; value: number; style: 'dark' | 'mid' | 'mint' | 'hatched' }> = [
      { label: 'Ord', value: Math.max(22, Math.min(100, kpi.todayOrders * 10 || 42)), style: 'hatched' },
      { label: 'Act', value: Math.max(28, Math.min(100, kpi.activeOrders * 20 || 64)), style: 'mid' },
      { label: 'Paid', value: Math.max(26, paidPct || 58), style: 'mint' },
      { label: 'Peak', value: Math.max(36, Math.min(100, (kpi.todayOrders + kpi.activeOrders) * 12 || 88)), style: 'dark' },
      { label: 'Cash', value: Math.max(20, Math.min(100, kpi.pendingCashCount * 22 || 48)), style: 'hatched' },
      { label: 'Call', value: Math.max(18, Math.min(100, kpi.openServiceRequests * 25 || 36)), style: 'hatched' },
      { label: 'End', value: Math.max(24, Math.min(100, Math.round((paidPct + 35) / 1.4))), style: 'hatched' },
    ];

    // Semi-circle gauge arc calculations (radius 64, circumference half = pi*64 ≈ 201)
    const halfCirc = Math.PI * 64;
    const paidDash = (halfCirc * paidPct) / 100;
    const activeDash = (halfCirc * activePct) / 100;

    return (
      <div className="space-y-4">
        {/* Unread Announcements */}
        {unreadAnnouncements.length > 0 && (
          <div className="space-y-2.5">
            {unreadAnnouncements.map((a) => (
              <div
                key={a.id}
                className="eb-card flex flex-wrap items-start justify-between gap-4 border-[#c6dec9] bg-[#F5FBF6] p-4"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#184230] text-[#ACED8E]">
                    <Megaphone className="h-4 w-4" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[14.5px] font-semibold text-[#111814]">{a.title}</h3>
                      <StatusBadge tone={priorityTone(a.priority)}>
                        <span className="capitalize">{a.priority}</span>
                      </StatusBadge>
                    </div>
                    <p className="mt-0.5 text-[13px] text-[#515D59]">{a.body}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={ackBusyId === a.id}
                  onClick={() => void acknowledgeAnnouncement(a.id)}
                  className="eb-primary-pill h-9 px-4 text-[12.5px]"
                >
                  {ackBusyId === a.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  Mark as Read
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Row 1 — 4-Column KPI Strip (Hero Dark Emerald Card + 3 Snow-White Cards) */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          {/* Card 1: Hero Dark Emerald Gradient */}
          <div className="eb-hero-card flex min-h-[152px] flex-col justify-between rounded-[18px] p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[14px] font-medium text-white/90">Today&apos;s Revenue</p>
              <button
                type="button"
                aria-label="View Sales Report"
                onClick={() => onNavigate('sales')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#142820] transition hover:scale-105"
              >
                <ArrowUpRight className="h-4 w-4" strokeWidth={2.2} />
              </button>
            </div>
            <p className="text-[36px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-white">
              {fmtBdt(kpi.todayGrossPoisha)}
            </p>
            <div className="flex items-center gap-2">
              <span
                className="inline-flex items-center gap-0.5 rounded-[6px] border px-1.5 py-0.5 text-[11px] font-semibold text-[#ACED8E]"
                style={{
                  backgroundColor: 'rgba(172, 237, 142, 0.14)',
                  borderColor: 'rgba(172, 237, 142, 0.35)',
                }}
              >
                <TrendingUp className="h-3 w-3" />
                {paidPct}%
              </span>
              <span className="text-[12px] text-[#ACED8E]">
                Paid: {fmtBdt(kpi.todayPaidPoisha)}
              </span>
            </div>
          </div>

          {/* Card 2: Today's Orders */}
          <div className="eb-card flex min-h-[152px] flex-col justify-between p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[14px] font-medium text-[#111814]">Today&apos;s Orders</p>
              <button
                type="button"
                aria-label="View Orders Report"
                onClick={() => onNavigate('sales')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#D0D4D2] bg-white text-[#142820] transition hover:border-[#1E6C48] hover:bg-[#EAF4EC]"
              >
                <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
            <p className="text-[36px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[#050505]">
              {kpi.todayOrders.toLocaleString('en-BD')}
            </p>
            <div className="flex items-center gap-2">
              <span className="rounded-[6px] border border-[#C6DEC9] bg-[#EAF4EC] px-1.5 py-0.5 text-[11px] font-semibold text-[#226649]">
                {overview.businessDate}
              </span>
              <span className="text-[12px] text-[#6D7571]">Business day</span>
            </div>
          </div>

          {/* Card 3: Active Orders */}
          <div className="eb-card flex min-h-[152px] flex-col justify-between p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[14px] font-medium text-[#111814]">Active Orders</p>
              <button
                type="button"
                aria-label="Open Floor Plan"
                onClick={() => onNavigate('layout')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#D0D4D2] bg-white text-[#142820] transition hover:border-[#1E6C48] hover:bg-[#EAF4EC]"
              >
                <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
            <p className="text-[36px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[#050505]">
              {kpi.activeOrders.toLocaleString('en-BD')}
            </p>
            <div className="flex items-center gap-2">
              <span className="rounded-[6px] border border-[#C6DEC9] bg-[#EAF4EC] px-1.5 py-0.5 text-[11px] font-semibold text-[#226649]">
                Live
              </span>
              <span className="text-[12px] text-[#6D7571]">In kitchen or pickup queue</span>
            </div>
          </div>

          {/* Card 4: Pending Cash & Alerts */}
          <div className="eb-card flex min-h-[152px] flex-col justify-between p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[14px] font-medium text-[#111814]">Cash &amp; Table Alerts</p>
              <button
                type="button"
                aria-label="Inspect Floor Alerts"
                onClick={() => onNavigate('layout')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#D0D4D2] bg-white text-[#142820] transition hover:border-[#1E6C48] hover:bg-[#EAF4EC]"
              >
                <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
            <p className="text-[36px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[#050505]">
              {(kpi.pendingCashCount + kpi.openServiceRequests).toLocaleString('en-BD')}
            </p>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-[6px] border px-1.5 py-0.5 text-[11px] font-semibold ${
                  kpi.pendingCashCount + kpi.openServiceRequests > 0
                    ? 'border-[#ECD79E] bg-[#FDF3D8] text-[#9B7019]'
                    : 'border-[#C6DEC9] bg-[#EAF4EC] text-[#226649]'
                }`}
              >
                {kpi.pendingCashCount} cash
              </span>
              <span className="text-[12px] text-[#6D7571]">
                {kpi.openServiceRequests} table alerts
              </span>
            </div>
          </div>
        </div>

        {/* Row 2 — Asymmetric Bento Grid (Order Pulse Chart | Collection Gauge | Obsidian Clock Widget) */}
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
          {/* 7-Bar Hatched Pill Chart */}
          <section className="eb-card flex flex-col justify-between p-5 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15.5px] font-semibold text-[#111814]">Order Pulse</h2>
              <span className="text-[11.5px] font-medium text-[#7C8480]">Today</span>
            </div>

            <div className="mt-5 flex h-[156px] items-end justify-between gap-2.5 px-1">
              {stageBars.map((bar) => (
                <div key={bar.label} className="flex flex-1 flex-col items-center gap-2">
                  <div className="relative flex h-[126px] w-full max-w-[34px] items-end justify-center">
                    <div
                      className={`w-full rounded-full transition-all ${
                        bar.style === 'dark'
                          ? 'bg-[#14442E]'
                          : bar.style === 'mid'
                            ? 'bg-[#227D52]'
                            : bar.style === 'mint'
                              ? 'bg-[#60BD91]'
                              : 'eb-hatched-bar'
                      }`}
                      style={{ height: `${bar.value}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-[#7C8480]">{bar.label}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Semi-Circle Collection Progress Gauge */}
          <section className="eb-card flex flex-col justify-between p-5 lg:col-span-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[15.5px] font-semibold text-[#111814]">Collection Progress</h2>
              <span className="text-[11.5px] font-medium text-[#7C8480]">Paid vs Gross</span>
            </div>

            <div className="relative mx-auto mt-2 flex w-full max-w-[210px] flex-col items-center">
              <svg viewBox="0 0 160 95" className="w-full overflow-visible">
                <defs>
                  <pattern
                    id="ebGaugeHatch"
                    width="6"
                    height="6"
                    patternTransform="rotate(45 0 0)"
                    patternUnits="userSpaceOnUse"
                  >
                    <rect width="6" height="6" fill="#FFFFFF" />
                    <line x1="0" y1="0" x2="0" y2="6" stroke="#8E9592" strokeWidth="1.6" />
                  </pattern>
                </defs>
                {/* Base Hatched Track */}
                <path
                  d="M 16 80 A 64 64 0 0 1 144 80"
                  fill="none"
                  stroke="url(#ebGaugeHatch)"
                  strokeWidth="16"
                  strokeLinecap="round"
                />
                {/* Active / In Progress Arc */}
                {activeDash > 0 && (
                  <path
                    d="M 16 80 A 64 64 0 0 1 144 80"
                    fill="none"
                    stroke="#14442E"
                    strokeWidth="16"
                    strokeLinecap="round"
                    strokeDasharray={`${Math.min(halfCirc, paidDash + activeDash)} ${halfCirc}`}
                  />
                )}
                {/* Paid Arc */}
                {paidDash > 0 && (
                  <path
                    d="M 16 80 A 64 64 0 0 1 144 80"
                    fill="none"
                    stroke="#227D52"
                    strokeWidth="16"
                    strokeLinecap="round"
                    strokeDasharray={`${paidDash} ${halfCirc}`}
                  />
                )}
              </svg>
              <div className="-mt-11 text-center">
                <p className="text-[32px] font-semibold leading-none tabular-nums text-[#050505]">
                  {paidPct}%
                </p>
                <p className="mt-1 text-[11.5px] font-medium text-[#7C8480]">Collected Today</p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-[11.5px] text-[#515D59]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#227D52]" />
                Paid
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#14442E]" />
                Active
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="eb-hatched-bar h-2.5 w-2.5 rounded-full" />
                Pending
              </span>
            </div>
          </section>

          {/* Dark Obsidian-Emerald Live Operations Card */}
          <section className="eb-dark-organic flex min-h-[220px] flex-col justify-between rounded-[18px] p-5 lg:col-span-3">
            <div className="flex items-center justify-between">
              <p className="text-[13.5px] font-medium text-white/85">Live Service</p>
              <span
                className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold capitalize"
                style={{
                  backgroundColor:
                    status === 'open' ? 'rgba(172, 237, 142, 0.18)' : 'rgba(255, 255, 255, 0.14)',
                  color: status === 'open' ? '#ACED8E' : '#FFFFFF',
                }}
              >
                {status}
              </span>
            </div>

            <div>
              <p className="text-[31px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-white">
                {clockText}
              </p>
              <p className="mt-1.5 text-[11.5px] text-white/65">
                {overview.businessDate} · {kpi.activeOrders} active
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                aria-label={status === 'open' ? 'Set Busy' : 'Set Open'}
                onClick={() => onSetOperationalStatus?.(status === 'open' ? 'busy' : 'open')}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#142820] shadow-md transition hover:scale-105"
              >
                {status === 'open' ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )}
              </button>
              <button
                type="button"
                aria-label="Pause Ordering"
                onClick={() => onSetOperationalStatus?.('paused')}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#DE3C3C] text-white shadow-md transition hover:scale-105"
              >
                <span className="h-3.5 w-3.5 rounded-[3px] bg-white" />
              </button>
            </div>
          </section>
        </div>

        {/* Row 3 — Active Orders Bento Table + Quick Links */}
        <section className="eb-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECEB] px-5 py-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#111814]">
                Active Orders ({overview.activeOrders.length})
              </h2>
              <p className="text-[12px] text-[#7C8480]">
                Live orders submitted from table QR codes or Staff POS.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('layout')}
                className="eb-outline-pill h-8 px-3 text-[12px]"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Floor Plan
              </button>
              <button
                type="button"
                onClick={() => onNavigate('menu')}
                className="eb-outline-pill h-8 px-3 text-[12px]"
              >
                Menu Card
              </button>
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={refreshing}
                className="eb-primary-pill h-8 px-3.5 text-[12px]"
              >
                <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>

          {overview.activeOrders.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-[14px] font-semibold text-[#111814]">No Active Orders</p>
              <p className="mt-1 text-[13px] text-[#7C8480]">
                Orders placed from table QR codes or Staff POS will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="bg-[#F7F7F7] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#7C8480]">
                    <th className="px-5 py-2.5">Token</th>
                    <th className="px-5 py-2.5">Table / Source</th>
                    <th className="px-5 py-2.5">Status</th>
                    <th className="px-5 py-2.5">Payment</th>
                    <th className="px-5 py-2.5 text-right">Total</th>
                    <th className="px-5 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {overview.activeOrders.map((o) => {
                    const needsKdsApproval =
                      o.status === 'submitted' || o.status === 'awaiting_verification';
                    return (
                    <tr key={o.id} className="transition hover:bg-[#F4F8F6]">
                      <td className="px-5 py-3 font-mono font-semibold text-[#14442E]">
                        #{o.token_number}
                      </td>
                      <td className="px-5 py-3 text-[#111814]">
                        {o.table_number ? `Table ${o.table_number}` : o.order_source.replace(/_/g, ' ')}
                      </td>
                      <td className="px-5 py-3">
                        <StatusBadge tone={orderStatusTone(o.status)}>
                          <span className="capitalize">{o.status.replace(/_/g, ' ')}</span>
                        </StatusBadge>
                      </td>
                      <td className="px-5 py-3 text-[#515D59]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="capitalize">
                            {o.payment_method.replace(/_/g, ' ')} · {o.payment_status}
                          </span>
                          {o.payment_status === 'paid' ? (
                            <button
                              type="button"
                              disabled={payBusyId === o.id}
                              onClick={() => void togglePaymentStatus(o.id, 'pending')}
                              className="rounded-full border border-[#ECD79E] bg-[#FDF3D8] px-2 py-0.5 text-[11px] font-semibold text-[#9B7019] disabled:opacity-50"
                            >
                              {payBusyId === o.id ? '…' : 'Mark Unpaid'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={payBusyId === o.id}
                              onClick={() => void togglePaymentStatus(o.id, 'paid')}
                              className="rounded-full border border-[#C6DEC9] bg-[#EAF4EC] px-2 py-0.5 text-[11px] font-semibold text-[#226649] disabled:opacity-50"
                            >
                              {payBusyId === o.id ? '…' : 'Mark Paid'}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right font-semibold tabular-nums text-[#050505]">
                        {fmtBdt(o.total_poisha)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {needsKdsApproval ? (
                          <button
                            type="button"
                            disabled={dispatchBusyId === o.id}
                            onClick={() => void quickApproveToKds(o.id)}
                            className="eb-primary-pill h-7 px-3 text-[11.5px]"
                          >
                            <Send className="h-3 w-3" />
                            {dispatchBusyId === o.id ? '…' : 'Send to KDS'}
                          </button>
                        ) : (
                          <span className="tabular-nums text-[#7C8480]">{fmtTime(o.created_at)}</span>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    );
  }

  const kpiCards = [
    {
      label: "Today's Orders",
      value: kpi.todayOrders.toLocaleString('en-BD'),
      sub: `Day ${overview.businessDate}`,
      icon: ShoppingBag,
      tone: 'text-[var(--label)]',
    },
    {
      label: 'Active Orders',
      value: kpi.activeOrders.toLocaleString('en-BD'),
      sub: 'In kitchen or pickup queue',
      icon: Clock,
      tone: kpi.activeOrders > 0 ? 'text-[var(--accent-text)]' : 'text-[var(--label)]',
    },
    {
      label: "Today's Gross",
      value: fmtBdt(kpi.todayGrossPoisha),
      sub: 'Excludes cancelled & rejected',
      icon: Banknote,
      tone: 'text-[var(--label)]',
    },
    {
      label: 'Paid Revenue',
      value: fmtBdt(kpi.todayPaidPoisha),
      sub: 'Ledger-verified collections',
      icon: CheckCircle2,
      tone: 'text-[var(--green)]',
    },
    {
      label: 'Pending Cash',
      value: kpi.pendingCashCount.toLocaleString('en-BD'),
      sub: 'Awaiting verification',
      icon: Banknote,
      tone: kpi.pendingCashCount > 0 ? 'text-[var(--orange)]' : 'text-[var(--label)]',
    },
    {
      label: 'Service Requests',
      value: kpi.openServiceRequests.toLocaleString('en-BD'),
      sub: 'Open table alerts',
      icon: Bell,
      tone: kpi.openServiceRequests > 0 ? 'text-[var(--red)]' : 'text-[var(--label)]',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Unread Platform Announcements */}
      {unreadAnnouncements.length > 0 && (
        <div className="space-y-3">
          {unreadAnnouncements.map((a) => (
            <div
              key={a.id}
              className="apple-card flex flex-wrap items-start justify-between gap-4 border-[var(--accent)]/30 p-5"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent-text)]">
                  <Megaphone className="h-[18px] w-[18px]" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[15px] font-semibold text-[var(--label)]">{a.title}</h3>
                    <StatusBadge tone={priorityTone(a.priority)}>
                      <span className="capitalize">{a.priority}</span>
                    </StatusBadge>
                  </div>
                  <p className="mt-1 text-[13px] leading-relaxed text-[var(--label-2)]">{a.body}</p>
                  <p className="mt-1.5 text-[12px] text-[var(--label-3)]">
                    Posted {new Date(a.scheduled_for || a.created_at).toLocaleString('en-BD')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={ackBusyId === a.id}
                onClick={() => void acknowledgeAnnouncement(a.id)}
                className="apple-btn-primary shrink-0"
              >
                {ackBusyId === a.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                Mark as Read
              </button>
            </div>
          ))}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="apple-card p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-[var(--label-2)]">{card.label}</span>
                <Icon className="h-4 w-4 shrink-0 text-[var(--label-2)]" strokeWidth={1.75} />
              </div>
              <p className={`mt-2.5 text-[24px] font-semibold tabular-nums leading-none tracking-[-0.02em] ${card.tone}`}>
                {card.value}
              </p>
              <p className="mt-2 text-[12px] text-[var(--label-2)]">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Quick Launch Row */}
      <div className="apple-card grid grid-cols-1 divide-y divide-[var(--separator)] overflow-hidden sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <a
          href={APP_URLS.staff}
          className="flex min-h-[64px] items-center justify-between px-4 py-3 transition hover:bg-[var(--fill-2)]/50"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--fill-2)] text-[var(--label)]">
              <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-[14px] font-semibold text-[var(--label)]">Staff POS</p>
              <p className="text-[12px] text-[var(--label-2)]">Manual orders & cash</p>
            </div>
          </div>
          <ExternalLink className="h-4 w-4 text-[var(--label-2)]" strokeWidth={1.75} />
        </a>

        <a
          href={APP_URLS.kitchen}
          className="flex min-h-[64px] items-center justify-between px-4 py-3 transition hover:bg-[var(--fill-2)]/50"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--fill-2)] text-[var(--label)]">
              <ChefHat className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-[14px] font-semibold text-[var(--label)]">Kitchen KDS</p>
              <p className="text-[12px] text-[var(--label-2)]">Prep queue & stations</p>
            </div>
          </div>
          <ExternalLink className="h-4 w-4 text-[var(--label-2)]" strokeWidth={1.75} />
        </a>

        <button
          type="button"
          onClick={() => onNavigate('reservations')}
          className="flex min-h-[64px] items-center justify-between px-4 py-3 text-left transition hover:bg-[var(--fill-2)]/50"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <CalendarClock className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-[14px] font-semibold text-[var(--label)]">Reservations</p>
              <p className="text-[12px] text-[var(--label-2)]">Bookings & waitlist</p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-[var(--label-2)]" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('layout')}
          className="flex min-h-[64px] items-center justify-between px-4 py-3 text-left transition hover:bg-[var(--fill-2)]/50"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <LayoutGrid className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-[14px] font-semibold text-[var(--label)]">Floor Plan & QR</p>
              <p className="text-[12px] text-[var(--label-2)]">Tables & waiters</p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-[var(--label-2)]" strokeWidth={1.75} />
        </button>
      </div>

      {/* Active Orders Grouped Table */}
      <section className="apple-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--separator)] px-5 py-4">
          <div>
            <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--label)]">
              Active Orders ({overview.activeOrders.length})
            </h3>
            <p className="mt-0.5 text-[13px] text-[var(--label-2)]">
              Orders currently submitted, preparing, or ready for pickup.
            </p>
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            className="apple-btn-secondary"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            Refresh
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[var(--separator)] text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
              <tr>
                <th className="px-5 py-3">Token</th>
                <th className="px-4 py-3">Table / Source</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-5 py-3 text-right">Placed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--separator)]">
              {overview.activeOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center">
                    <p className="text-[14px] font-medium text-[var(--label)]">No Active Orders</p>
                    <p className="mt-1 text-[13px] text-[var(--label-2)]">
                      Orders placed from QR codes or Staff POS will appear here automatically.
                    </p>
                  </td>
                </tr>
              ) : (
                overview.activeOrders.map((o) => {
                  const needsKdsApproval =
                    o.status === 'submitted' || o.status === 'awaiting_verification';
                  return (
                  <tr key={o.id} className="transition hover:bg-[var(--fill-2)]/35">
                    <td className="px-5 py-3.5 font-mono font-semibold tabular-nums text-[var(--label)]">
                      #{o.token_number}
                    </td>
                    <td className="px-4 py-3.5 text-[var(--label)]">
                      {o.table_number ? `Table ${o.table_number}` : o.order_source.replace(/_/g, ' ')}
                      {o.table_name && (
                        <span className="ml-1.5 text-[12px] text-[var(--label-2)]">({o.table_name})</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge tone={orderStatusTone(o.status)}>
                        <span className="capitalize">{o.status.replace(/_/g, ' ')}</span>
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="capitalize text-[var(--label)]">{o.payment_method.replace(/_/g, ' ')}</span>
                        <StatusBadge tone={orderStatusTone(o.payment_status)}>
                          <span className="capitalize">{o.payment_status}</span>
                        </StatusBadge>
                        {o.payment_status === 'paid' ? (
                          <button
                            type="button"
                            disabled={payBusyId === o.id}
                            onClick={() => void togglePaymentStatus(o.id, 'pending')}
                            className="rounded-lg border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[11px] font-semibold text-amber-400 transition hover:bg-amber-500/20 disabled:opacity-50"
                          >
                            {payBusyId === o.id ? '…' : 'Mark Unpaid'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={payBusyId === o.id}
                            onClick={() => void togglePaymentStatus(o.id, 'paid')}
                            className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-400 transition hover:bg-emerald-500/25 disabled:opacity-50"
                          >
                            {payBusyId === o.id ? '…' : 'Mark Paid'}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-[var(--label)]">
                      {fmtBdt(o.total_poisha)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {needsKdsApproval ? (
                        <button
                          type="button"
                          disabled={dispatchBusyId === o.id}
                          onClick={() => void quickApproveToKds(o.id)}
                          className="apple-btn-primary !h-8 !px-3 !text-[12px]"
                        >
                          <Send className="h-3 w-3" />
                          {dispatchBusyId === o.id ? '…' : 'Send to KDS'}
                        </button>
                      ) : (
                        <span className="font-mono tabular-nums text-[var(--label-2)]">
                          {fmtTime(o.created_at)}
                        </span>
                      )}
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
