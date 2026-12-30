'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  ChefHat,
  CheckCircle2,
  XCircle,
  Banknote,
  RefreshCw,
  Loader2,
  Search,
  ExternalLink,
  Clock,
  PlayCircle,
  Send,
  AlertCircle,
} from 'lucide-react';
import { APP_URLS } from '@qrdine/ui/urls';
import { OrderDetailModal } from './OrderDetailModal';

function fmtBdt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
}

function fmtElapsed(iso: string, nowMs: number): string {
  const mins = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

interface OrderModifier {
  name: string;
  price: number | string;
}

interface OrderItemRow {
  id: string;
  order_id: string;
  item_name_snapshot: string;
  variant_name_snapshot: string | null;
  quantity: number;
  station_code: string;
  item_status: string;
  special_instructions: string | null;
  modifiers?: OrderModifier[];
}

interface OrderRow {
  id: string;
  token_number: string;
  order_source: string;
  status: string;
  payment_status: string;
  payment_method: string;
  customer_name: string | null;
  customer_phone: string | null;
  notes: string | null;
  total_poisha: number | string;
  created_at: string;
  table_number: string | null;
  table_name: string | null;
  items?: OrderItemRow[];
}

type FilterTab = 'pending' | 'kitchen' | 'ready' | 'unpaid_served' | 'all';
type PaymentFilter = 'all' | 'paid' | 'pending';

function statusPill(status: string): { cls: string; dot: string } {
  const s = status.toLowerCase();
  if (['paid', 'ready', 'collected', 'completed'].includes(s)) {
    return { cls: 'hm-pill hm-pill-ok', dot: 'var(--hm-ok-dot, #16a34a)' };
  }
  if (['accepted', 'preparing', 'submitted'].includes(s)) {
    return { cls: 'hm-pill hm-pill-info', dot: 'var(--hm-info-dot, #2f7f9e)' };
  }
  if (['awaiting_verification', 'pending', 'delayed'].includes(s)) {
    return { cls: 'hm-pill hm-pill-warn', dot: 'var(--hm-warn-dot, #e8a317)' };
  }
  if (['cancelled', 'rejected', 'failed'].includes(s)) {
    return { cls: 'hm-pill hm-pill-danger', dot: 'var(--hm-danger-dot, #d43c41)' };
  }
  return { cls: 'hm-pill', dot: 'var(--hm-muted, #616265)' };
}

export function OrdersApprovalTab({ onUpdated }: { onUpdated?: () => void | Promise<void> }) {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('pending');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all');
  const [search, setSearch] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadOrders = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await fetch('/api/restaurant/orders', {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'Could not load orders.');
        return;
      }
      const d = await res.json();
      const sorted = Array.isArray(d.orders)
        ? [...d.orders].sort(
            (a: OrderRow, b: OrderRow) =>
              new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          )
        : [];
      setOrders(sorted);
      setError('');
    } catch {
      setError('Network error loading orders.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const initId = window.setTimeout(() => {
      void loadOrders(false);
    }, 0);

    const es = new EventSource('/api/realtime/staff');
    es.addEventListener('connected', () => setLiveConnected(true));
    es.addEventListener('staff_event', () => {
      void loadOrders(false);
    });
    es.onerror = () => setLiveConnected(false);

    const poll = window.setInterval(() => {
      void loadOrders(false);
      setNowMs(Date.now());
    }, 15000);

    return () => {
      window.clearTimeout(initId);
      window.clearInterval(poll);
      es.close();
    };
  }, [loadOrders]);

  async function approveToKds(order: OrderRow, startPreparing = false) {
    setBusyId(`kds-${order.id}`);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/restaurant/orders/${order.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve_to_kds',
          startPreparing,
          reason:
            order.payment_status === 'paid'
              ? 'Approved paid order and sent to KDS'
              : 'Approved pay-by-cash order and sent to KDS',
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error || 'Failed to send order to KDS.');
        return;
      }
      setNotice(
        order.payment_status === 'paid'
          ? `Order #${order.token_number} approved and sent to KDS.`
          : `Order #${order.token_number} sent to KDS (payment still pending — collect cash anytime).`
      );
      await Promise.all([loadOrders(false), Promise.resolve(onUpdated?.())]);
    } finally {
      setBusyId(null);
    }
  }

  async function verifyCashAndSend(order: OrderRow) {
    setBusyId(`cash-${order.id}`);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/restaurant/payments', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify_cash',
          orderId: order.id,
          receivedAmountPoisha: Number(order.total_poisha),
          notes: 'Verified by Admin/Manager from Order Approval',
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error || 'Could not verify cash payment.');
        return;
      }
      setNotice(`Cash verified for #${order.token_number} — marked Paid & sent to KDS.`);
      await Promise.all([loadOrders(false), Promise.resolve(onUpdated?.())]);
    } finally {
      setBusyId(null);
    }
  }

  async function setPaymentStatus(order: OrderRow, target: 'paid' | 'pending') {
    setBusyId(`pay-${order.id}`);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/restaurant/orders/${order.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set_payment_status',
          paymentStatus: target,
          reason:
            target === 'paid'
              ? 'Marked paid by Admin/Manager'
              : 'Marked unpaid by Admin/Manager',
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error || 'Could not update payment status.');
        return;
      }
      setNotice(
        target === 'paid'
          ? `Order #${order.token_number} marked as Paid.`
          : `Order #${order.token_number} marked as Not Paid (Pending).`
      );
      await Promise.all([loadOrders(false), Promise.resolve(onUpdated?.())]);
    } finally {
      setBusyId(null);
    }
  }

  async function transition(order: OrderRow, nextStatus: 'preparing' | 'ready' | 'collected' | 'completed' | 'rejected') {
    let reason: string | undefined;
    if (nextStatus === 'rejected') {
      const input = window.prompt(`Reason for rejecting #${order.token_number}:`, 'Rejected by manager');
      if (!input) return;
      reason = input;
    }
    setBusyId(`tr-${order.id}`);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/restaurant/orders/${order.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'transition', nextStatus, reason }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error || `Could not update #${order.token_number}.`);
        return;
      }
      setNotice(`Order #${order.token_number} moved to ${nextStatus.replace(/_/g, ' ')}.`);
      await Promise.all([loadOrders(false), Promise.resolve(onUpdated?.())]);
    } finally {
      setBusyId(null);
    }
  }

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status === 'submitted' || o.status === 'awaiting_verification'),
    [orders]
  );
  const kitchenOrders = useMemo(
    () => orders.filter((o) => o.status === 'accepted' || o.status === 'preparing' || o.status === 'delayed'),
    [orders]
  );
  const readyOrders = useMemo(() => orders.filter((o) => o.status === 'ready'), [orders]);
  const unpaidServedOrders = useMemo(
    () =>
      orders.filter(
        (o) => (o.status === 'collected' || o.status === 'completed') && o.payment_status !== 'paid'
      ),
    [orders]
  );

  const filtered = useMemo(() => {
    const base =
      filterTab === 'pending'
        ? pendingOrders
        : filterTab === 'kitchen'
          ? kitchenOrders
          : filterTab === 'ready'
            ? readyOrders
            : filterTab === 'unpaid_served'
              ? unpaidServedOrders
              : orders;

    return base.filter((o) => {
      if (paymentFilter === 'paid' && o.payment_status !== 'paid') return false;
      if (paymentFilter === 'pending' && o.payment_status === 'paid') return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      const dishMatch = (o.items ?? []).some((it) => it.item_name_snapshot.toLowerCase().includes(q));
      return (
        o.token_number.toLowerCase().includes(q) ||
        (o.table_number ?? '').toLowerCase().includes(q) ||
        (o.customer_name ?? '').toLowerCase().includes(q) ||
        o.payment_method.toLowerCase().includes(q) ||
        dishMatch
      );
    });
  }, [filterTab, pendingOrders, kitchenOrders, readyOrders, orders, paymentFilter, search]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-[var(--accent-text)]" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Status & Quick Action Bar */}
      <div className="apple-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--label-2)]">
            <span
              className={`h-2 w-2 rounded-full ${liveConnected ? 'bg-emerald-500' : 'bg-amber-500'}`}
            />
            {liveConnected ? 'Realtime SSE connected' : 'Polling every 15s'}
          </span>
          <span className="text-[12.5px] text-[var(--label-2)]">
            Approve any incoming order — <strong className="text-[var(--label)]">paid or cash pending</strong> — and dispatch straight to KDS.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href={APP_URLS.kitchen} target="_blank" rel="noreferrer" className="apple-btn-secondary">
            <ChefHat className="h-3.5 w-3.5" />
            Open KDS
            <ExternalLink className="h-3 w-3 opacity-70" />
          </a>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadOrders(true)}
            className="apple-btn-primary"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-[13px] font-medium text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-[13px] font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}

      {/* Filter Header */}
      <div className="apple-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
          <div className="relative w-full max-w-[300px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--label-3)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search token #, table, dish…"
              className="apple-field !h-9 w-full pl-9 !text-[13px]"
            />
          </div>

          <div role="group" aria-label="Payment filter" className="apple-segmented">
            {([
              { id: 'all', label: 'All Payments' },
              { id: 'paid', label: 'Paid' },
              { id: 'pending', label: 'Cash / Unpaid' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={paymentFilter === opt.id}
                onClick={() => setPaymentFilter(opt.id)}
                className="apple-segmented-btn !text-[12px]"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Underlined Status Tabs */}
        <div className="mt-4 flex gap-5 overflow-x-auto border-b border-[var(--separator)] px-5">
          {([
            { id: 'pending', label: 'Pending Approval', count: pendingOrders.length },
            { id: 'kitchen', label: 'In Kitchen / KDS', count: kitchenOrders.length },
            { id: 'ready', label: 'Ready', count: readyOrders.length },
            { id: 'unpaid_served', label: 'After-Meal Unpaid', count: unpaidServedOrders.length },
            { id: 'all', label: 'All Recent', count: orders.length },
          ] as const).map((t) => {
            const active = filterTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterTab(t.id)}
                className={`flex shrink-0 items-center gap-1.5 border-b-2 pb-2.5 text-[13px] transition ${
                  active
                    ? 'border-[var(--label)] font-semibold text-[var(--label)]'
                    : 'border-transparent font-medium text-[var(--label-2)] hover:text-[var(--label)]'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                    active ? 'bg-[#c8f03c] text-[#16181d]' : 'bg-[var(--fill-2)] text-[var(--label-2)]'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="p-4 sm:p-5">
          {filtered.length === 0 ? (
            <div className="py-12 text-center">
              <ChefHat className="mx-auto h-8 w-8 text-[var(--label-3)]" strokeWidth={1.6} />
              <p className="mt-2.5 text-[14.5px] font-semibold text-[var(--label)]">
                No orders in this queue
              </p>
              <p className="mt-1 text-[13px] text-[var(--label-2)]">
                Incoming table QR and cash orders waiting for manager approval appear here live.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((ord) => {
                const isPendingApproval = ord.status === 'submitted' || ord.status === 'awaiting_verification';
                const isClosed = ord.status === 'cancelled' || ord.status === 'rejected';
                const isPaid = ord.payment_status === 'paid';
                const isCashPending = !isPaid && ord.payment_method !== 'online';
                const st = statusPill(ord.status);
                const pm = statusPill(ord.payment_status);
                const items = ord.items ?? [];
                const anyBusy =
                  busyId === `kds-${ord.id}` ||
                  busyId === `cash-${ord.id}` ||
                  busyId === `pay-${ord.id}` ||
                  busyId === `tr-${ord.id}`;

                return (
                  <article
                    key={ord.id}
                    onClick={() => setSelectedOrderId(ord.id)}
                    title="Click to view full order details"
                    className={`flex cursor-pointer flex-col justify-between rounded-[16px] border p-4 transition hover:border-[var(--label-3)] ${
                      isPendingApproval
                        ? 'border-[#f2a33a] bg-[var(--bg-cell)] ring-2 ring-[#f2a33a]/20'
                        : 'border-[var(--separator)] bg-[var(--bg-cell)]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[18px] font-semibold tracking-[-0.02em] text-[var(--label)]">
                              #{ord.token_number}
                            </span>
                            <span className="text-[11.5px] text-[var(--label-2)]">
                              {fmtElapsed(ord.created_at, nowMs)}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[12.5px] text-[var(--label-2)]">
                            {ord.table_number
                              ? `Table ${ord.table_number}`
                              : ord.order_source.replace(/_/g, ' ')}
                            {ord.customer_name ? ` · ${ord.customer_name}` : ''}
                          </p>
                        </div>
                        <span className={st.cls}>
                          <span className="hm-pill-dot" style={{ background: st.dot }} />
                          <span className="capitalize">{ord.status.replace(/_/g, ' ')}</span>
                        </span>
                      </div>

                      {/* Payment Status Row */}
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-[var(--fill-2)] px-3 py-2 text-[12px]">
                        <span className="font-medium capitalize text-[var(--label-2)]">
                          {ord.payment_method.replace(/_/g, ' ')}
                        </span>
                        <span className={pm.cls}>
                          <span className="hm-pill-dot" style={{ background: pm.dot }} />
                          <span className="capitalize">
                            {ord.payment_status === 'paid' ? 'Paid' : `Payment ${ord.payment_status}`}
                          </span>
                        </span>
                      </div>

                      {/* Items */}
                      {items.length > 0 && (
                        <ul className="mt-3 divide-y divide-[var(--separator)] rounded-[12px] border border-[var(--separator)]">
                          {items.map((it) => (
                            <li key={it.id} className="flex items-start justify-between gap-2 px-3 py-2 text-[12.5px]">
                              <div className="min-w-0">
                                <p className="font-medium text-[var(--label)]">
                                  <span className="font-mono font-semibold text-[var(--accent-text)]">
                                    {it.quantity}×
                                  </span>{' '}
                                  {it.item_name_snapshot}
                                  {it.variant_name_snapshot ? ` (${it.variant_name_snapshot})` : ''}
                                </p>
                                {it.modifiers && it.modifiers.length > 0 && (
                                  <p className="text-[11px] text-[var(--label-2)]">
                                    + {it.modifiers.map((m) => m.name).join(', ')}
                                  </p>
                                )}
                                {it.special_instructions && (
                                  <p className="text-[11px] italic text-[var(--label-2)]">
                                    Note: {it.special_instructions}
                                  </p>
                                )}
                              </div>
                              <span className="shrink-0 rounded-md bg-[var(--fill-2)] px-1.5 py-0.5 text-[10.5px] font-medium uppercase text-[var(--label-2)]">
                                {it.station_code}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {ord.notes && (
                        <p className="mt-2.5 rounded-[10px] bg-[var(--fill-2)] px-3 py-1.5 text-[12px] text-[var(--label-2)]">
                          Order note: {ord.notes}
                        </p>
                      )}
                    </div>

                    <div
                      className="mt-3.5 space-y-2.5 border-t border-[var(--separator)] pt-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => setSelectedOrderId(ord.id)}
                          className="text-[12px] font-medium text-[var(--accent-text)] hover:underline"
                        >
                          View details →
                        </button>
                        <span className="font-mono text-[15px] font-semibold tabular-nums text-[var(--label)]">
                          {fmtBdt(ord.total_poisha)}
                        </span>
                      </div>

                      {isPendingApproval && (
                        <div className="space-y-2">
                          <button
                            type="button"
                            disabled={anyBusy}
                            onClick={() => void approveToKds(ord)}
                            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-[12px] bg-[#c8f03c] px-3 text-[13px] font-semibold text-[#16181d] transition hover:brightness-95 disabled:opacity-50"
                          >
                            <Send className="h-3.5 w-3.5" />
                            {busyId === `kds-${ord.id}` ? 'Sending…' : 'Approve & Send to KDS'}
                          </button>
                          <div className="flex gap-2">
                            {isCashPending && (
                              <button
                                type="button"
                                disabled={anyBusy}
                                onClick={() => void verifyCashAndSend(ord)}
                                className="apple-btn-secondary !h-9 flex-1 !text-[12px]"
                              >
                                <Banknote className="h-3.5 w-3.5" />
                                {busyId === `cash-${ord.id}` ? '…' : 'Verify Cash & Send'}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={anyBusy}
                              onClick={() => void transition(ord, 'rejected')}
                              className="inline-flex h-9 items-center justify-center gap-1 rounded-[12px] border border-rose-500/30 bg-rose-500/10 px-3 text-[12px] font-semibold text-rose-700 transition hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </div>
                        </div>
                      )}

                      {!isClosed && (
                        <div className="space-y-2">
                          {!isPendingApproval && !['collected', 'completed'].includes(ord.status) && (
                            <div className="flex gap-2">
                              {ord.status === 'accepted' && (
                                <button
                                  type="button"
                                  disabled={anyBusy}
                                  onClick={() => void transition(ord, 'preparing')}
                                  className="apple-btn-primary !h-9 flex-1 !text-[12.5px]"
                                >
                                  <PlayCircle className="h-3.5 w-3.5" />
                                  Start Preparing
                                </button>
                              )}
                              {(ord.status === 'preparing' || ord.status === 'delayed') && (
                                <button
                                  type="button"
                                  disabled={anyBusy}
                                  onClick={() => void transition(ord, 'ready')}
                                  className="apple-btn-primary !h-9 flex-1 !text-[12.5px]"
                                >
                                  <Clock className="h-3.5 w-3.5" />
                                  Mark Ready
                                </button>
                              )}
                              {ord.status === 'ready' && (
                                <button
                                  type="button"
                                  disabled={anyBusy}
                                  onClick={() => void transition(ord, 'collected')}
                                  className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-[#c8f03c] px-3 text-[12.5px] font-semibold text-[#16181d] transition hover:brightness-95"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Serve / Collected
                                </button>
                              )}
                            </div>
                          )}

                          {ord.status === 'collected' && (
                            <button
                              type="button"
                              disabled={anyBusy}
                              onClick={() => void transition(ord, 'completed')}
                              className="apple-btn-secondary !h-9 w-full !text-[12px]"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Complete Order
                            </button>
                          )}

                          {/* Always allow Admin/Manager to toggle Paid / Not Paid (including after meal!) */}
                          <div className="flex gap-2">
                            {isPaid ? (
                              <button
                                type="button"
                                disabled={anyBusy}
                                onClick={() => void setPaymentStatus(ord, 'pending')}
                                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[12px] border border-amber-500/35 bg-amber-500/10 px-3 text-[12px] font-semibold text-amber-700 transition hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
                              >
                                <Banknote className="h-3.5 w-3.5" />
                                {busyId === `pay-${ord.id}` ? 'Updating…' : 'Mark Unpaid'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={anyBusy}
                                onClick={() => void setPaymentStatus(ord, 'paid')}
                                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[12px] border border-emerald-500/35 bg-emerald-500/12 px-3 text-[12px] font-semibold text-emerald-700 transition hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
                              >
                                <Banknote className="h-3.5 w-3.5" />
                                {busyId === `pay-${ord.id}` ? 'Updating…' : 'Mark Paid'}
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <OrderDetailModal
        orderId={selectedOrderId}
        onClose={() => setSelectedOrderId(null)}
        onUpdated={async () => {
          await Promise.all([loadOrders(false), Promise.resolve(onUpdated?.())]);
        }}
      />
    </div>
  );
}
