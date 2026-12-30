'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Loader2,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Banknote,
  Send,
  PlayCircle,
  Clock,
  User,
  Phone,
  MapPin,
  Receipt,
  History,
  RefreshCw,
  UtensilsCrossed,
} from 'lucide-react';
import { Modal } from '@qrdine/ui/Modal';
import { StatusBadge, orderStatusTone } from '@qrdine/ui/Badge';
import { useLiveSync } from '@qrdine/ui/useLiveSync';

function fmtBdt(poisha: number | string | null | undefined) {
  return '৳' + (Number(poisha ?? 0) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
}

function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-BD', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function fmtTime(iso: string | null | undefined) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-BD', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function humanize(val: string | null | undefined) {
  if (!val) return '—';
  return val.replace(/_/g, ' ');
}

interface OrderModifier {
  name: string;
  price: number | string;
  quantity?: number;
}

interface OrderDetailItem {
  id: string;
  item_name_snapshot: string;
  variant_name_snapshot: string | null;
  unit_price_poisha: number | string;
  quantity: number;
  modifiers_total_poisha: number | string;
  line_total_poisha: number | string;
  station_code: string;
  item_status: string;
  special_instructions: string | null;
  modifiers?: OrderModifier[];
}

interface OrderDetailRecord {
  id: string;
  token_number: string;
  business_date: string;
  order_source: string;
  status: string;
  payment_status: string;
  payment_method: string;
  serving_mode: string;
  priority: number;
  customer_name: string | null;
  customer_phone: string | null;
  notes: string | null;
  coupon_code: string | null;
  subtotal_poisha: number | string;
  discount_poisha: number | string;
  tax_poisha: number | string;
  service_charge_poisha: number | string;
  total_poisha: number | string;
  estimated_prep_minutes: number | null;
  estimated_ready_at: string | null;
  cancellation_reason: string | null;
  cancellation_source: string | null;
  table_number: string | null;
  table_name: string | null;
  created_at: string;
  updated_at: string;
}

interface PaymentRecord {
  id: string;
  amount_poisha: number | string;
  currency: string;
  method: string;
  provider: string;
  status: string;
  refunded_amount_poisha: number | string;
  paid_at: string | null;
  created_at: string;
}

interface CashVerificationRecord {
  id: string;
  received_amount_poisha: number | string;
  change_given_poisha: number | string;
  notes: string | null;
  verified_at: string;
  verified_by_email: string | null;
  verified_by_name: string | null;
}

interface StatusHistoryEntry {
  id: string;
  previous_status: string | null;
  new_status: string;
  changed_by_role: string;
  reason: string | null;
  eta_before: string | null;
  eta_after: string | null;
  created_at: string;
  changed_by_email: string | null;
  changed_by_name: string | null;
}

interface OrderDetailPayload {
  order: OrderDetailRecord;
  items: OrderDetailItem[];
  payment: PaymentRecord | null;
  cashVerification: CashVerificationRecord | null;
  history: StatusHistoryEntry[];
}

export function OrderDetailModal({
  orderId,
  onClose,
  onUpdated,
}: {
  orderId: string | null;
  onClose: () => void;
  onUpdated?: () => void | Promise<void>;
}) {
  const [detail, setDetail] = useState<OrderDetailPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadDetail = useCallback(
    async (id: string, signal?: { cancelled: boolean }, silent = false) => {
      if (!silent) {
        setLoading(true);
        setError('');
      }
      try {
        const res = await fetch(`/api/restaurant/orders/${id}`, {
          credentials: 'include',
          cache: 'no-store',
        });
        const data = await res.json().catch(() => ({}));
        if (signal?.cancelled) return;
        if (!res.ok) {
          if (!silent) {
            setError(data.error || 'Could not load order details.');
            setDetail(null);
          }
          return;
        }
        setDetail(data as OrderDetailPayload);
      } catch {
        if (signal?.cancelled) return;
        if (!silent) {
          setError('Network error while loading order details.');
          setDetail(null);
        }
      } finally {
        if (!signal?.cancelled && !silent) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!orderId) {
      setDetail(null);
      setError('');
      setNotice('');
      setBusyAction(null);
      return;
    }
    const signal = { cancelled: false };
    setNotice('');
    void loadDetail(orderId, signal, false);
    return () => {
      signal.cancelled = true;
    };
  }, [orderId, loadDetail]);

  useLiveSync({
    onSync: () => (orderId ? loadDetail(orderId, undefined, true) : undefined),
    intervalMs: 4000,
    sseUrl: '/api/realtime/staff',
    sseEvent: 'staff_event',
    enabled: Boolean(orderId),
  });

  async function runAndRefresh(
    actionKey: string,
    exec: () => Promise<{ ok: boolean; error?: string; message?: string }>
  ) {
    if (!orderId) return;
    setBusyAction(actionKey);
    setError('');
    setNotice('');
    try {
      const outcome = await exec();
      if (!outcome.ok) {
        setError(outcome.error || 'Action failed.');
        return;
      }
      if (outcome.message) setNotice(outcome.message);
      await Promise.all([loadDetail(orderId), Promise.resolve(onUpdated?.())]);
    } catch {
      setError('Network error executing action.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleApproveToKds() {
    if (!detail) return;
    const ord = detail.order;
    await runAndRefresh('kds', async () => {
      const res = await fetch(`/api/restaurant/orders/${ord.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve_to_kds',
          reason:
            ord.payment_status === 'paid'
              ? 'Approved paid order and sent to KDS from Order Details'
              : 'Approved pay-by-cash order and sent to KDS from Order Details',
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: d.error || 'Failed to send order to KDS.' };
      return {
        ok: true,
        message:
          ord.payment_status === 'paid'
            ? `Order #${ord.token_number} approved and sent to KDS.`
            : `Order #${ord.token_number} sent to KDS (payment still pending).`,
      };
    });
  }

  async function handleVerifyCashAndSend() {
    if (!detail) return;
    const ord = detail.order;
    await runAndRefresh('cash', async () => {
      const res = await fetch('/api/restaurant/payments', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify_cash',
          orderId: ord.id,
          receivedAmountPoisha: Number(ord.total_poisha),
          notes: 'Verified from Order Details',
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: d.error || 'Could not verify cash payment.' };
      return {
        ok: true,
        message: `Cash verified for #${ord.token_number} — marked Paid & sent to KDS.`,
      };
    });
  }

  async function handleTransition(
    nextStatus: 'preparing' | 'ready' | 'collected' | 'completed' | 'rejected'
  ) {
    if (!detail) return;
    const ord = detail.order;
    let reason: string | undefined;
    if (nextStatus === 'rejected') {
      const input = window.prompt(`Reason for rejecting #${ord.token_number}:`, 'Rejected by manager');
      if (!input) return;
      reason = input;
    }
    await runAndRefresh(`tr-${nextStatus}`, async () => {
      const res = await fetch(`/api/restaurant/orders/${ord.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'transition', nextStatus, reason }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: d.error || `Could not update #${ord.token_number}.` };
      return {
        ok: true,
        message: `Order #${ord.token_number} moved to ${humanize(nextStatus)}.`,
      };
    });
  }

  async function handlePaymentToggle(target: 'paid' | 'pending') {
    if (!detail) return;
    const ord = detail.order;
    await runAndRefresh('pay', async () => {
      const res = await fetch(`/api/restaurant/orders/${ord.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set_payment_status',
          paymentStatus: target,
          reason:
            target === 'paid'
              ? 'Marked paid from Order Details'
              : 'Marked unpaid from Order Details',
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: d.error || 'Could not update payment status.' };
      return {
        ok: true,
        message:
          target === 'paid'
            ? `Order #${ord.token_number} marked as Paid.`
            : `Order #${ord.token_number} marked as Not Paid (Pending).`,
      };
    });
  }

  const ord = detail?.order ?? null;
  const items = detail?.items ?? [];
  const payment = detail?.payment ?? null;
  const cashVerification = detail?.cashVerification ?? null;
  const history = detail?.history ?? [];

  const isPendingApproval = ord
    ? ord.status === 'submitted' || ord.status === 'awaiting_verification'
    : false;
  const isClosed = ord ? ord.status === 'cancelled' || ord.status === 'rejected' : false;
  const isPaid = ord ? ord.payment_status === 'paid' : false;
  const isCashPending = ord ? !isPaid && ord.payment_method !== 'online' : false;
  const anyBusy = busyAction !== null;

  const tableLabel = ord
    ? ord.table_number
      ? `Table ${ord.table_number}${ord.table_name ? ` (${ord.table_name})` : ''}`
      : humanize(ord.order_source)
    : '';

  const subtitle = ord
    ? `${tableLabel} · ${ord.business_date} · Placed ${fmtDateTime(ord.created_at)}`
    : loading
      ? 'Loading order breakdown and timeline…'
      : undefined;

  return (
    <Modal
      open={Boolean(orderId)}
      onClose={onClose}
      title={ord ? `Order #${ord.token_number}` : 'Order Details'}
      subtitle={subtitle}
      maxWidth="max-w-2xl"
    >
      {loading && !detail ? (
        <div className="flex flex-col items-center justify-center gap-2 py-14 text-[var(--label-2)]">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-text)]" />
          <p className="text-[13px]">Loading order details…</p>
        </div>
      ) : error && !detail ? (
        <div className="space-y-4 py-6">
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-[13px] font-medium text-rose-700 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          {orderId && (
            <button
              type="button"
              onClick={() => void loadDetail(orderId)}
              className="apple-btn-secondary !h-9"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          )}
        </div>
      ) : ord ? (
        <div className="space-y-5">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-[12.5px] font-medium text-rose-700 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-[12.5px] font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* Status & Payment Badges Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[var(--separator)] bg-[var(--fill-2)]/60 px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={orderStatusTone(ord.status)}>
                <span className="capitalize">{humanize(ord.status)}</span>
              </StatusBadge>
              <StatusBadge tone={orderStatusTone(ord.payment_status)}>
                <span className="capitalize">
                  {ord.payment_status === 'paid' ? 'Paid' : `Payment ${humanize(ord.payment_status)}`}
                </span>
              </StatusBadge>
              <span className="rounded-full bg-[var(--bg-cell)] px-2.5 py-0.5 text-[11.5px] font-medium capitalize text-[var(--label-2)] border border-[var(--separator)]">
                {humanize(ord.payment_method)}
              </span>
            </div>
            <button
              type="button"
              disabled={loading || anyBusy}
              onClick={() => orderId && void loadDetail(orderId)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-medium text-[var(--label-2)] transition hover:bg-[var(--bg-cell)] hover:text-[var(--label)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {/* Metadata Summary Grid */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="rounded-[12px] border border-[var(--separator)] bg-[var(--bg-cell)] px-3.5 py-2.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--label-3)]">
                <MapPin className="h-3 w-3" />
                Table / Source
              </p>
              <p className="mt-1 text-[13.5px] font-medium capitalize text-[var(--label)]">
                {tableLabel}
              </p>
            </div>

            <div className="rounded-[12px] border border-[var(--separator)] bg-[var(--bg-cell)] px-3.5 py-2.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--label-3)]">
                <UtensilsCrossed className="h-3 w-3" />
                Serving Mode
              </p>
              <p className="mt-1 text-[13.5px] font-medium capitalize text-[var(--label)]">
                {humanize(ord.serving_mode)}
              </p>
            </div>

            <div className="rounded-[12px] border border-[var(--separator)] bg-[var(--bg-cell)] px-3.5 py-2.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--label-3)]">
                <Clock className="h-3 w-3" />
                Placed &amp; ETA
              </p>
              <p className="mt-1 text-[13.5px] font-medium text-[var(--label)]">
                {fmtTime(ord.created_at)}
                {ord.estimated_ready_at ? (
                  <span className="text-[var(--label-2)]">
                    {' '}· ETA {fmtTime(ord.estimated_ready_at)}
                    {ord.estimated_prep_minutes ? ` (~${ord.estimated_prep_minutes}m)` : ''}
                  </span>
                ) : null}
              </p>
            </div>

            <div className="rounded-[12px] border border-[var(--separator)] bg-[var(--bg-cell)] px-3.5 py-2.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--label-3)]">
                <User className="h-3 w-3" />
                Guest
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-[13.5px] font-medium text-[var(--label)]">
                <span>{ord.customer_name || 'Walk-in / Table Guest'}</span>
                {ord.customer_phone && (
                  <span className="inline-flex items-center gap-1 text-[12px] font-normal text-[var(--label-2)]">
                    <Phone className="h-3 w-3" />
                    {ord.customer_phone}
                  </span>
                )}
              </p>
            </div>
          </div>

          {ord.notes && (
            <div className="rounded-[12px] border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-[12.5px] text-[var(--label)]">
              <span className="font-semibold">Order note: </span>
              {ord.notes}
            </div>
          )}

          {ord.cancellation_reason && (
            <div className="rounded-[12px] border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-[12.5px] text-rose-700 dark:text-rose-300">
              <span className="font-semibold">
                {ord.status === 'rejected' ? 'Rejection reason' : 'Cancellation reason'}
                {ord.cancellation_source ? ` (${ord.cancellation_source})` : ''}:{' '}
              </span>
              {ord.cancellation_reason}
            </div>
          )}

          {/* Ordered Items */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-semibold uppercase tracking-[0.04em] text-[var(--label-2)]">
                Ordered Items ({items.length})
              </h3>
            </div>
            {items.length === 0 ? (
              <p className="rounded-[12px] border border-[var(--separator)] px-4 py-5 text-center text-[13px] text-[var(--label-2)]">
                No line items recorded for this order.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--separator)] overflow-hidden rounded-[14px] border border-[var(--separator)] bg-[var(--bg-cell)]">
                {items.map((it) => (
                  <li key={it.id} className="flex items-start justify-between gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[13.5px] font-semibold text-[var(--label)]">
                          <span className="font-mono text-[var(--accent-text)]">{it.quantity}×</span>{' '}
                          {it.item_name_snapshot}
                          {it.variant_name_snapshot ? (
                            <span className="font-normal text-[var(--label-2)]">
                              {' '}({it.variant_name_snapshot})
                            </span>
                          ) : null}
                        </p>
                        <span className="rounded-md bg-[var(--fill-2)] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--label-2)]">
                          {it.station_code}
                        </span>
                        <span className="rounded-md bg-[var(--fill-2)] px-1.5 py-0.5 text-[10px] font-medium capitalize text-[var(--label-2)]">
                          {humanize(it.item_status)}
                        </span>
                      </div>

                      {it.modifiers && it.modifiers.length > 0 && (
                        <ul className="space-y-0.5 pl-4 text-[12px] text-[var(--label-2)]">
                          {it.modifiers.map((m, idx) => (
                            <li key={`${it.id}-mod-${idx}`}>
                              + {m.name}
                              {Number(m.price) > 0 ? ` (${fmtBdt(m.price)})` : ''}
                            </li>
                          ))}
                        </ul>
                      )}

                      {it.special_instructions && (
                        <p className="pl-4 text-[12px] italic text-[var(--label-2)]">
                          Note: {it.special_instructions}
                        </p>
                      )}

                      <p className="text-[11.5px] tabular-nums text-[var(--label-3)]">
                        {fmtBdt(it.unit_price_poisha)} × {it.quantity}
                        {Number(it.modifiers_total_poisha) > 0
                          ? ` + ${fmtBdt(it.modifiers_total_poisha)} add-ons`
                          : ''}
                      </p>
                    </div>

                    <div className="shrink-0 text-right font-mono text-[13.5px] font-semibold tabular-nums text-[var(--label)]">
                      {fmtBdt(it.line_total_poisha)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Bill Breakdown & Payment Records */}
          <section className="rounded-[14px] border border-[var(--separator)] bg-[var(--fill-2)]/40 p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-[0.04em] text-[var(--label-2)]">
              <Receipt className="h-3.5 w-3.5" />
              Bill Breakdown
            </h3>
            <div className="space-y-1.5 text-[13px]">
              <div className="flex items-center justify-between text-[var(--label-2)]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums text-[var(--label)]">
                  {fmtBdt(ord.subtotal_poisha)}
                </span>
              </div>

              {Number(ord.discount_poisha) > 0 && (
                <div className="flex items-center justify-between text-[var(--label-2)]">
                  <span className="flex items-center gap-1.5">
                    Discount
                    {ord.coupon_code && (
                      <span className="rounded bg-[var(--bg-cell)] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--label)] border border-[var(--separator)]">
                        {ord.coupon_code}
                      </span>
                    )}
                  </span>
                  <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    -{fmtBdt(ord.discount_poisha)}
                  </span>
                </div>
              )}

              {Number(ord.service_charge_poisha) > 0 && (
                <div className="flex items-center justify-between text-[var(--label-2)]">
                  <span>Service Charge</span>
                  <span className="font-mono tabular-nums text-[var(--label)]">
                    {fmtBdt(ord.service_charge_poisha)}
                  </span>
                </div>
              )}

              {Number(ord.tax_poisha) > 0 && (
                <div className="flex items-center justify-between text-[var(--label-2)]">
                  <span>Tax / VAT</span>
                  <span className="font-mono tabular-nums text-[var(--label)]">
                    {fmtBdt(ord.tax_poisha)}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-[var(--separator)] pt-2.5 text-[15px] font-semibold text-[var(--label)]">
                <span>Total</span>
                <span className="font-mono tabular-nums">{fmtBdt(ord.total_poisha)}</span>
              </div>
            </div>

            {(payment?.paid_at || cashVerification) && (
              <div className="mt-3 space-y-1 border-t border-[var(--separator)] pt-3 text-[12px] text-[var(--label-2)]">
                {payment?.paid_at && (
                  <p>
                    <span className="font-medium text-[var(--label)]">Paid:</span>{' '}
                    {fmtDateTime(payment.paid_at)} · <span className="capitalize">{humanize(payment.method)}</span>
                    {payment.provider ? ` (${payment.provider})` : ''}
                  </p>
                )}
                {cashVerification && (
                  <>
                    <p>
                      <span className="font-medium text-[var(--label)]">Cash verified by:</span>{' '}
                      {cashVerification.verified_by_name || cashVerification.verified_by_email || 'Staff'}{' '}
                      at {fmtDateTime(cashVerification.verified_at)}
                    </p>
                    <p className="tabular-nums">
                      Received {fmtBdt(cashVerification.received_amount_poisha)} · Change{' '}
                      {fmtBdt(cashVerification.change_given_poisha)}
                    </p>
                    {cashVerification.notes && (
                      <p className="italic">Note: {cashVerification.notes}</p>
                    )}
                  </>
                )}
              </div>
            )}
          </section>

          {/* Direct Actions Bar */}
          {!isClosed && (
            <section className="space-y-2 rounded-[14px] border border-[var(--separator)] bg-[var(--bg-cell)] p-3.5">
              <div className="flex flex-wrap gap-2">
                {isPendingApproval && (
                  <>
                    <button
                      type="button"
                      disabled={anyBusy}
                      onClick={() => void handleApproveToKds()}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-[#c8f03c] px-3.5 text-[12.5px] font-semibold text-[#16181d] transition hover:brightness-95 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {busyAction === 'kds' ? 'Sending…' : 'Approve & Send to KDS'}
                    </button>
                    {isCashPending && (
                      <button
                        type="button"
                        disabled={anyBusy}
                        onClick={() => void handleVerifyCashAndSend()}
                        className="apple-btn-secondary !h-9 !text-[12.5px]"
                      >
                        <Banknote className="h-3.5 w-3.5" />
                        {busyAction === 'cash' ? 'Verifying…' : 'Verify Cash & Send'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={anyBusy}
                      onClick={() => void handleTransition('rejected')}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-rose-500/30 bg-rose-500/10 px-3 text-[12.5px] font-semibold text-rose-700 transition hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </>
                )}

                {!isPendingApproval && ord.status === 'accepted' && (
                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={() => void handleTransition('preparing')}
                    className="apple-btn-primary !h-9 !text-[12.5px]"
                  >
                    <PlayCircle className="h-3.5 w-3.5" />
                    {busyAction === 'tr-preparing' ? 'Updating…' : 'Start Preparing'}
                  </button>
                )}

                {!isPendingApproval && (ord.status === 'preparing' || ord.status === 'delayed') && (
                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={() => void handleTransition('ready')}
                    className="apple-btn-primary !h-9 !text-[12.5px]"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {busyAction === 'tr-ready' ? 'Updating…' : 'Mark Ready'}
                  </button>
                )}

                {!isPendingApproval && ord.status === 'ready' && (
                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={() => void handleTransition('collected')}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-[#c8f03c] px-3.5 text-[12.5px] font-semibold text-[#16181d] transition hover:brightness-95 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {busyAction === 'tr-collected' ? 'Updating…' : 'Serve / Collected'}
                  </button>
                )}

                {!isPendingApproval && ord.status === 'collected' && (
                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={() => void handleTransition('completed')}
                    className="apple-btn-secondary !h-9 !text-[12.5px]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {busyAction === 'tr-completed' ? 'Updating…' : 'Complete Order'}
                  </button>
                )}

                {isPaid ? (
                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={() => void handlePaymentToggle('pending')}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-amber-500/35 bg-amber-500/10 px-3 text-[12.5px] font-semibold text-amber-700 transition hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
                  >
                    <Banknote className="h-3.5 w-3.5" />
                    {busyAction === 'pay' ? 'Updating…' : 'Mark Unpaid'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={() => void handlePaymentToggle('paid')}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-emerald-500/35 bg-emerald-500/12 px-3 text-[12.5px] font-semibold text-emerald-700 transition hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
                  >
                    <Banknote className="h-3.5 w-3.5" />
                    {busyAction === 'pay' ? 'Updating…' : 'Mark Paid'}
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Status Timeline */}
          <section className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-[0.04em] text-[var(--label-2)]">
              <History className="h-3.5 w-3.5" />
              Status Timeline
            </h3>
            {history.length === 0 ? (
              <p className="rounded-[12px] border border-[var(--separator)] px-4 py-4 text-center text-[12.5px] text-[var(--label-2)]">
                No status transitions recorded yet.
              </p>
            ) : (
              <ol className="space-y-2.5 rounded-[14px] border border-[var(--separator)] bg-[var(--bg-cell)] p-4">
                {history.map((h) => {
                  const actor = h.changed_by_name || h.changed_by_email || h.changed_by_role;
                  return (
                    <li key={h.id} className="relative flex gap-3 pb-2.5 last:pb-0 border-b border-[var(--separator)] last:border-b-0">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent-text)]" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-[13px] font-semibold capitalize text-[var(--label)]">
                            {h.previous_status && h.previous_status !== h.new_status
                              ? `${humanize(h.previous_status)} → ${humanize(h.new_status)}`
                              : humanize(h.new_status)}
                          </p>
                          <span className="text-[11.5px] tabular-nums text-[var(--label-3)]">
                            {fmtDateTime(h.created_at)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--label-2)]">
                          By <span className="capitalize font-medium">{actor}</span>
                          {h.changed_by_role && actor !== h.changed_by_role
                            ? ` (${humanize(h.changed_by_role)})`
                            : ''}
                        </p>
                        {h.reason && (
                          <p className="mt-0.5 text-[12px] text-[var(--label-2)]">{h.reason}</p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      ) : null}
    </Modal>
  );
}
