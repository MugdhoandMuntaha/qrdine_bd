'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, LogIn, Receipt } from 'lucide-react';
import { CustomerTopBar } from '@/components/CustomerTopBar';
import { OrdersSkeleton } from '@/components/Skeletons';
import { GracefulErrorCard } from '@/components/ErrorBoundary';
import {
  ReusableDataTable,
  type BulkActionItem,
  type DataTableColumn,
  type DataTableFilterFacet,
} from '@/components/ReusableDataTable';
import { useCustomerTheme } from '@/lib/theme';
import { readLastRestaurantMenuHref } from '@/lib/lastRestaurant';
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

function fmt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
}

export default function CustomerOrdersPage() {
  const theme = useCustomerTheme();
  const isLightTheme = theme === 'crispy_flame_cream' || theme === 'fresh_market_green';
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [recentTokens, setRecentTokens] = useState<string[]>([]);
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [menuHref, setMenuHref] = useState('/');

  const loadOrders = useCallback(async () => {
    setLoadError(null);
    try {
      const meRes = await fetch('/api/auth/me', { cache: 'no-store' });
      const me = await meRes.json();
      if (!me.authenticated) {
        setAuthenticated(false);
        return;
      }
      setAuthenticated(true);
      const ordRes = await fetch('/api/public/customer/orders', { cache: 'no-store' });
      if (!ordRes.ok) {
        throw new Error('Could not fetch your orders right now.');
      }
      const d = await ordRes.json();
      setOrders(d.orders || []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setMenuHref(readLastRestaurantMenuHref('/'));
    try {
      const collected: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('qrdine_recent_orders_')) {
          const arr = JSON.parse(localStorage.getItem(key) || '[]');
          if (Array.isArray(arr)) {
            arr.forEach((tok) => {
              if (typeof tok === 'string' && !collected.includes(tok)) {
                collected.push(tok);
              }
            });
          }
        }
      }
      setRecentTokens(collected.slice(0, 12));
    } catch {
      // ignore storage errors
    }
    void loadOrders();
  }, [loadOrders]);

  useLiveSync({
    onSync: async () => {
      if (!authenticated) return;
      try {
        const ordRes = await fetch('/api/public/customer/orders', { cache: 'no-store' });
        if (ordRes.ok) {
          const d = await ordRes.json();
          setOrders(d.orders || []);
        }
      } catch {
        // ignore transient sync errors
      }
    },
    intervalMs: 5000,
    enabled: !loading && authenticated === true,
  });

  if (loading) {
    return (
      <div className="ct-shell min-h-screen pb-16">
        <CustomerTopBar backHref={menuHref} backLabel="Back to Menu" title="Orders" />
        <OrdersSkeleton />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="ct-shell min-h-screen px-4 pb-16 pt-8">
        <CustomerTopBar backHref={menuHref} backLabel="Back to Menu" title="Orders" />
        <GracefulErrorCard
          title="Could not load orders"
          message={loadError}
          onRetry={() => {
            setLoading(true);
            void loadOrders();
          }}
        />
      </div>
    );
  }

  const orderColumns: DataTableColumn<CustomerOrder>[] = [
    {
      key: 'token',
      header: 'Order',
      sortable: true,
      sortValue: (o) => o.token_number,
      render: (o) => (
        <Link href={`/r/${encodeURIComponent(o.restaurant_slug)}`} className="block">
          <span className="font-mono text-[13.5px] font-bold text-[var(--ct-accent)]">
            #{o.token_number}
          </span>
          <p className="text-[13px] font-semibold">{o.restaurant_name}</p>
        </Link>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (o) => o.status,
      render: (o) => (
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${
            isLightTheme ? 'bg-black/[0.07] text-[#1C1C1C]' : 'bg-white/15 text-white'
          }`}
        >
          {o.status.replace(/_/g, ' ')}
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      sortable: true,
      sortValue: (o) => Number(o.total_poisha),
      render: (o) => (
        <div className="font-mono font-bold tabular-nums">
          {fmt(o.total_poisha)}
          <p className="font-sans text-[11px] font-normal capitalize opacity-70">
            {o.payment_status}
          </p>
        </div>
      ),
    },
    {
      key: 'date',
      header: 'Date',
      sortable: true,
      sortValue: (o) => new Date(o.created_at).getTime(),
      render: (o) => (
        <span className="text-[12px] opacity-75">
          {new Date(o.created_at).toLocaleString('en-BD', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      ),
    },
  ];

  const orderFacets: DataTableFilterFacet<CustomerOrder>[] = [
    {
      key: 'status',
      label: 'Status',
      options: [
        { value: 'pending', label: 'Pending' },
        { value: 'preparing', label: 'Preparing' },
        { value: 'ready', label: 'Ready' },
        { value: 'served', label: 'Served' },
        { value: 'completed', label: 'Completed' },
        { value: 'cancelled', label: 'Cancelled' },
      ],
      matches: (row, val) => row.status.toLowerCase().includes(val),
    },
    {
      key: 'payment',
      label: 'Payment',
      options: [
        { value: 'paid', label: 'Paid' },
        { value: 'pending', label: 'Pending' },
        { value: 'unpaid', label: 'Unpaid' },
      ],
      matches: (row, val) => row.payment_status.toLowerCase() === val,
    },
  ];

  const orderBulkActions: BulkActionItem<CustomerOrder>[] = [
    {
      id: 'export-csv',
      label: 'Export CSV',
      onAction: (selected) => {
        const csv = [
          'token,restaurant,status,payment,total_bdt,created_at',
          ...selected.map(
            (o) =>
              `${o.token_number},"${o.restaurant_name}",${o.status},${o.payment_status},${(
                Number(o.total_poisha) / 100
              ).toFixed(2)},${o.created_at}`
          ),
        ].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'qrdine-orders.csv';
        a.click();
        URL.revokeObjectURL(url);
        setMsg({ type: 'ok', text: `Exported ${selected.length} order(s) to CSV.` });
      },
    },
    {
      id: 'copy-tokens',
      label: 'Copy Tokens',
      onAction: async (selected) => {
        try {
          await navigator.clipboard.writeText(selected.map((o) => `#${o.token_number}`).join(', '));
          setMsg({ type: 'ok', text: `Copied ${selected.length} order token(s).` });
        } catch {
          setMsg({ type: 'err', text: 'Could not copy order tokens.' });
        }
      },
    },
  ];

  const cardCls = isLightTheme
    ? 'border border-black/10 bg-white text-[#1C1C1C]'
    : 'border border-white/14 bg-[#530901] text-white';

  const primaryBtnCls =
    theme === 'crispy_flame_cream'
      ? 'bg-[#E3430C] text-white hover:bg-[#c93808]'
      : theme === 'fresh_market_green'
        ? 'bg-[#03A601] text-white hover:bg-[#028a01]'
        : 'bg-[#FF943B] text-black hover:bg-[#FFA65C]';

  return (
    <div className="ct-shell min-h-screen pb-16">
      <CustomerTopBar backHref={menuHref} backLabel="Back to Menu" title="Orders" />

      <main className="mx-auto max-w-[780px] space-y-5 px-4 pt-5">
        <div>
          <h1 className="text-[26px] font-bold tracking-[-0.02em]">Orders</h1>
          <p className="mt-1 text-[13.5px] opacity-75">
            Track live orders and browse your order history.
          </p>
        </div>

        {msg && (
          <div
            role="status"
            className={`rounded-2xl border px-4 py-2.5 text-[13px] font-semibold ${
              msg.type === 'ok'
                ? isLightTheme
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                : isLightTheme
                  ? 'border-red-300 bg-red-50 text-red-900'
                  : 'border-red-400/40 bg-red-500/20 text-red-200'
            }`}
          >
            {msg.text}
          </div>
        )}

        {/* Recent Device Orders (works for guest diners) */}
        {recentTokens.length > 0 && (
          <section className={`rounded-[22px] p-4 ${cardCls}`}>
            <h2 className="mb-2.5 text-[13px] font-bold uppercase tracking-[0.05em] opacity-70">
              Active &amp; Recent on This Device
            </h2>
            <div className="divide-y divide-current/10">
              {recentTokens.map((tok, i) => (
                <Link
                  key={tok}
                  href={`/track/${encodeURIComponent(tok)}`}
                  className="flex min-h-[48px] items-center justify-between py-2.5 text-[14px] font-semibold transition hover:opacity-80"
                >
                  <span>Order #{i + 1} · Track Live</span>
                  <ChevronRight className="h-4 w-4 opacity-60" />
                </Link>
              ))}
            </div>
          </section>
        )}

        {!authenticated ? (
          <section className={`rounded-[24px] px-6 py-10 text-center ${cardCls}`}>
            <Receipt className="mx-auto h-8 w-8 opacity-75" strokeWidth={1.8} />
            <h2 className="mt-3 text-[18px] font-bold">
              {recentTokens.length > 0 ? 'Sign in for full order history' : 'No orders yet'}
            </h2>
            <p className="mx-auto mt-1 max-w-xs text-[13.5px] opacity-75">
              Sign in to sync and view all past orders across devices.
            </p>
            <Link
              href="/login?next=/customer/orders"
              className={`mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 text-[13.5px] font-semibold transition ${primaryBtnCls}`}
            >
              <LogIn className="h-4 w-4" />
              Sign In
            </Link>
          </section>
        ) : orders.length === 0 ? (
          <section className={`rounded-[24px] px-6 py-12 text-center ${cardCls}`}>
            <Receipt className="mx-auto h-8 w-8 opacity-75" strokeWidth={1.8} />
            <h2 className="mt-3 text-[18px] font-bold">No orders yet</h2>
            <p className="mx-auto mt-1 max-w-xs text-[13.5px] opacity-75">
              Your placed orders will appear here automatically.
            </p>
            <Link
              href={menuHref}
              className={`mt-5 inline-flex min-h-[44px] items-center rounded-full px-6 text-[13.5px] font-semibold transition ${primaryBtnCls}`}
            >
              Browse Menu
            </Link>
          </section>
        ) : (
          <ReusableDataTable
            rows={orders}
            getRowId={(o) => o.id}
            columns={orderColumns}
            searchPlaceholder="Search order token or restaurant…"
            searchText={(o) => `${o.token_number} ${o.restaurant_name} ${o.status}`}
            facets={orderFacets}
            bulkActions={orderBulkActions}
            lightSurface={isLightTheme}
          />
        )}
      </main>
    </div>
  );
}
