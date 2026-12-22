'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  ShoppingBag, QrCode, CreditCard, Store, ChefHat, RefreshCw, LogOut,
  Loader2, ExternalLink, CheckCircle2, Clock, PauseCircle, PlayCircle,
} from 'lucide-react';
import { StatusBadge, orderStatusTone } from '@qrdine/ui/Badge';
import { PosOrderPanel } from '@qrdine/ui/restaurant/PosMenuTab';
import { TablesQrPanel, PaymentsClosingPanel } from '@qrdine/ui/restaurant/TablesPaymentsTab';
import { APP_URLS } from '@qrdine/ui/urls';

function fmt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
}

type StaffTab = 'orders' | 'pos' | 'tables' | 'payments';

interface OverviewData {
  restaurant: {
    id: string;
    slug: string;
    name: string;
    onboarding_status: string;
    operational_status: string;
  };
  businessDate: string;
  roleCode: string;
  kpi: {
    todayOrders: number;
    activeOrders: number;
    todayGrossPoisha: number;
    todayPaidPoisha: number;
    pendingCashCount: number;
    openServiceRequests: number;
  };
  activeOrders: Array<{
    id: string;
    token_number: string;
    order_source: string;
    status: string;
    payment_status: string;
    payment_method: string;
    total_poisha: number | string;
    table_number: string | null;
    created_at: string;
  }>;
}

const TABS: Array<{ id: StaffTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'orders', label: 'Live Orders', icon: Store },
  { id: 'pos', label: 'Staff POS', icon: ShoppingBag },
  { id: 'tables', label: 'Tables & QR', icon: QrCode },
  { id: 'payments', label: 'Cash & Closing', icon: CreditCard },
];

export default function StaffPortalPage() {
  const router = useRouter();
  const [tab, setTab] = useState<StaffTab>('pos');
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/restaurant/overview');
      if (res.status === 401) {
        router.replace('/login');
        return;
      }
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Could not load staff workspace');
        return;
      }
      setData(d);
      setError('');
    } catch {
      setError('Network error loading staff portal');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadOverview();
    }, 0);
    const interval = setInterval(() => {
      void loadOverview();
    }, 10000);
    return () => {
      clearTimeout(id);
      clearInterval(interval);
    };
  }, [loadOverview]);

  async function updateOrderStatus(orderId: string, status: string) {
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/restaurant/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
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

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5]">
        <Loader2 className="h-8 w-8 animate-spin text-[#C2410C]" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] px-4">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-zinc-900">Staff Portal Unavailable</h1>
          <p className="mt-2 text-sm text-zinc-600">{error || 'Please sign in with a staff account.'}</p>
          <button
            onClick={() => router.push('/login')}
            className="mt-4 inline-flex h-10 items-center justify-center rounded-xl bg-[#C2410C] px-5 text-sm font-semibold text-white hover:bg-[#9A3412]"
          >
            Go to Staff Login
          </button>
        </div>
      </div>
    );
  }

  const rest = data.restaurant;

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-zinc-900">
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C2410C] text-white">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-zinc-900">{rest.name}</h1>
                <StatusBadge tone="accent">Staff POS</StatusBadge>
                <StatusBadge tone={orderStatusTone(rest.operational_status)}>
                  {rest.operational_status}
                </StatusBadge>
              </div>
              <p className="text-xs text-zinc-500">
                Role: <span className="font-semibold capitalize">{data.roleCode}</span> · Business Date: {data.businessDate}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={APP_URLS.kitchen}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-zinc-900 px-3 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              <ChefHat className="h-3.5 w-3.5" />
              Kitchen KDS
            </a>
            <a
              href={APP_URLS.admin}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              <Store className="h-3.5 w-3.5" />
              Admin
            </a>
            <a
              href={`${APP_URLS.customer}/r/${rest.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              Menu
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              onClick={() => void loadOverview()}
              aria-label="Refresh"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              onClick={logout}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-zinc-200 px-3 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        <div className="border-t border-zinc-100 bg-zinc-50/70">
          <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 sm:px-6">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#C2410C] text-white'
                      : 'text-zinc-600 hover:bg-white hover:text-zinc-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        {/* Compact Front-of-House KPIs */}
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <div className="text-xs font-medium text-zinc-500">Active Orders</div>
            <div className="mt-1 text-2xl font-bold text-zinc-900">{data.kpi.activeOrders}</div>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <div className="text-xs font-medium text-zinc-500">Pending Cash</div>
            <div className="mt-1 text-2xl font-bold text-amber-700">{data.kpi.pendingCashCount}</div>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <div className="text-xs font-medium text-zinc-500">Open Service Requests</div>
            <div className="mt-1 text-2xl font-bold text-[#C2410C]">{data.kpi.openServiceRequests}</div>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <div className="text-xs font-medium text-zinc-500">Today&apos;s Paid</div>
            <div className="mt-1 text-2xl font-bold text-emerald-700">{fmt(data.kpi.todayPaidPoisha)}</div>
          </div>
        </div>

        {tab === 'orders' && (
          <div className="rounded-2xl border border-zinc-200 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-zinc-900">Active Front-of-House Orders</h2>
              <span className="text-xs text-zinc-500">{data.activeOrders.length} active</span>
            </div>
            {data.activeOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-200 p-10 text-center text-sm text-zinc-500">
                No active orders right now. Use Staff POS to create an order.
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {data.activeOrders.map((ord) => (
                  <div key={ord.id} className="rounded-xl border border-zinc-200 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-lg font-bold text-zinc-900">#{ord.token_number}</div>
                        <div className="text-xs text-zinc-500">
                          {ord.table_number ? `Table ${ord.table_number}` : ord.order_source} · {ord.payment_method}
                        </div>
                      </div>
                      <StatusBadge tone={orderStatusTone(ord.status)}>{ord.status}</StatusBadge>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-3 text-sm">
                      <span className="font-semibold text-zinc-900">{fmt(ord.total_poisha)}</span>
                      <StatusBadge tone={orderStatusTone(ord.payment_status)}>{ord.payment_status}</StatusBadge>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {ord.status === 'submitted' && (
                        <button
                          disabled={busyId === ord.id}
                          onClick={() => void updateOrderStatus(ord.id, 'accepted')}
                          className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-zinc-900 px-2.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
                        >
                          <PlayCircle className="h-3.5 w-3.5" />
                          Accept
                        </button>
                      )}
                      {(ord.status === 'accepted' || ord.status === 'preparing') && (
                        <button
                          disabled={busyId === ord.id}
                          onClick={() => void updateOrderStatus(ord.id, 'ready')}
                          className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-sky-700 px-2.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
                        >
                          <Clock className="h-3.5 w-3.5" />
                          Mark Ready
                        </button>
                      )}
                      {ord.status === 'ready' && (
                        <button
                          disabled={busyId === ord.id}
                          onClick={() => void updateOrderStatus(ord.id, 'collected')}
                          className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-700 px-2.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Mark Collected
                        </button>
                      )}
                      {ord.status === 'awaiting_verification' && (
                        <button
                          disabled={busyId === ord.id}
                          onClick={() => setTab('payments')}
                          className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-amber-600 px-2.5 text-xs font-semibold text-white hover:bg-amber-700"
                        >
                          <PauseCircle className="h-3.5 w-3.5" />
                          Verify Cash
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'pos' && <PosOrderPanel onCreated={loadOverview} />}
        {tab === 'tables' && <TablesQrPanel />}
        {tab === 'payments' && <PaymentsClosingPanel />}
      </main>
    </div>
  );
}
