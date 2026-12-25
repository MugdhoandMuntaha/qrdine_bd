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
  onRefresh,
  onNavigate,
}: {
  overview: OverviewSummary;
  onRefresh: () => void | Promise<void>;
  onNavigate: (tab: 'layout' | 'reservations' | 'menu' | 'inventory' | 'sales' | 'feedback_billing') => void;
}) {
  const [announcements, setAnnouncements] = useState<AnnouncementRow[]>([]);
  const [ackBusyId, setAckBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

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
