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
  adminThemePreset?: 'apple_glass' | 'emerald_bento';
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
  adminTheme = 'apple_glass',
  onRefresh,
  onNavigate,
  onSetOperationalStatus,
}: {
  overview: OverviewSummary;
  adminTheme?: 'apple_glass' | 'emerald_bento';
  onRefresh: () => void | Promise<void>;
  onNavigate: (tab: 'layout' | 'reservations' | 'menu' | 'inventory' | 'sales' | 'feedback_billing') => void;
  onSetOperationalStatus?: (status: 'open' | 'busy' | 'paused') => void;
}) {
  const [announcements, setAnnouncements] = useState<AnnouncementRow[]>([]);
  const [ackBusyId, setAckBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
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

  const unreadAnnouncements = announcements.filter((a) => !a.acknowledged_at);
  const kpi = overview.kpi;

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
                    <th className="px-5 py-2.5 text-right">Placed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1EF]">
                  {overview.activeOrders.map((o) => (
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
                      <td className="px-5 py-3 capitalize text-[#515D59]">
                        {o.payment_method.replace(/_/g, ' ')} · {o.payment_status}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold tabular-nums text-[#050505]">
                        {fmtBdt(o.total_poisha)}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums text-[#7C8480]">
                        {fmtTime(o.created_at)}
                      </td>
                    </tr>
                  ))}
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
                overview.activeOrders.map((o) => (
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
                      <span className="capitalize text-[var(--label)]">{o.payment_method.replace(/_/g, ' ')}</span>
                      <span className="ml-2">
                        <StatusBadge tone={orderStatusTone(o.payment_status)}>
                          <span className="capitalize">{o.payment_status}</span>
                        </StatusBadge>
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-[var(--label)]">
                      {fmtBdt(o.total_poisha)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[var(--label-2)]">
                      {fmtTime(o.created_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
