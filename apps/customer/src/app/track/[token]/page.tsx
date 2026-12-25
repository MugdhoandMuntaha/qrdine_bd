'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  ChefHat,
  Package,
  AlertCircle,
  Loader2,
  RefreshCw,
  Bell,
  MessageSquare,
  X,
  Star,
  Send,
  ArrowLeft,
} from 'lucide-react';
import { StatusBadge, orderStatusTone } from '@qrdine/ui/Badge';
import { ThemeSwitcher } from '@qrdine/ui/ThemeSwitcher';

interface OrderRecord {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_slug: string;
  token_number: string;
  order_source: string;
  status: string;
  payment_status: string;
  payment_method: string;
  subtotal_poisha: number | string;
  discount_poisha: number | string;
  tax_poisha: number | string;
  service_charge_poisha: number | string;
  total_poisha: number | string;
  estimated_prep_minutes: number;
  estimated_ready_at: string | null;
  created_at: string;
  cancellation_reason: string | null;
  table_number: string | null;
  table_name: string | null;
}

interface OrderItemRecord {
  id: string;
  item_name_snapshot: string;
  variant_name_snapshot: string | null;
  unit_price_poisha: number | string;
  quantity: number;
  modifiers_total_poisha: number | string;
  line_total_poisha: number | string;
  item_status: string;
  special_instructions: string | null;
}

interface PingRecord {
  id: string;
  status: string;
  reason: string;
  created_at: string;
}

interface NotificationRecord {
  id: string;
  event_type: string;
  title: string;
  body: string;
  created_at: string;
}

function fmt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

const STEPS = [
  { key: 'submitted', label: 'Placed', icon: CheckCircle2 },
  { key: 'accepted', label: 'Accepted', icon: CheckCircle2 },
  { key: 'preparing', label: 'Preparing', icon: ChefHat },
  { key: 'ready', label: 'Ready', icon: Package },
  { key: 'collected', label: 'Done', icon: CheckCircle2 },
];

const STATUS_INDEX: Record<string, number> = {
  submitted: 0,
  awaiting_verification: 0,
  accepted: 1,
  preparing: 2,
  delayed: 2,
  ready: 3,
  collected: 4,
  completed: 4,
};

function FeedbackSheet({
  restaurantId,
  orderAccessToken,
  onClose,
}: {
  restaurantId: string;
  orderAccessToken: string;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<'feedback' | 'complaint'>('feedback');
  const [foodRating, setFoodRating] = useState(5);
  const [category, setCategory] = useState('other');
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [err, setErr] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    if (comment.trim().length < 3) {
      setErr('Please write a short comment.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/public/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          restaurantId,
          orderAccessToken,
          foodRating: mode === 'feedback' ? foodRating : undefined,
          category,
          comment: comment.trim(),
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setErr(d.error || 'Could not submit right now.');
        return;
      }
      setSubmitted(true);
    } catch {
      setErr('Connection error. Please retry.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full overflow-hidden rounded-t-[26px] border border-[var(--separator)] bg-[var(--bg-cell)] p-5 shadow-2xl sm:max-w-md sm:rounded-[26px]">
        <div className="mx-auto mb-3 h-[5px] w-9 rounded-full bg-[var(--label-4)] sm:hidden" />
        <div className="flex items-center justify-between border-b border-[var(--separator)] pb-3">
          <h2 className="text-[17px] font-semibold text-[var(--label)]">Feedback & Support</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--fill-2)] text-[var(--label-2)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {submitted ? (
          <div className="py-6 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[var(--green)]" />
            <p className="mt-3 text-[16px] font-semibold text-[var(--label)]">Thank You</p>
            <p className="mt-1 text-[13px] text-[var(--label-2)]">Your message has been shared with the restaurant.</p>
            <button type="button" onClick={onClose} className="apple-btn-primary mt-5 !min-h-[42px] w-full">
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-4">
            <div role="group" aria-label="Feedback Type" className="apple-segmented grid w-full grid-cols-2">
              <button type="button" aria-pressed={mode === 'feedback'} onClick={() => setMode('feedback')} className="apple-segmented-btn">
                Rate Order
              </button>
              <button type="button" aria-pressed={mode === 'complaint'} onClick={() => setMode('complaint')} className="apple-segmented-btn">
                Report Issue
              </button>
            </div>

            {mode === 'feedback' ? (
              <div className="flex items-center justify-center gap-2 py-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-label={`${star} stars`}
                    onClick={() => setFoodRating(star)}
                    className="p-1"
                  >
                    <Star
                      className={`h-8 w-8 ${
                        star <= foodRating ? 'fill-amber-400 text-amber-500' : 'text-[var(--label-4)]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            ) : (
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="apple-field !min-h-[42px]">
                <option value="late_order">Late order</option>
                <option value="wrong_item">Wrong or missing item</option>
                <option value="food_quality">Food quality</option>
                <option value="billing">Billing issue</option>
                <option value="other">Other</option>
              </select>
            )}

            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={mode === 'feedback' ? 'Tell us what you enjoyed…' : 'Describe the issue so staff can help…'}
              className="apple-field !min-h-[88px] py-2.5"
            />

            {err && <p className="text-[13px] text-[var(--red)]">{err}</p>}

            <button type="submit" disabled={loading} className="apple-btn-primary !min-h-[44px] w-full">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Submit
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function OrderTrackingPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [items, setItems] = useState<OrderItemRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [pings, setPings] = useState<PingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');
  const [pingLoading, setPingLoading] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);

  const fetchOrder = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`/api/public/orders/${encodeURIComponent(token)}`);
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Order not found');
        return;
      }
      setOrder(d.order);
      setItems(d.items || []);
      setNotifications(d.notifications || []);
      setPings(d.pings || []);
    } catch {
      setError('Failed to fetch order details');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    const initId = setTimeout(() => {
      void fetchOrder();
    }, 0);

    const es = new EventSource(`/api/realtime/order?token=${encodeURIComponent(token)}`);
    es.addEventListener('connected', () => setLiveConnected(true));
    es.addEventListener('order_event', () => {
      void fetchOrder();
    });
    es.onerror = () => {
      setLiveConnected(false);
    };

    const poll = setInterval(() => void fetchOrder(), 15000);
    return () => {
      clearTimeout(initId);
      clearInterval(poll);
      es.close();
    };
  }, [token, fetchOrder]);

  async function handlePing() {
    if (!token) return;
    setActionMsg('');
    setActionErr('');
    setPingLoading(true);
    try {
      const res = await fetch(`/api/public/orders/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ping' }),
      });
      const d = await res.json();
      if (!res.ok) setActionErr(d.error || 'Could not ping kitchen');
      else {
        setActionMsg('Kitchen notified for an update.');
        void fetchOrder();
      }
    } finally {
      setPingLoading(false);
    }
  }

  async function handleCancel() {
    if (!token) return;
    setActionMsg('');
    setActionErr('');
    setCancelLoading(true);
    try {
      const res = await fetch(`/api/public/orders/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel' }),
      });
      const d = await res.json();
      if (!res.ok) setActionErr(d.error || 'Cannot cancel order right now');
      else {
        setActionMsg('Order cancelled.');
        setConfirmCancel(false);
        void fetchOrder();
      }
    } finally {
      setCancelLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-grouped)]">
        <Loader2 className="h-7 w-7 animate-spin text-[var(--accent-text)]" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-grouped)] px-5">
        <div className="apple-card w-full max-w-sm rounded-[24px] p-7 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-[var(--red)]" />
          <h1 className="mt-3 text-[18px] font-semibold text-[var(--label)]">Tracking Link Invalid</h1>
          <p className="mt-1.5 text-[14px] text-[var(--label-2)]">{error || 'Order not found'}</p>
          <Link href="/" className="apple-btn-primary mt-5 !min-h-[44px] w-full">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  const isTerminalFail = order.status === 'cancelled' || order.status === 'rejected';
  const stepIdx = STATUS_INDEX[order.status] ?? 0;
  const canCancel = ['submitted', 'awaiting_verification', 'accepted'].includes(order.status);
  const canPing = ['accepted', 'preparing', 'delayed'].includes(order.status);

  return (
    <div className="min-h-screen pb-14 text-[var(--label)]">
      {/* Liquid Glass Top Bar */}
      <header data-refract="0.55" className="apple-glass apple-glass-text sticky top-0 z-30 border-b">
        <div className="mx-auto flex h-[56px] max-w-[560px] items-center justify-between gap-2 px-4">
          <Link
            href={`/r/${order.restaurant_slug}`}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] px-2 text-[14px] font-medium text-[var(--accent-text)] hover:bg-[var(--fill-2)]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={2} />
            Menu
          </Link>
          <span className="font-mono text-[14px] font-semibold tabular-nums text-[var(--label)]">
            #{order.token_number}
          </span>
          <div className="flex items-center gap-1.5">
            <ThemeSwitcher />
            <button
              type="button"
              onClick={() => void fetchOrder()}
              aria-label="Refresh Order"
              className="apple-btn-secondary !w-[32px] !min-h-[32px] !px-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>
      <div className="apple-scroll-edge" aria-hidden="true" />

      <main className="mx-auto max-w-[560px] space-y-4 px-4 pt-5">
        {/* Live Status Hero Card */}
        <section className="apple-card p-5 text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--fill-2)] px-3 py-1 text-[12px] font-medium text-[var(--label-2)]">
            <span className={`h-2 w-2 rounded-full ${liveConnected ? 'bg-[var(--green)]' : 'bg-[var(--orange)]'}`} />
            {liveConnected ? 'Live Updates On' : 'Auto-Refreshing'}
          </div>
          <p className="mt-3 text-[13px] text-[var(--label-2)]">{order.restaurant_name}</p>
          <h1 className="mt-1 font-mono text-[38px] font-bold leading-none tracking-tight tabular-nums text-[var(--label)]">
            #{order.token_number}
          </h1>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <StatusBadge tone={orderStatusTone(order.status)}>
              <span className="capitalize">{order.status.replace(/_/g, ' ')}</span>
            </StatusBadge>
            <StatusBadge tone={orderStatusTone(order.payment_status)}>
              <span className="capitalize">{order.payment_method.replace(/_/g, ' ')} · {order.payment_status}</span>
            </StatusBadge>
          </div>
          {order.estimated_ready_at && !isTerminalFail && order.status !== 'completed' && (
            <p className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-[var(--label-2)]">
              <Clock className="h-3.5 w-3.5" />
              Est. ready around{' '}
              <span className="font-mono font-semibold tabular-nums text-[var(--label)]">
                {new Date(order.estimated_ready_at).toLocaleTimeString('en-BD', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </p>
          )}
          {isTerminalFail && order.cancellation_reason && (
            <p className="mt-3 text-[13px] text-[var(--red)]">{order.cancellation_reason}</p>
          )}

          {/* 5-step progress tracker */}
          {!isTerminalFail && (
            <div className="mt-6 grid grid-cols-5 gap-1">
              {STEPS.map((s, idx) => {
                const Icon = s.icon;
                const done = idx <= stepIdx;
                return (
                  <div key={s.key} className="flex flex-col items-center gap-1.5">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                        done
                          ? 'bg-[var(--accent-fill)] text-white'
                          : 'bg-[var(--fill-2)] text-[var(--label-3)]'
                      }`}
                    >
                      <Icon className="h-4 w-4" strokeWidth={2} />
                    </div>
                    <span className={`text-[12px] font-medium ${done ? 'text-[var(--label)]' : 'text-[var(--label-3)]'}`}>
                      {s.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Action Feedback */}
        {actionMsg && (
          <div role="status" className="rounded-[14px] border border-[var(--green)]/25 bg-[var(--green)]/12 px-4 py-3 text-[13px] font-medium text-[var(--green)]">
            {actionMsg}
          </div>
        )}
        {actionErr && (
          <div role="alert" className="rounded-[14px] border border-[var(--red)]/25 bg-[var(--red)]/10 px-4 py-3 text-[13px] font-medium text-[var(--red)]">
            {actionErr}
          </div>
        )}

        {/* Quick Actions */}
        <section className="apple-card grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-2">
          {canPing && (
            <button
              type="button"
              disabled={pingLoading}
              onClick={() => void handlePing()}
              className="apple-btn-secondary !min-h-[44px] w-full !font-semibold"
            >
              {pingLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />}
              Ask for Update
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowFeedback(true)}
            className="apple-btn-primary !min-h-[44px] w-full"
          >
            <MessageSquare className="h-4 w-4" />
            Rate or Report Issue
          </button>
          {canCancel && !confirmCancel && (
            <button
              type="button"
              onClick={() => setConfirmCancel(true)}
              className="apple-btn-secondary !min-h-[44px] w-full text-[var(--red)] sm:col-span-2"
            >
              Cancel Order
            </button>
          )}
          {confirmCancel && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--red)]/25 bg-[var(--red)]/8 p-3 sm:col-span-2">
              <span className="text-[13px] font-medium text-[var(--label)]">Cancel this order?</span>
              <div className="flex gap-2">
                <button type="button" onClick={() => setConfirmCancel(false)} className="apple-btn-secondary !min-h-[34px]">
                  Keep Order
                </button>
                <button type="button" disabled={cancelLoading} onClick={() => void handleCancel()} className="apple-btn-destructive !min-h-[34px]">
                  {cancelLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Confirm Cancel'}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Receipt */}
        <section className="apple-card overflow-hidden">
          <div className="border-b border-[var(--separator)] px-5 py-3.5">
            <h2 className="text-[15px] font-semibold text-[var(--label)]">Order Summary</h2>
          </div>
          <div className="divide-y divide-[var(--separator)] px-5">
            {items.map((it) => (
              <div key={it.id} className="flex items-start justify-between gap-3 py-3 text-[14px]">
                <div className="min-w-0">
                  <p className="font-medium text-[var(--label)]">
                    <span className="font-mono text-[var(--label-2)]">{it.quantity}×</span> {it.item_name_snapshot}
                  </p>
                  {it.variant_name_snapshot && (
                    <p className="text-[12px] text-[var(--label-2)]">{it.variant_name_snapshot}</p>
                  )}
                  {it.special_instructions && (
                    <p className="text-[12px] italic text-[var(--label-2)]">{it.special_instructions}</p>
                  )}
                </div>
                <span className="shrink-0 font-mono font-medium tabular-nums text-[var(--label)]">
                  {fmt(it.line_total_poisha)}
                </span>
              </div>
            ))}
          </div>
          <div className="space-y-1.5 border-t border-[var(--separator)] bg-[var(--fill-2)]/40 px-5 py-3.5 text-[13px]">
            <div className="flex justify-between text-[var(--label-2)]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{fmt(order.subtotal_poisha)}</span>
            </div>
            {Number(order.discount_poisha) > 0 && (
              <div className="flex justify-between text-[var(--green)]">
                <span>Discount</span>
                <span className="font-mono tabular-nums">-{fmt(order.discount_poisha)}</span>
              </div>
            )}
            {Number(order.tax_poisha) > 0 && (
              <div className="flex justify-between text-[var(--label-2)]">
                <span>VAT</span>
                <span className="font-mono tabular-nums">{fmt(order.tax_poisha)}</span>
              </div>
            )}
            {Number(order.service_charge_poisha) > 0 && (
              <div className="flex justify-between text-[var(--label-2)]">
                <span>Service Charge</span>
                <span className="font-mono tabular-nums">{fmt(order.service_charge_poisha)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-[var(--separator)] pt-2 text-[15px] font-semibold text-[var(--label)]">
              <span>Total</span>
              <span className="font-mono tabular-nums">{fmt(order.total_poisha)}</span>
            </div>
          </div>
        </section>

        {/* Live Updates Timeline */}
        {(notifications.length > 0 || pings.length > 0) && (
          <section className="apple-card overflow-hidden">
            <div className="border-b border-[var(--separator)] px-5 py-3.5">
              <h2 className="text-[15px] font-semibold text-[var(--label)]">Updates</h2>
            </div>
            <div className="divide-y divide-[var(--separator)]">
              {notifications.map((n) => (
                <div key={n.id} className="px-5 py-3 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--label)]">{n.title}</span>
                    <span className="font-mono text-[12px] text-[var(--label-2)]">
                      {new Date(n.created_at).toLocaleTimeString('en-BD', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[var(--label-2)]">{n.body}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {showFeedback && (
        <FeedbackSheet
          restaurantId={order.restaurant_id}
          orderAccessToken={token}
          onClose={() => setShowFeedback(false)}
        />
      )}
    </div>
  );
}
