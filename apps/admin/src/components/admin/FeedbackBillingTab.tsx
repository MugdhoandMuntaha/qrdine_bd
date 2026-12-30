'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  MessageSquare,
  CreditCard,
  Star,
  Loader2,
  Check,
  AlertCircle,
  Send,
} from 'lucide-react';
import { StatusBadge, orderStatusTone } from '@qrdine/ui/Badge';
import { useLiveSync } from '@qrdine/ui/useLiveSync';

function fmtBdt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
}

interface FeedbackRow {
  id: string;
  rating: number | null;
  comment: string | null;
  token_number: string | null;
  created_at: string;
}

interface ComplaintRow {
  id: string;
  category?: string | null;
  subject?: string | null;
  description?: string | null;
  status: 'new' | 'reviewing' | 'replied' | 'resolved' | 'escalated' | string;
  resolution_notes: string | null;
  token_number: string | null;
  created_at: string;
}

interface PlanRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  monthly_price_poisha: number | string;
  yearly_price_poisha: number | string;
  max_tables: number;
  max_branches: number;
  max_staff: number;
  max_menu_items: number;
  monthly_order_limit: number;
}

interface SubscriptionData {
  entitlements: {
    planCode: string;
    planName: string;
    status: string;
    maxTables: number;
    maxBranches: number;
    maxStaff: number;
    maxMenuItems: number;
    monthlyOrderLimit: number;
  };
  subscription: {
    billing_cycle: string;
    status: string;
    current_period_end: string | null;
  } | null;
  usage: {
    tablesUsed: number;
    staffUsed: number;
    branchesUsed: number;
    itemsUsed: number;
    ordersThisMonth: number;
  };
  invoices: Array<{
    id: string;
    invoice_number: string;
    total_poisha: number | string;
    discount_poisha: number | string;
    status: string;
    created_at: string;
  }>;
  plans: PlanRow[];
}

const COMPLAINT_STATUSES = ['new', 'reviewing', 'replied', 'resolved', 'escalated'] as const;

function complaintTone(status: string): 'danger' | 'warning' | 'info' | 'success' | 'neutral' {
  switch (status) {
    case 'resolved':
      return 'success';
    case 'escalated':
      return 'danger';
    case 'reviewing':
      return 'warning';
    case 'replied':
      return 'info';
    default:
      return 'neutral';
  }
}

export function FeedbackBillingTab() {
  const [feedback, setFeedback] = useState<FeedbackRow[]>([]);
  const [complaints, setComplaints] = useState<ComplaintRow[]>([]);
  const [feedbackErr, setFeedbackErr] = useState('');
  const [subData, setSubData] = useState<SubscriptionData | null>(null);
  const [subErr, setSubErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [fb, setFb] = useState<{ ok?: string; err?: string }>({});

  const [drafts, setDrafts] = useState<
    Record<string, { status: string; replyMessage: string; isInternalNote: boolean }>
  >({});
  const [savingComplaintId, setSavingComplaintId] = useState<string | null>(null);

  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [couponCode, setCouponCode] = useState('');
  const [switchingPlan, setSwitchingPlan] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [fRes, sRes] = await Promise.all([
        fetch('/api/restaurant/feedback', { cache: 'no-store' }),
        fetch('/api/restaurant/subscription', { cache: 'no-store' }),
      ]);

      if (fRes.ok) {
        const fData = await fRes.json();
        setFeedback(Array.isArray(fData.feedback) ? fData.feedback : []);
        const list: ComplaintRow[] = Array.isArray(fData.complaints) ? fData.complaints : [];
        setComplaints(list);
        setDrafts((prev) => {
          const next = { ...prev };
          for (const c of list) {
            if (!next[c.id]) {
              next[c.id] = { status: c.status, replyMessage: '', isInternalNote: false };
            }
          }
          return next;
        });
        setFeedbackErr('');
      } else {
        const d = await fRes.json().catch(() => ({}));
        setFeedbackErr(d.error || 'Feedback and complaints are unavailable for your role.');
      }

      if (sRes.ok) {
        const sData = (await sRes.json()) as SubscriptionData;
        setSubData(sData);
        setSubErr('');
      } else {
        const d = await sRes.json().catch(() => ({}));
        setSubErr(d.error || 'Subscription & billing is restricted to the restaurant owner.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useLiveSync({
    onSync: loadAll,
    intervalMs: 10000,
  });

  async function saveComplaint(complaintId: string) {
    const draft = drafts[complaintId];
    if (!draft) return;
    setFb({});
    setSavingComplaintId(complaintId);
    try {
      const res = await fetch('/api/restaurant/feedback', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          complaintId,
          status: draft.status,
          resolutionNotes: draft.replyMessage.trim() || undefined,
          replyMessage: draft.replyMessage.trim() || undefined,
          isInternalNote: draft.isInternalNote,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFb({ err: d.error || 'Could not update complaint.' });
        return;
      }
      setFb({ ok: 'Complaint updated.' });
      setDrafts((prev) => ({
        ...prev,
        [complaintId]: { ...prev[complaintId], replyMessage: '' },
      }));
      await loadAll();
    } finally {
      setSavingComplaintId(null);
    }
  }

  async function switchPlan(planCode: string) {
    setFb({});
    setSwitchingPlan(planCode);
    try {
      const res = await fetch('/api/restaurant/subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planCode,
          billingCycle,
          couponCode: couponCode.trim() || undefined,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFb({ err: d.error || 'Could not switch plan.' });
        return;
      }
      setFb({ ok: `Switched to ${planCode} (${billingCycle}). Invoice ${d.invoiceNumber} — ${fmtBdt(d.totalPoisha)}.` });
      setCouponCode('');
      await loadAll();
    } finally {
      setSwitchingPlan(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-10 text-[14px] text-[var(--label-2)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-text)]" />
        Loading feedback & billing…
      </div>
    );
  }

  const usageMeters = subData
    ? [
        { label: 'Tables', used: subData.usage.tablesUsed, max: subData.entitlements.maxTables },
        { label: 'Branches', used: subData.usage.branchesUsed, max: subData.entitlements.maxBranches },
        { label: 'Staff', used: subData.usage.staffUsed, max: subData.entitlements.maxStaff },
        { label: 'Menu Items', used: subData.usage.itemsUsed, max: subData.entitlements.maxMenuItems },
        { label: 'Orders (Month)', used: subData.usage.ordersThisMonth, max: subData.entitlements.monthlyOrderLimit },
      ]
    : [];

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

      {/* Feedback & Complaints */}
      <section className="apple-card p-5">
        <div className="flex items-center gap-2.5">
          <MessageSquare className="h-[18px] w-[18px] text-[var(--accent-text)]" strokeWidth={1.75} />
          <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--label)]">
            Guest Feedback & Complaints
          </h3>
        </div>

        {feedbackErr ? (
          <p className="mt-3 text-[13px] text-[var(--label-2)]">{feedbackErr}</p>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="space-y-3">
              <h4 className="text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
                Complaints ({complaints.length})
              </h4>
              {complaints.length === 0 ? (
                <div className="rounded-[14px] bg-[var(--fill-2)]/60 p-5 text-[13px] text-[var(--label-2)]">
                  No complaints reported. Guest order issues will appear here for follow-up.
                </div>
              ) : (
                complaints.map((c) => {
                  const draft = drafts[c.id] || { status: c.status, replyMessage: '', isInternalNote: false };
                  return (
                    <div key={c.id} className="space-y-3 rounded-[14px] border border-[var(--separator)] p-4 text-[13px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[var(--label)]">
                            {c.subject || c.category || 'Order Complaint'}
                          </span>
                          {c.token_number && (
                            <span className="font-mono text-[12px] text-[var(--label-2)]">#{c.token_number}</span>
                          )}
                        </div>
                        <StatusBadge tone={complaintTone(c.status)}>
                          <span className="capitalize">{c.status}</span>
                        </StatusBadge>
                      </div>
                      {c.description && <p className="text-[var(--label)]">{c.description}</p>}
                      {c.resolution_notes && (
                        <p className="rounded-[10px] bg-[var(--fill-2)] px-3 py-2 text-[12px] text-[var(--label-2)]">
                          <strong className="text-[var(--label)]">Latest note:</strong> {c.resolution_notes}
                        </p>
                      )}
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <select
                          value={draft.status}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [c.id]: { ...draft, status: e.target.value },
                            }))
                          }
                          className="apple-field !min-h-[36px] !text-[13px] capitalize"
                        >
                          {COMPLAINT_STATUSES.map((st) => (
                            <option key={st} value={st} className="capitalize">{st}</option>
                          ))}
                        </select>
                        <input
                          value={draft.replyMessage}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [c.id]: { ...draft, replyMessage: e.target.value },
                            }))
                          }
                          placeholder="Reply or resolution note..."
                          className="apple-field !min-h-[36px] !text-[13px] sm:col-span-2"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-[12px] text-[var(--label-2)]">
                          <input
                            type="checkbox"
                            checked={draft.isInternalNote}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [c.id]: { ...draft, isInternalNote: e.target.checked },
                              }))
                            }
                            className="h-4 w-4 rounded accent-[var(--accent)]"
                          />
                          Internal note only
                        </label>
                        <button
                          type="button"
                          disabled={savingComplaintId === c.id}
                          onClick={() => void saveComplaint(c.id)}
                          className="apple-btn-primary !min-h-[32px] !px-3 !text-[12px]"
                        >
                          {savingComplaintId === c.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                          Save Update
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="space-y-3">
              <h4 className="text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
                Customer Ratings ({feedback.length})
              </h4>
              {feedback.length === 0 ? (
                <div className="rounded-[14px] bg-[var(--fill-2)]/60 p-5 text-[13px] text-[var(--label-2)]">
                  No ratings submitted yet. Diners can rate completed orders from the tracking page.
                </div>
              ) : (
                <div className="divide-y divide-[var(--separator)] rounded-[14px] border border-[var(--separator)]">
                  {feedback.map((f) => (
                    <div key={f.id} className="p-3.5 text-[13px]">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1">
                          {Array.from({ length: 5 }).map((_, idx) => (
                            <Star
                              key={idx}
                              className={`h-3.5 w-3.5 ${
                                idx < (f.rating ?? 0)
                                  ? 'fill-amber-400 text-amber-500'
                                  : 'text-[var(--label-4)]'
                              }`}
                            />
                          ))}
                          {f.token_number && (
                            <span className="ml-2 font-mono text-[12px] text-[var(--label-2)]">
                              #{f.token_number}
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[12px] text-[var(--label-2)]">
                          {new Date(f.created_at).toLocaleDateString('en-BD')}
                        </span>
                      </div>
                      {f.comment && <p className="mt-1.5 text-[var(--label)]">{f.comment}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Subscription Plan, Usage & Invoices */}
      <section className="apple-card p-5">
        <div className="flex items-center gap-2.5">
          <CreditCard className="h-[18px] w-[18px] text-[var(--accent-text)]" strokeWidth={1.75} />
          <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--label)]">
            Subscription Plan, Usage & Invoices
          </h3>
        </div>

        {subErr || !subData ? (
          <p className="mt-3 text-[13px] text-[var(--label-2)]">{subErr || 'Subscription details unavailable.'}</p>
        ) : (
          <div className="mt-5 space-y-6">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="rounded-[16px] border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-4">
                <p className="text-[12px] font-medium uppercase tracking-[0.02em] text-[var(--label-2)]">Current Plan</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="text-[20px] font-semibold tracking-[-0.01em] text-[var(--label)]">
                    {subData.entitlements.planName}
                  </span>
                  <StatusBadge tone={orderStatusTone(subData.entitlements.status)}>
                    <span className="capitalize">{subData.entitlements.status}</span>
                  </StatusBadge>
                </div>
                {subData.subscription && (
                  <p className="mt-2 text-[13px] text-[var(--label-2)]">
                    <span className="capitalize font-medium text-[var(--label)]">{subData.subscription.billing_cycle}</span>
                    {subData.subscription.current_period_end && (
                      <>
                        {' '}· Renews{' '}
                        <span className="font-mono tabular-nums">
                          {new Date(subData.subscription.current_period_end).toLocaleDateString('en-BD')}
                        </span>
                      </>
                    )}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-2">
                {usageMeters.map((m) => {
                  const pct = m.max > 0 ? Math.min(100, Math.round((m.used / m.max) * 100)) : 0;
                  return (
                    <div key={m.label} className="rounded-[14px] border border-[var(--separator)] p-3.5">
                      <p className="text-[12px] font-medium text-[var(--label-2)]">{m.label}</p>
                      <p className="mt-1 font-mono text-[15px] font-semibold tabular-nums text-[var(--label)]">
                        {m.used} / {m.max}
                      </p>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--fill-2)]">
                        <div
                          className={`h-full rounded-full ${
                            pct >= 90 ? 'bg-[var(--red)]' : pct >= 70 ? 'bg-[var(--orange)]' : 'bg-[var(--accent-fill)]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
                <h4 className="text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
                  Available Plans
                </h4>
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="Platform coupon"
                    className="apple-field !min-h-[34px] !w-[160px] font-mono !text-[12px] uppercase"
                  />
                  <div role="group" aria-label="Billing Cycle" className="apple-segmented">
                    {(['monthly', 'yearly'] as const).map((cy) => (
                      <button
                        key={cy}
                        type="button"
                        aria-pressed={billingCycle === cy}
                        onClick={() => setBillingCycle(cy)}
                        className="apple-segmented-btn capitalize"
                      >
                        {cy}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                {subData.plans.map((p) => {
                  const isCurrent = p.code === subData.entitlements.planCode;
                  const price = billingCycle === 'yearly' ? p.yearly_price_poisha : p.monthly_price_poisha;
                  return (
                    <div
                      key={p.id}
                      className={`flex flex-col justify-between rounded-[16px] border p-4 ${
                        isCurrent
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                          : 'border-[var(--separator)]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h5 className="text-[15px] font-semibold text-[var(--label)]">{p.name}</h5>
                          {isCurrent && <StatusBadge tone="accent">Current</StatusBadge>}
                        </div>
                        <p className="mt-2 text-[22px] font-semibold tabular-nums text-[var(--label)]">
                          {fmtBdt(price)}
                          <span className="text-[13px] font-normal text-[var(--label-2)]">
                            /{billingCycle === 'yearly' ? 'yr' : 'mo'}
                          </span>
                        </p>
                        {p.description && <p className="mt-1.5 text-[12px] text-[var(--label-2)]">{p.description}</p>}
                        <ul className="mt-3 space-y-1 text-[13px] text-[var(--label-2)]">
                          <li>{p.max_tables} tables · {p.max_branches} branch(es)</li>
                          <li>{p.max_staff} staff · {p.max_menu_items} menu items</li>
                          <li>{Number(p.monthly_order_limit).toLocaleString('en-BD')} orders/month</li>
                        </ul>
                      </div>
                      <button
                        type="button"
                        disabled={isCurrent || switchingPlan === p.code}
                        onClick={() => void switchPlan(p.code)}
                        className={`mt-4 w-full ${isCurrent ? 'apple-btn-secondary' : 'apple-btn-primary'}`}
                      >
                        {switchingPlan === p.code && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {isCurrent ? 'Active Plan' : `Switch to ${p.name}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
                Invoices ({subData.invoices.length})
              </h4>
              <div className="overflow-x-auto rounded-[14px] border border-[var(--separator)]">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-[var(--separator)] text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
                    <tr>
                      <th className="px-4 py-3">Invoice #</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Discount</th>
                      <th className="px-4 py-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--separator)]">
                    {subData.invoices.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-[var(--label-2)]">
                          No invoices yet.
                        </td>
                      </tr>
                    ) : (
                      subData.invoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="px-4 py-3 font-mono font-semibold text-[var(--label)]">{inv.invoice_number}</td>
                          <td className="px-4 py-3 font-mono text-[var(--label-2)]">
                            {new Date(inv.created_at).toLocaleDateString('en-BD')}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge tone={orderStatusTone(inv.status)}>
                              <span className="capitalize">{inv.status}</span>
                            </StatusBadge>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--label-2)]">
                            {fmtBdt(inv.discount_poisha)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[var(--label)]">
                            {fmtBdt(inv.total_poisha)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
