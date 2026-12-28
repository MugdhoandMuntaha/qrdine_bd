'use client';

import React, { Suspense, useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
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

interface OrderRecord {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_slug: string;
  theme_preset?: string | null;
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
  return (
    '৳' +
    (Number(poisha) / 100).toLocaleString('en-BD', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })
  );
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
  isFreshMarket,
  onClose,
}: {
  restaurantId: string;
  orderAccessToken: string;
  isFreshMarket: boolean;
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

  if (isFreshMarket) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
      >
        <div className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" onClick={onClose} />
        <div className="relative w-full overflow-hidden rounded-t-[28px] bg-[#F6F6F6] p-5 text-[#1C1C1C] shadow-2xl sm:max-w-md sm:rounded-[28px]">
          <div className="mx-auto mb-3 h-[4px] w-10 rounded-full bg-black/15 sm:hidden" />
          <div className="flex items-center justify-between pb-3">
            <h2 className="text-[20px] font-bold tracking-[-0.015em] text-[#1C1C1C]">Feedback</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#1C1C1C] shadow-xs"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          {submitted ? (
            <div className="fm-card rounded-[24px] p-6 text-center">
              <div className="fm-green-grad mx-auto flex h-12 w-12 items-center justify-center rounded-full">
                <CheckCircle2 className="h-6 w-6" strokeWidth={2.2} />
              </div>
              <p className="mt-3 text-[22px] font-bold text-[#1C1C1C]">Thank You!</p>
              <p className="mt-1 text-[13px] text-[#545454]">
                Your message has been shared with the restaurant.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="fm-green-grad mt-5 min-h-[46px] w-full rounded-full text-[14px] font-semibold"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-2 space-y-4">
              <div role="group" aria-label="Feedback Type" className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('feedback')}
                  className={`min-h-[42px] rounded-full text-[13px] font-semibold transition ${
                    mode === 'feedback'
                      ? 'fm-green-grad'
                      : 'border border-[#EAEAEA] bg-white text-[#545454]'
                  }`}
                >
                  Rate Order
                </button>
                <button
                  type="button"
                  onClick={() => setMode('complaint')}
                  className={`min-h-[42px] rounded-full text-[13px] font-semibold transition ${
                    mode === 'complaint'
                      ? 'fm-green-grad'
                      : 'border border-[#EAEAEA] bg-white text-[#545454]'
                  }`}
                >
                  Report Issue
                </button>
              </div>

              {mode === 'feedback' ? (
                <div className="fm-card flex items-center justify-center gap-2 rounded-[20px] py-3">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={`${star} stars`}
                      onClick={() => setFoodRating(star)}
                      className="p-1 transition active:scale-90"
                    >
                      <Star
                        className={`h-8 w-8 ${
                          star <= foodRating ? 'fill-[#FFC10B] text-[#FFC10B]' : 'text-[#D0D5D0]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              ) : (
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-11 w-full rounded-[14px] border border-[#EAEAEA] bg-white px-4 text-[13.5px] text-[#1C1C1C] focus:border-[#03A601] focus:outline-none"
                >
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
                placeholder={
                  mode === 'feedback'
                    ? 'Tell us what you enjoyed…'
                    : 'Describe the issue so staff can help…'
                }
                className="min-h-[96px] w-full rounded-[16px] border border-[#EAEAEA] bg-white p-3.5 text-[13.5px] text-[#1C1C1C] placeholder:text-[#8A8A8A] focus:border-[#03A601] focus:outline-none"
              />

              {err && <p className="text-[13px] font-medium text-red-600">{err}</p>}

              <button
                type="submit"
                disabled={loading}
                className="fm-green-grad flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full text-[14px] font-semibold"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Submit
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="absolute inset-0 bg-black/65 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full overflow-hidden rounded-t-[30px] bg-[#6D0D02] p-5 text-white shadow-2xl sm:max-w-md sm:rounded-[30px]">
        <div className="mx-auto mb-3 h-[4px] w-10 rounded-full bg-white/25 sm:hidden" />
        <div className="flex items-center justify-between pb-3">
          <h2 className="font-display text-[24px] leading-none text-[#FF943B]">Feedback</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="fd-icon-btn">
            <X className="h-5 w-5" />
          </button>
        </div>

        {submitted ? (
          <div className="rounded-[24px] bg-[#DE950C] p-6 text-center text-black">
            <CheckCircle2 className="mx-auto h-10 w-10" strokeWidth={2.2} />
            <p className="font-display mt-3 text-[26px]">Thank You!</p>
            <p className="mt-1 text-[13px] font-medium text-black/80">
              Your message has been shared with the restaurant.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="fd-pill-white mt-5 min-h-[46px] w-full text-[14px]"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-2 space-y-4">
            <div role="group" aria-label="Feedback Type" className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('feedback')}
                className={`min-h-[42px] rounded-full text-[13px] font-bold transition ${
                  mode === 'feedback' ? 'bg-[#FF943B] text-black' : 'bg-[#7F2A20] text-white'
                }`}
              >
                Rate Order
              </button>
              <button
                type="button"
                onClick={() => setMode('complaint')}
                className={`min-h-[42px] rounded-full text-[13px] font-bold transition ${
                  mode === 'complaint' ? 'bg-[#FF943B] text-black' : 'bg-[#7F2A20] text-white'
                }`}
              >
                Report Issue
              </button>
            </div>

            {mode === 'feedback' ? (
              <div className="flex items-center justify-center gap-2 rounded-[22px] bg-[#7F2A20] py-3">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-label={`${star} stars`}
                    onClick={() => setFoodRating(star)}
                    className="p-1 transition active:scale-90"
                  >
                    <Star
                      className={`h-8 w-8 ${
                        star <= foodRating ? 'fill-[#FF943B] text-[#FF943B]' : 'text-white/30'
                      }`}
                    />
                  </button>
                ))}
              </div>
            ) : (
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="fd-input-dark"
              >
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
              placeholder={
                mode === 'feedback'
                  ? 'Tell us what you enjoyed…'
                  : 'Describe the issue so staff can help…'
              }
              className="fd-input-dark !min-h-[96px] py-3"
            />

            {err && <p className="text-[13px] font-medium text-[#FF943B]">{err}</p>}

            <button
              type="submit"
              disabled={loading}
              className="fd-pill-white min-h-[48px] w-full text-[14px]"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Submit
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function OrderTrackingInner() {
  const params = useParams<{ token: string }>();
  const searchParams = useSearchParams();
  const token = params.token;
  const themeHint = searchParams.get('theme');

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

  const isFreshMarket = (order?.theme_preset ?? themeHint) === 'fresh_market_green';

  if (loading) {
    if (isFreshMarket) {
      return (
        <div className="fm-shell flex min-h-screen items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#03A601]" />
        </div>
      );
    }
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#6D0D02]">
        <Loader2 className="h-8 w-8 animate-spin text-[#FF943B]" />
      </div>
    );
  }

  if (error || !order) {
    if (isFreshMarket) {
      return (
        <div className="fm-shell flex min-h-screen items-center justify-center px-5 text-[#1C1C1C]">
          <div className="fm-card w-full max-w-sm rounded-[28px] p-7 text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-red-600" strokeWidth={2.2} />
            <h1 className="mt-3 text-[22px] font-bold">Link Invalid</h1>
            <p className="mt-1.5 text-[14px] text-[#545454]">{error || 'Order not found'}</p>
            <Link
              href="/scan"
              className="fm-green-grad mt-6 inline-flex min-h-[48px] w-full items-center justify-center rounded-full text-[14px] font-semibold"
            >
              Scan Table QR
            </Link>
          </div>
        </div>
      );
    }
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#6D0D02] px-5">
        <div className="w-full max-w-sm rounded-[30px] bg-[#DE950C] p-7 text-center text-black">
          <AlertCircle className="mx-auto h-10 w-10" strokeWidth={2.2} />
          <h1 className="font-display mt-3 text-[28px] leading-tight">Link Invalid</h1>
          <p className="mt-1.5 text-[14px] font-medium text-black/80">
            {error || 'Order not found'}
          </p>
          <Link href="/scan" className="fd-pill-white mt-6 min-h-[48px] w-full text-[14px]">
            Scan Table QR
          </Link>
        </div>
      </div>
    );
  }

  const isTerminalFail = order.status === 'cancelled' || order.status === 'rejected';
  const stepIdx = STATUS_INDEX[order.status] ?? 0;
  const canCancel = ['submitted', 'awaiting_verification', 'accepted'].includes(order.status);
  const canPing = ['accepted', 'preparing', 'delayed'].includes(order.status);
  const backMenuHref = isFreshMarket
    ? `/r/${order.restaurant_slug}?theme=fresh_market_green`
    : `/r/${order.restaurant_slug}`;

  if (isFreshMarket) {
    return (
      <div className="fm-shell min-h-screen pb-16 text-[#1C1C1C]">
        <header className="sticky top-0 z-30 bg-[#E4F7E3]/90 backdrop-blur-md">
          <div className="mx-auto flex h-[64px] max-w-[520px] items-center justify-between gap-3 px-4">
            <Link
              href={backMenuHref}
              aria-label="Back to Menu"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#1C1C1C] shadow-[0_2px_10px_rgba(0,0,0,0.06)]"
            >
              <ArrowLeft className="h-5 w-5" strokeWidth={2.2} />
            </Link>
            <span className="text-[16px] font-semibold text-[#1C1C1C]">
              Order #{order.token_number}
            </span>
            <button
              type="button"
              onClick={() => void fetchOrder()}
              aria-label="Refresh Order"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#1C1C1C] shadow-[0_2px_10px_rgba(0,0,0,0.06)]"
            >
              <RefreshCw className="h-4.5 w-4.5" strokeWidth={2.2} />
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-[520px] space-y-4 px-4 pt-2">
          {/* Dark Forest Status Hero Card */}
          <section className="fm-banner-forest rounded-[28px] p-6 text-center text-white shadow-[0_12px_28px_rgba(15,47,16,0.18)]">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/14 px-3.5 py-1 text-[12px] font-semibold text-white">
              <span
                className={`h-2 w-2 rounded-full ${liveConnected ? 'bg-[#05CA01]' : 'bg-white/60'}`}
              />
              {liveConnected ? 'Live Updates On' : 'Auto-Refreshing'}
            </div>
            <p className="mt-3 text-[12.5px] font-semibold uppercase tracking-[0.06em] text-white/75">
              {order.restaurant_name}
            </p>
            <h1 className="mt-1 text-[46px] font-extrabold leading-none tracking-[-0.02em] text-white">
              #{order.token_number}
            </h1>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <span className="fm-green-grad rounded-full px-3.5 py-1 text-[12px] font-semibold capitalize">
                {order.status.replace(/_/g, ' ')}
              </span>
              <span className="rounded-full bg-white px-3.5 py-1 text-[12px] font-semibold capitalize text-[#0F2F10]">
                {order.payment_method.replace(/_/g, ' ')} · {order.payment_status}
              </span>
            </div>
            {order.estimated_ready_at && !isTerminalFail && order.status !== 'completed' && (
              <p className="mt-3.5 inline-flex items-center gap-1.5 text-[13px] font-medium text-white/85">
                <Clock className="h-4 w-4 text-[#05CA01]" strokeWidth={2.2} />
                Est. ready around{' '}
                <span className="font-mono font-bold tabular-nums text-white">
                  {new Date(order.estimated_ready_at).toLocaleTimeString('en-BD', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </p>
            )}
            {isTerminalFail && order.cancellation_reason && (
              <p className="mt-3 text-[13px] font-medium text-white/90">
                {order.cancellation_reason}
              </p>
            )}

            {!isTerminalFail && (
              <div className="mt-6 grid grid-cols-5 gap-1">
                {STEPS.map((s, idx) => {
                  const Icon = s.icon;
                  const done = idx <= stepIdx;
                  return (
                    <div key={s.key} className="flex flex-col items-center gap-1.5">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-full transition ${
                          done ? 'fm-green-grad' : 'bg-white/14 text-white/50'
                        }`}
                      >
                        <Icon className="h-4.5 w-4.5" strokeWidth={2.2} />
                      </div>
                      <span
                        className={`text-[11px] font-semibold ${done ? 'text-white' : 'text-white/55'}`}
                      >
                        {s.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {actionMsg && (
            <div
              role="status"
              className="rounded-full bg-[#E4F7E3] px-4 py-2.5 text-center text-[13px] font-semibold text-[#1D4E1E]"
            >
              {actionMsg}
            </div>
          )}
          {actionErr && (
            <div
              role="alert"
              className="rounded-full bg-red-50 px-4 py-2.5 text-center text-[13px] font-semibold text-red-700"
            >
              {actionErr}
            </div>
          )}

          {/* Actions */}
          <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {canPing && (
              <button
                type="button"
                disabled={pingLoading}
                onClick={() => void handlePing()}
                className="fm-green-grad flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full text-[14px] font-semibold"
              >
                {pingLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Bell className="h-4 w-4" />
                )}
                Ask for Update
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowFeedback(true)}
              className={`fm-card flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full text-[14px] font-semibold text-[#1C1C1C] ${
                !canPing ? 'sm:col-span-2' : ''
              }`}
            >
              <MessageSquare className="h-4 w-4 text-[#03A601]" />
              Rate or Report Issue
            </button>
            {canCancel && !confirmCancel && (
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="min-h-[44px] w-full rounded-full border border-red-200 bg-white text-[13.5px] font-semibold text-red-600 sm:col-span-2"
              >
                Cancel Order
              </button>
            )}
            {confirmCancel && (
              <div className="fm-card flex flex-wrap items-center justify-between gap-2 rounded-[20px] p-4 sm:col-span-2">
                <span className="text-[14px] font-semibold text-[#1C1C1C]">
                  Cancel this order?
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(false)}
                    className="min-h-[38px] rounded-full border border-[#EAEAEA] bg-[#F6F6F6] px-4 text-[13px] font-semibold text-[#1C1C1C]"
                  >
                    Keep Order
                  </button>
                  <button
                    type="button"
                    disabled={cancelLoading}
                    onClick={() => void handleCancel()}
                    className="inline-flex min-h-[38px] items-center justify-center rounded-full bg-red-600 px-4 text-[13px] font-semibold text-white"
                  >
                    {cancelLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Confirm'}
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Order Summary */}
          <section className="fm-card overflow-hidden rounded-[22px]">
            <div className="border-b border-[#F0F0F0] px-5 py-3.5">
              <h2 className="text-[16px] font-semibold text-[#1C1C1C]">Order Summary</h2>
            </div>
            <div className="divide-y divide-[#F0F0F0] px-5">
              {items.map((it) => (
                <div
                  key={it.id}
                  className="flex items-start justify-between gap-3 py-3.5 text-[14px]"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1C1C1C]">
                      <span className="font-mono text-[#03A601]">{it.quantity}×</span>{' '}
                      {it.item_name_snapshot}
                    </p>
                    {it.variant_name_snapshot && (
                      <p className="text-[12px] text-[#767676]">{it.variant_name_snapshot}</p>
                    )}
                    {it.special_instructions && (
                      <p className="text-[12px] italic text-[#767676]">{it.special_instructions}</p>
                    )}
                  </div>
                  <span className="shrink-0 font-mono font-semibold tabular-nums text-[#1C1C1C]">
                    {fmt(it.line_total_poisha)}
                  </span>
                </div>
              ))}
            </div>
            <div className="space-y-1.5 border-t border-[#F0F0F0] bg-[#FAFAFA] px-5 py-4 text-[13px]">
              <div className="flex justify-between text-[#545454]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{fmt(order.subtotal_poisha)}</span>
              </div>
              {Number(order.discount_poisha) > 0 && (
                <div className="flex justify-between font-medium text-[#03A601]">
                  <span>Discount</span>
                  <span className="font-mono tabular-nums">-{fmt(order.discount_poisha)}</span>
                </div>
              )}
              {Number(order.tax_poisha) > 0 && (
                <div className="flex justify-between text-[#545454]">
                  <span>VAT</span>
                  <span className="font-mono tabular-nums">{fmt(order.tax_poisha)}</span>
                </div>
              )}
              {Number(order.service_charge_poisha) > 0 && (
                <div className="flex justify-between text-[#545454]">
                  <span>Service Charge</span>
                  <span className="font-mono tabular-nums">
                    {fmt(order.service_charge_poisha)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#EAEAEA] pt-2.5 text-[16px] font-bold text-[#1C1C1C]">
                <span>Total</span>
                <span className="font-mono tabular-nums">{fmt(order.total_poisha)}</span>
              </div>
            </div>
          </section>

          {/* Updates Timeline */}
          {(notifications.length > 0 || pings.length > 0) && (
            <section className="fm-card overflow-hidden rounded-[22px]">
              <div className="border-b border-[#F0F0F0] px-5 py-3.5">
                <h2 className="text-[16px] font-semibold text-[#1C1C1C]">Updates</h2>
              </div>
              <div className="divide-y divide-[#F0F0F0]">
                {notifications.map((n) => (
                  <div key={n.id} className="px-5 py-3.5 text-[13px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#1C1C1C]">{n.title}</span>
                      <span className="font-mono text-[12px] text-[#767676]">
                        {new Date(n.created_at).toLocaleTimeString('en-BD', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[#545454]">{n.body}</p>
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
            isFreshMarket
            onClose={() => setShowFeedback(false)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#6D0D02] pb-16 text-white">
      {/* 3-Column Header matching Screen 3 */}
      <header className="sticky top-0 z-30 bg-[#6D0D02]/95 backdrop-blur-md">
        <div className="mx-auto flex h-[64px] max-w-[520px] items-center justify-between gap-3 px-4">
          <Link href={backMenuHref} aria-label="Back to Menu" className="fd-icon-btn">
            <ArrowLeft className="h-5 w-5" strokeWidth={2.2} />
          </Link>
          <span className="text-[16px] font-semibold text-white">Order #{order.token_number}</span>
          <button
            type="button"
            onClick={() => void fetchOrder()}
            aria-label="Refresh Order"
            className="fd-icon-btn"
          >
            <RefreshCw className="h-4.5 w-4.5" strokeWidth={2.2} />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[520px] space-y-4 px-4 pt-2">
        {/* Framed Mustard-Gold Live Status Hero Card */}
        <section className="rounded-[32px] bg-[#DE950C] p-6 text-center text-black">
          <div className="inline-flex items-center gap-2 rounded-full bg-black/12 px-3.5 py-1 text-[12px] font-bold">
            <span
              className={`h-2 w-2 rounded-full ${liveConnected ? 'bg-[#15803d]' : 'bg-black/60'}`}
            />
            {liveConnected ? 'Live Updates On' : 'Auto-Refreshing'}
          </div>
          <p className="mt-3 text-[13px] font-bold uppercase tracking-[0.06em] text-black/70">
            {order.restaurant_name}
          </p>
          <h1 className="font-display mt-1 text-[52px] leading-none text-black">
            #{order.token_number}
          </h1>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <span className="rounded-full bg-black px-3.5 py-1 text-[12px] font-bold capitalize text-white">
              {order.status.replace(/_/g, ' ')}
            </span>
            <span className="rounded-full bg-white px-3.5 py-1 text-[12px] font-bold capitalize text-black">
              {order.payment_method.replace(/_/g, ' ')} · {order.payment_status}
            </span>
          </div>
          {order.estimated_ready_at && !isTerminalFail && order.status !== 'completed' && (
            <p className="mt-3.5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-black/80">
              <Clock className="h-4 w-4" strokeWidth={2.2} />
              Est. ready around{' '}
              <span className="font-mono font-bold tabular-nums text-black">
                {new Date(order.estimated_ready_at).toLocaleTimeString('en-BD', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </p>
          )}
          {isTerminalFail && order.cancellation_reason && (
            <p className="mt-3 text-[13px] font-semibold text-black">{order.cancellation_reason}</p>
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
                      className={`flex h-10 w-10 items-center justify-center rounded-full transition ${
                        done ? 'bg-black text-white' : 'bg-black/15 text-black/45'
                      }`}
                    >
                      <Icon className="h-4.5 w-4.5" strokeWidth={2.2} />
                    </div>
                    <span className={`text-[11px] font-bold ${done ? 'text-black' : 'text-black/50'}`}>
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
          <div
            role="status"
            className="rounded-full bg-[#0C8FDE] px-4 py-3 text-center text-[13px] font-bold text-black"
          >
            {actionMsg}
          </div>
        )}
        {actionErr && (
          <div
            role="alert"
            className="rounded-full bg-[#7F2A20] px-4 py-3 text-center text-[13px] font-semibold text-[#FF943B]"
          >
            {actionErr}
          </div>
        )}

        {/* Quick Actions */}
        <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {canPing && (
            <button
              type="button"
              disabled={pingLoading}
              onClick={() => void handlePing()}
              className="fd-pill-orange min-h-[48px] w-full text-[14px]"
            >
              {pingLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Bell className="h-4 w-4" />
              )}
              Ask for Update
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowFeedback(true)}
            className={`fd-pill-white min-h-[48px] w-full text-[14px] ${
              !canPing ? 'sm:col-span-2' : ''
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            Rate or Report Issue
          </button>
          {canCancel && !confirmCancel && (
            <button
              type="button"
              onClick={() => setConfirmCancel(true)}
              className="fd-pill-maroon min-h-[46px] w-full text-[14px] text-[#FF943B] sm:col-span-2"
            >
              Cancel Order
            </button>
          )}
          {confirmCancel && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[24px] bg-[#7F2A20] p-4 sm:col-span-2">
              <span className="text-[14px] font-semibold text-white">Cancel this order?</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className="fd-pill-white min-h-[38px] px-4 text-[13px]"
                >
                  Keep Order
                </button>
                <button
                  type="button"
                  disabled={cancelLoading}
                  onClick={() => void handleCancel()}
                  className="inline-flex min-h-[38px] items-center justify-center rounded-full bg-[#dc2626] px-4 text-[13px] font-bold text-white"
                >
                  {cancelLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Confirm'}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Order Summary */}
        <section className="fd-card-maroon overflow-hidden">
          <div className="border-b border-white/12 px-5 py-3.5">
            <h2 className="font-display text-[22px] leading-none text-[#FF943B]">Order Summary</h2>
          </div>
          <div className="divide-y divide-white/12 px-5">
            {items.map((it) => (
              <div
                key={it.id}
                className="flex items-start justify-between gap-3 py-3.5 text-[14px]"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-white">
                    <span className="font-mono text-[#FF943B]">{it.quantity}×</span>{' '}
                    {it.item_name_snapshot}
                  </p>
                  {it.variant_name_snapshot && (
                    <p className="text-[12px] text-white/70">{it.variant_name_snapshot}</p>
                  )}
                  {it.special_instructions && (
                    <p className="text-[12px] italic text-white/70">{it.special_instructions}</p>
                  )}
                </div>
                <span className="shrink-0 font-mono font-bold tabular-nums text-white">
                  {fmt(it.line_total_poisha)}
                </span>
              </div>
            ))}
          </div>
          <div className="space-y-1.5 bg-[#530901] px-5 py-4 text-[13px]">
            <div className="flex justify-between text-white/75">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{fmt(order.subtotal_poisha)}</span>
            </div>
            {Number(order.discount_poisha) > 0 && (
              <div className="flex justify-between text-[#4ade80]">
                <span>Discount</span>
                <span className="font-mono tabular-nums">-{fmt(order.discount_poisha)}</span>
              </div>
            )}
            {Number(order.tax_poisha) > 0 && (
              <div className="flex justify-between text-white/75">
                <span>VAT</span>
                <span className="font-mono tabular-nums">{fmt(order.tax_poisha)}</span>
              </div>
            )}
            {Number(order.service_charge_poisha) > 0 && (
              <div className="flex justify-between text-white/75">
                <span>Service Charge</span>
                <span className="font-mono tabular-nums">{fmt(order.service_charge_poisha)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-white/15 pt-2.5 text-[16px] font-bold text-[#FF943B]">
              <span>Total</span>
              <span className="font-mono tabular-nums">{fmt(order.total_poisha)}</span>
            </div>
          </div>
        </section>

        {/* Live Updates Timeline */}
        {(notifications.length > 0 || pings.length > 0) && (
          <section className="fd-card-maroon overflow-hidden">
            <div className="border-b border-white/12 px-5 py-3.5">
              <h2 className="font-display text-[22px] leading-none text-[#FF943B]">Updates</h2>
            </div>
            <div className="divide-y divide-white/12">
              {notifications.map((n) => (
                <div key={n.id} className="px-5 py-3.5 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">{n.title}</span>
                    <span className="font-mono text-[12px] text-white/60">
                      {new Date(n.created_at).toLocaleTimeString('en-BD', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="mt-0.5 text-white/75">{n.body}</p>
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
          isFreshMarket={false}
          onClose={() => setShowFeedback(false)}
        />
      )}
    </div>
  );
}

export default function OrderTrackingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#6D0D02]">
          <Loader2 className="h-8 w-8 animate-spin text-[#FF943B]" />
        </div>
      }
    >
      <OrderTrackingInner />
    </Suspense>
  );
}
