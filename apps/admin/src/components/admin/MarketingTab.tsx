'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Tag, Plus, Loader2, Check, AlertCircle, RefreshCw } from 'lucide-react';
import { StatusBadge } from '@qrdine/ui/Badge';

function fmtBdt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
}

interface CouponRow {
  id: string;
  code: string;
  title: string;
  discount_type: 'percentage' | 'fixed_poisha';
  discount_value: number;
  max_discount_poisha: number | null;
  min_order_poisha: number;
  usage_limit: number | null;
  usage_count?: number;
  redemption_count?: number;
  is_active: boolean;
  created_at: string;
}

const LABEL_CLASS = 'mb-1.5 block text-[12px] font-medium text-[var(--label-2)]';

export function MarketingTab() {
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [fb, setFb] = useState<{ ok?: string; err?: string }>({});
  const [busy, setBusy] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed_poisha'>('percentage');
  const [discountValue, setDiscountValue] = useState('10');
  const [maxDiscountBdt, setMaxDiscountBdt] = useState('');
  const [minOrderBdt, setMinOrderBdt] = useState('0');
  const [usageLimit, setUsageLimit] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/restaurant/marketing');
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setLoadErr(d.error || 'Coupons are unavailable for your role.');
        return;
      }
      const d = await res.json();
      setCoupons(Array.isArray(d.coupons) ? d.coupons : []);
      setLoadErr('');
    } catch {
      setLoadErr('Could not load coupons. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createCoupon(e: React.FormEvent) {
    e.preventDefault();
    setFb({});
    setBusy('create');
    try {
      const parsedVal = Number(discountValue);
      const apiDiscountValue =
        discountType === 'percentage' ? Math.round(parsedVal) : Math.round(parsedVal * 100);
      const res = await fetch('/api/restaurant/marketing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_coupon',
          code: code.trim().toUpperCase(),
          title: title.trim(),
          discountType,
          discountValue: apiDiscountValue,
          maxDiscountPoisha: maxDiscountBdt ? Math.round(Number(maxDiscountBdt) * 100) : null,
          minOrderPoisha: Math.round(Math.max(0, Number(minOrderBdt) || 0) * 100),
          usageLimit: usageLimit ? Math.max(1, Math.round(Number(usageLimit))) : null,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFb({ err: d.error || 'Could not create coupon.' });
        return;
      }
      setFb({ ok: `Coupon ${code.trim().toUpperCase()} created.` });
      setCode('');
      setTitle('');
      setMaxDiscountBdt('');
      setUsageLimit('');
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function toggleCoupon(couponId: string, isActive: boolean) {
    setFb({});
    setBusy(couponId);
    try {
      const res = await fetch('/api/restaurant/marketing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle_coupon', couponId, isActive }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFb({ err: d.error || 'Could not update coupon status.' });
        return;
      }
      await load();
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-10 text-[14px] text-[var(--label-2)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-text)]" />
        Loading promo coupons…
      </div>
    );
  }

  if (loadErr) {
    return <div className="apple-card p-6 text-[14px] text-[var(--label-2)]">{loadErr}</div>;
  }

  return (
    <div className="space-y-6">
      {(fb.ok || fb.err) && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-[14px] border px-4 py-3 text-[13px] font-medium ${
            fb.err
              ? 'border-[var(--red)]/25 bg-[var(--red)]/10 text-[var(--red)]'
              : 'border-[var(--green)]/25 bg-[var(--green)]/10 text-[var(--green)]'
          }`}
        >
          {fb.err ? <AlertCircle className="h-4 w-4 shrink-0" /> : <Check className="h-4 w-4 shrink-0" />}
          {fb.err || fb.ok}
        </div>
      )}

      <section className="apple-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--separator)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Tag className="h-[18px] w-[18px] text-[var(--accent-text)]" strokeWidth={1.75} />
            <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--label)]">
              Promo Coupons ({coupons.length})
            </h3>
          </div>
          <button type="button" onClick={() => void load()} className="apple-btn-secondary">
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
            Refresh
          </button>
        </div>

        <form onSubmit={createCoupon} className="grid grid-cols-1 gap-3.5 border-b border-[var(--separator)] p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className={LABEL_CLASS}>Coupon Code</label>
            <input required minLength={3} maxLength={30} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="DHAKA15" className="apple-field font-mono uppercase" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Title</label>
            <input required minLength={2} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Weekend Dine-in Offer" className="apple-field" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Discount Type</label>
            <select value={discountType} onChange={(e) => setDiscountType(e.target.value as 'percentage' | 'fixed_poisha')} className="apple-field">
              <option value="percentage">Percentage (%)</option>
              <option value="fixed_poisha">Fixed Amount (৳)</option>
            </select>
          </div>
          <div>
            <label className={LABEL_CLASS}>
              {discountType === 'percentage' ? 'Discount % (Max 90)' : 'Discount Amount (৳)'}
            </label>
            <input
              required
              type="number"
              min={1}
              max={discountType === 'percentage' ? 90 : undefined}
              step={discountType === 'percentage' ? 1 : 'any'}
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="apple-field tabular-nums"
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Max Discount Cap (৳)</label>
            <input type="number" min={0} step="any" value={maxDiscountBdt} onChange={(e) => setMaxDiscountBdt(e.target.value)} placeholder="Optional" className="apple-field tabular-nums" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Minimum Order (৳)</label>
            <input type="number" min={0} step="any" value={minOrderBdt} onChange={(e) => setMinOrderBdt(e.target.value)} className="apple-field tabular-nums" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Usage Limit</label>
            <input type="number" min={1} value={usageLimit} onChange={(e) => setUsageLimit(e.target.value)} placeholder="Unlimited" className="apple-field tabular-nums" />
          </div>
          <div className="flex items-end">
            <button type="submit" disabled={busy === 'create'} className="apple-btn-primary h-[40px] w-full">
              {busy === 'create' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Create Coupon
            </button>
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[var(--separator)] text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
              <tr>
                <th className="px-5 py-3">Code</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Discount</th>
                <th className="px-4 py-3">Min Order</th>
                <th className="px-4 py-3">Usage</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--separator)]">
              {coupons.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center">
                    <p className="text-[14px] font-medium text-[var(--label)]">No Promo Coupons Yet</p>
                    <p className="mt-1 text-[13px] text-[var(--label-2)]">
                      Create a percentage or fixed-BDT code above to offer discounts at checkout.
                    </p>
                  </td>
                </tr>
              ) : (
                coupons.map((c) => {
                  const used = c.redemption_count ?? c.usage_count ?? 0;
                  return (
                    <tr key={c.id} className="transition hover:bg-[var(--fill-2)]/35">
                      <td className="px-5 py-3.5 font-mono font-semibold text-[var(--label)]">{c.code}</td>
                      <td className="px-4 py-3.5 text-[var(--label)]">{c.title}</td>
                      <td className="px-4 py-3.5 font-semibold text-[var(--accent-text)]">
                        {c.discount_type === 'percentage' ? `${c.discount_value}%` : fmtBdt(c.discount_value)}
                        {c.max_discount_poisha ? (
                          <span className="ml-1.5 text-[12px] font-normal text-[var(--label-2)]">
                            (cap {fmtBdt(c.max_discount_poisha)})
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 font-mono tabular-nums text-[var(--label-2)]">
                        {fmtBdt(c.min_order_poisha)}
                      </td>
                      <td className="px-4 py-3.5 font-mono tabular-nums text-[var(--label-2)]">
                        {used} / {c.usage_limit ?? '∞'}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge tone={c.is_active ? 'success' : 'neutral'}>
                          {c.is_active ? 'Active' : 'Inactive'}
                        </StatusBadge>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={busy === c.id}
                          onClick={() => void toggleCoupon(c.id, !c.is_active)}
                          className="apple-btn-secondary !min-h-[30px] !px-2.5 !text-[12px]"
                        >
                          {c.is_active ? 'Deactivate' : 'Activate'}
                        </button>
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
