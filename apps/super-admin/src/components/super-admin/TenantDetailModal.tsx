'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Building2, UserCheck, CreditCard, GitBranch, Sliders,
  Loader2, CheckCircle2, Ban, Unlock, Plus, AlertCircle,
  ExternalLink, MapPin, Mail, Phone, Globe, Clock, Palette,
} from 'lucide-react';
import { Modal } from '@qrdine/ui/Modal';
import { StatusBadge, orderStatusTone } from '@qrdine/ui/Badge';
import { APP_URLS } from '@qrdine/ui/urls';

function fmt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
}

interface TenantDetailResponse {
  restaurant: {
    id: string;
    slug: string;
    name: string;
    legal_name: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    city: string | null;
    country?: string | null;
    currency?: string | null;
    timezone: string;
    onboarding_status: string;
    operational_status: string;
    pause_reason?: string | null;
    busy_extra_prep_minutes?: number | null;
    manual_approval_mode?: boolean;
    suspended_menu_visible: boolean;
    logo_url?: string | null;
    banner_url?: string | null;
    created_at: string;
    updated_at?: string | null;
  };
  settings: {
    theme_preset?: string | null;
    admin_theme_preset?: string | null;
    default_serving_mode?: string | null;
    tax_rate_bps: number;
    tax_inclusive?: boolean;
    service_charge_bps: number;
    allow_cash_payment: boolean;
    allow_online_payment: boolean;
    allow_pay_after_meal: boolean;
    cash_auto_accept?: boolean;
    default_prep_minutes?: number | null;
  } | null;
  owner: {
    id: string;
    email: string | null;
    phone: string | null;
    full_name: string | null;
    is_active: boolean;
    totp_enabled: boolean;
    email_verified_at: string | null;
    locked_until: string | null;
    last_login_at: string | null;
  } | null;
  staff: Array<{
    membership_id: string;
    role_code: string;
    status: string;
    email: string;
    phone: string | null;
    full_name: string | null;
  }>;
  branches: Array<{
    id: string;
    code: string;
    name: string;
    address: string | null;
    city: string | null;
    phone: string | null;
    is_main: boolean;
    is_active: boolean;
  }>;
  subscription: {
    id: string;
    plan_code: string;
    plan_name: string;
    billing_cycle: string;
    status: string;
    is_comp: boolean;
    comp_reason: string | null;
    current_period_end: string;
    grace_ends_at: string | null;
  } | null;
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
  usage: {
    tablesUsed: number;
    staffUsed: number;
    branchesUsed: number;
    itemsUsed: number;
    ordersThisMonth: number;
  };
  overviewStats: {
    totalOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    grossRevenuePoisha: number;
    paidRevenuePoisha: number;
    openComplaints: number;
  };
  invoices: Array<{
    id: string;
    invoice_number: string;
    total_poisha: number | string;
    status: string;
    created_at: string;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    actor_role: string;
    actor_email: string | null;
    reason: string | null;
    created_at: string;
  }>;
}

function fmtPreset(value: string | null | undefined) {
  if (!value) return 'Default';
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function getInitials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'QR'
  );
}

function UsageBar({ label, used, max }: { label: string; used: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <div>
      <div className="flex justify-between text-xs">
        <span className="font-medium text-[var(--label)]">{label}</span>
        <span className="font-mono text-[var(--label-2)]">
          {used} / {max} ({pct}%)
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--fill-2)]">
        <div
          className={`h-full rounded-full ${pct >= 90 ? 'bg-rose-600' : pct >= 70 ? 'bg-amber-500' : 'bg-[var(--accent-fill)]'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function TenantDetailModal({
  restaurantId,
  onClose,
  onChanged,
}: {
  restaurantId: string | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [subTab, setSubTab] = useState<'overview' | 'usage' | 'team' | 'settings'>('overview');
  const [data, setData] = useState<TenantDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  // Plan & Comp inputs
  const [assignPlanCode, setAssignPlanCode] = useState<'starter' | 'growth' | 'pro'>('growth');
  const [compDays, setCompDays] = useState('30');
  const [compReason, setCompReason] = useState('Pilot partner complimentary access');

  // New branch inputs
  const [branchCode, setBranchCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [branchCity, setBranchCity] = useState('Dhaka');

  // Settings form
  const [formName, setFormName] = useState('');
  const [formLegalName, setFormLegalName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formCity, setFormCity] = useState('');
  const [formOpStatus, setFormOpStatus] = useState<'open' | 'busy' | 'paused' | 'closed'>('open');
  const [formSuspendedVisible, setFormSuspendedVisible] = useState(true);
  const [formTaxPct, setFormTaxPct] = useState('0');
  const [formServicePct, setFormServicePct] = useState('0');
  const [formAllowCash, setFormAllowCash] = useState(true);
  const [formAllowOnline, setFormAllowOnline] = useState(true);
  const [formAllowPayAfter, setFormAllowPayAfter] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!restaurantId) return;
    setLoading(true);
    setErr('');
    try {
      const res = await fetch(`/api/super-admin/restaurants/${restaurantId}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      const d = await res.json();
      if (!res.ok) {
        setErr(d.error || 'Failed to load tenant details');
        return;
      }
      setData(d);
      const r = d.restaurant;
      setFormName(r.name || '');
      setFormLegalName(r.legal_name || '');
      setFormEmail(r.email || '');
      setFormPhone(r.phone || '');
      setFormAddress(r.address || '');
      setFormCity(r.city || '');
      setFormOpStatus(r.operational_status || 'open');
      setFormSuspendedVisible(Boolean(r.suspended_menu_visible));
      if (d.entitlements?.planCode && ['starter', 'growth', 'pro'].includes(d.entitlements.planCode)) {
        setAssignPlanCode(d.entitlements.planCode);
      }
      if (d.settings) {
        setFormTaxPct(String(Number(d.settings.tax_rate_bps || 0) / 100));
        setFormServicePct(String(Number(d.settings.service_charge_bps || 0) / 100));
        setFormAllowCash(Boolean(d.settings.allow_cash_payment));
        setFormAllowOnline(Boolean(d.settings.allow_online_payment));
        setFormAllowPayAfter(Boolean(d.settings.allow_pay_after_meal));
      }
    } catch {
      setErr('Network error loading tenant');
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    const id = setTimeout(() => {
      if (restaurantId) {
        setSubTab('overview');
        setMsg('');
        void loadDetail();
      } else {
        setData(null);
      }
    }, 0);
    return () => clearTimeout(id);
  }, [restaurantId, loadDetail]);

  async function runRestaurantAction(
    action: 'approve' | 'reject' | 'suspend' | 'unsuspend' | 'assign_plan' | 'comp_account',
    extra: Record<string, unknown> = {}
  ) {
    if (!restaurantId) return;
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const res = await fetch('/api/super-admin/restaurants', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantId,
          action,
          reason: (extra.reason as string) || `${action} via Tenant Account Detail`,
          ...extra,
        }),
      });
      const d = await res.json();
      if (!res.ok) setErr(d.error || 'Action failed');
      else {
        setMsg(`Action "${action}" completed.`);
        await loadDetail();
        onChanged();
      }
    } finally {
      setBusy(false);
    }
  }

  async function runDetailPatch(payload: Record<string, unknown>, successText: string) {
    if (!restaurantId) return;
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const res = await fetch(`/api/super-admin/restaurants/${restaurantId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) setErr(d.error || 'Update failed');
      else {
        setMsg(successText);
        await loadDetail();
        onChanged();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={Boolean(restaurantId)}
      onClose={onClose}
      title={data ? data.restaurant.name : 'Tenant Account Details'}
      subtitle={data ? `/${data.restaurant.slug} · ${data.restaurant.city || 'BD'}` : undefined}
      maxWidth="max-w-4xl"
    >
      {loading && !data ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-text)]" />
        </div>
      ) : data ? (
        <div className="space-y-5">
          {err && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {err}
            </div>
          )}
          {msg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              {msg}
            </div>
          )}

          {/* Sub-navigation */}
          <div className="flex flex-wrap gap-1.5 border-b border-[var(--separator)] pb-3">
            {[
              { id: 'overview', label: 'Overview & Description', icon: Building2 },
              { id: 'usage', label: 'Plan & Usage', icon: CreditCard },
              { id: 'team', label: `Staff (${data.staff.length}) & Branches (${data.branches.length})`, icon: GitBranch },
              { id: 'settings', label: 'Profile & Settings', icon: Sliders },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id as typeof subTab)}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${
                    subTab === t.id ? 'bg-zinc-900 text-white' : 'bg-[var(--fill-2)] text-[var(--label)] hover:bg-[var(--fill)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {subTab === 'overview' && (
            <div className="space-y-5">
              {/* Restaurant Profile & Description Card */}
              <div className="overflow-hidden rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)]">
                {data.restaurant.banner_url ? (
                  <div className="relative h-28 w-full overflow-hidden border-b border-[var(--separator)] bg-[var(--fill-2)]">
                    <img
                      src={data.restaurant.banner_url}
                      alt={`${data.restaurant.name} banner`}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    {data.restaurant.logo_url ? (
                      <img
                        src={data.restaurant.logo_url}
                        alt={data.restaurant.name}
                        className="h-12 w-12 shrink-0 rounded-xl border border-[var(--separator)] object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#ecfabd] text-[15px] font-bold text-[#485616]">
                        {getInitials(data.restaurant.name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="truncate text-[16px] font-semibold text-[var(--label)]">
                        {data.restaurant.name}
                      </h3>
                      <p className="truncate text-xs text-[var(--label-2)]">
                        /{data.restaurant.slug}
                        {data.restaurant.legal_name ? ` · ${data.restaurant.legal_name}` : ''}
                      </p>
                    </div>
                  </div>
                  <a
                    href={`${APP_URLS.customer}/r/${data.restaurant.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/60 px-3 text-xs font-semibold text-[var(--label)] transition hover:bg-[var(--fill)]"
                  >
                    Live Customer Menu
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                {/* Status + Quick Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--separator)] bg-[var(--fill-2)]/40 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone={orderStatusTone(data.restaurant.onboarding_status)}>
                      {data.restaurant.onboarding_status.replace('_', ' ')}
                    </StatusBadge>
                    <StatusBadge tone={orderStatusTone(data.restaurant.operational_status)}>
                      {data.restaurant.operational_status}
                    </StatusBadge>
                    {data.subscription && (
                      <StatusBadge tone={data.subscription.is_comp ? 'accent' : 'info'}>
                        {data.subscription.plan_name} · {data.subscription.status}
                      </StatusBadge>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {data.restaurant.onboarding_status === 'pending_verification' && (
                      <>
                        <button
                          disabled={busy}
                          onClick={() => runRestaurantAction('approve', { reason: 'Approved after verification' })}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => runRestaurantAction('reject', { reason: 'Rejected during onboarding review' })}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-[var(--bg-cell)] px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {data.restaurant.onboarding_status === 'approved' && (
                      <button
                        disabled={busy}
                        onClick={() => runRestaurantAction('suspend', { reason: 'Suspended by Super Admin' })}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-[var(--bg-cell)] px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Suspend
                      </button>
                    )}
                    {(data.restaurant.onboarding_status === 'suspended' ||
                      data.restaurant.onboarding_status === 'rejected') && (
                      <button
                        disabled={busy}
                        onClick={() => runRestaurantAction('unsuspend', { reason: 'Reactivated by Super Admin' })}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-zinc-900 px-3 text-xs font-semibold text-white"
                      >
                        Reactivate
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Restaurant Profile — Two-Column Descriptions */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-[var(--separator)] p-4">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--label-2)]">
                    <MapPin className="h-3.5 w-3.5" />
                    Restaurant Profile &amp; Contact
                  </p>
                  <dl className="mt-3 space-y-2 text-xs">
                    <div className="flex justify-between gap-3">
                      <dt className="text-[var(--label-2)]">Legal Name</dt>
                      <dd className="text-right font-medium text-[var(--label)]">{data.restaurant.legal_name || '—'}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="flex items-center gap-1 text-[var(--label-2)]"><Mail className="h-3 w-3" /> Email</dt>
                      <dd className="truncate font-mono text-[var(--label)]">{data.restaurant.email || '—'}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="flex items-center gap-1 text-[var(--label-2)]"><Phone className="h-3 w-3" /> Phone</dt>
                      <dd className="font-mono text-[var(--label)]">{data.restaurant.phone || '—'}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-[var(--label-2)]">Address</dt>
                      <dd className="text-right text-[var(--label)]">{data.restaurant.address || '—'}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-[var(--label-2)]">City &amp; Country</dt>
                      <dd className="text-right text-[var(--label)]">
                        {[data.restaurant.city, data.restaurant.country || 'BD'].filter(Boolean).join(', ')}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="flex items-center gap-1 text-[var(--label-2)]"><Globe className="h-3 w-3" /> Timezone / Currency</dt>
                      <dd className="font-mono text-[var(--label)]">
                        {data.restaurant.timezone} · {data.restaurant.currency || 'BDT'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="flex items-center gap-1 text-[var(--label-2)]"><Clock className="h-3 w-3" /> Registered</dt>
                      <dd className="text-right text-[var(--label-2)]">
                        {new Date(data.restaurant.created_at).toLocaleString()}
                      </dd>
                    </div>
                    {data.restaurant.updated_at && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-[var(--label-2)]">Last Updated</dt>
                        <dd className="text-right text-[var(--label-2)]">
                          {new Date(data.restaurant.updated_at).toLocaleString()}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>

                <div className="rounded-xl border border-[var(--separator)] p-4">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--label-2)]">
                    <Palette className="h-3.5 w-3.5" />
                    Operations &amp; Storefront
                  </p>
                  <dl className="mt-3 space-y-2 text-xs">
                    <div className="flex justify-between gap-3">
                      <dt className="text-[var(--label-2)]">Onboarding / Status</dt>
                      <dd className="text-right capitalize font-medium text-[var(--label)]">
                        {data.restaurant.onboarding_status.replace('_', ' ')} · {data.restaurant.operational_status}
                      </dd>
                    </div>
                    {data.restaurant.pause_reason && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-[var(--label-2)]">Pause Reason</dt>
                        <dd className="text-right text-amber-700">{data.restaurant.pause_reason}</dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-3">
                      <dt className="text-[var(--label-2)]">Serving Mode</dt>
                      <dd className="capitalize text-[var(--label)]">
                        {fmtPreset(data.settings?.default_serving_mode || 'self_pickup')}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-[var(--label-2)]">Manual KDS Approval</dt>
                      <dd className="text-[var(--label)]">
                        {data.restaurant.manual_approval_mode ? 'Enabled (Manager approves)' : 'Off (Auto-queue)'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-[var(--label-2)]">Customer Theme</dt>
                      <dd className="text-right text-[var(--label)]">{fmtPreset(data.settings?.theme_preset)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-[var(--label-2)]">Admin Theme</dt>
                      <dd className="text-right text-[var(--label)]">{fmtPreset(data.settings?.admin_theme_preset)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-[var(--label-2)]">Accepted Payments</dt>
                      <dd className="text-right text-[var(--label)]">
                        {[
                          data.settings?.allow_cash_payment && 'Cash',
                          data.settings?.allow_online_payment && 'Online',
                          data.settings?.allow_pay_after_meal && 'Pay After Meal',
                        ]
                          .filter(Boolean)
                          .join(', ') || 'None'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-[var(--label-2)]">Tax / Service Charge</dt>
                      <dd className="font-mono text-[var(--label)]">
                        {((data.settings?.tax_rate_bps ?? 0) / 100).toFixed(2)}%
                        {data.settings?.tax_inclusive ? ' (incl.)' : ''} ·{' '}
                        {((data.settings?.service_charge_bps ?? 0) / 100).toFixed(2)}%
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-[var(--label-2)]">Default Prep Time</dt>
                      <dd className="font-mono text-[var(--label)]">
                        {data.settings?.default_prep_minutes ?? 15} min
                        {data.restaurant.busy_extra_prep_minutes
                          ? ` (+${data.restaurant.busy_extra_prep_minutes}m busy)`
                          : ''}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-[var(--label-2)]">Suspended Menu Visible</dt>
                      <dd className="text-[var(--label)]">
                        {data.restaurant.suspended_menu_visible ? 'Yes (Read-only)' : 'No (Hidden)'}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              {/* Owner + Data Stats */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-[var(--separator)] p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--label-2)]">
                      <UserCheck className="h-3.5 w-3.5" />
                      Owner Account
                    </div>
                    {data.owner && (
                      <button
                        disabled={busy}
                        onClick={() => runDetailPatch({ action: 'unlock_owner' }, 'Owner account unlocked & active.')}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--separator)] px-2.5 py-1 text-[12px] font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
                      >
                        <Unlock className="h-3 w-3" />
                        Unlock / Reset Lock
                      </button>
                    )}
                  </div>
                  {data.owner ? (
                    <dl className="mt-3 space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <dt className="text-[var(--label-2)]">Name</dt>
                        <dd className="font-semibold text-[var(--label)]">{data.owner.full_name || '—'}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[var(--label-2)]">Email</dt>
                        <dd className="font-mono text-[var(--label)]">{data.owner.email || '—'}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[var(--label-2)]">Phone</dt>
                        <dd className="font-mono text-[var(--label)]">{data.owner.phone || '—'}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[var(--label-2)]">Security</dt>
                        <dd className="text-[var(--label)]">
                          {data.owner.totp_enabled ? '2FA Enabled' : '2FA Off'} ·{' '}
                          {data.owner.email_verified_at ? 'Verified' : 'Unverified'}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[var(--label-2)]">Last Login</dt>
                        <dd className="text-[var(--label-2)]">
                          {data.owner.last_login_at ? new Date(data.owner.last_login_at).toLocaleString() : 'Never'}
                        </dd>
                      </div>
                    </dl>
                  ) : (
                    <p className="mt-3 text-xs text-[var(--label-2)]">No owner user linked.</p>
                  )}
                </div>

                <div className="rounded-xl border border-[var(--separator)] p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--label-2)]">Restaurant Data Overview</p>
                  <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
                    <div className="rounded-lg bg-[var(--fill-2)]/55 p-2.5">
                      <p className="text-[var(--label-2)]">Total Orders</p>
                      <p className="font-mono text-base font-bold text-[var(--label)]">{data.overviewStats.totalOrders}</p>
                    </div>
                    <div className="rounded-lg bg-[var(--fill-2)]/55 p-2.5">
                      <p className="text-[var(--label-2)]">Completed</p>
                      <p className="font-mono text-base font-bold text-emerald-700">{data.overviewStats.completedOrders}</p>
                    </div>
                    <div className="rounded-lg bg-[var(--fill-2)]/55 p-2.5">
                      <p className="text-[var(--label-2)]">Gross Revenue</p>
                      <p className="font-mono text-base font-bold text-[var(--label)]">
                        {fmt(data.overviewStats.grossRevenuePoisha)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[var(--fill-2)]/55 p-2.5">
                      <p className="text-[var(--label-2)]">Paid Revenue</p>
                      <p className="font-mono text-base font-bold text-emerald-700">
                        {fmt(data.overviewStats.paidRevenuePoisha)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[var(--fill-2)]/55 p-2.5">
                      <p className="text-[var(--label-2)]">Menu Items</p>
                      <p className="font-mono text-base font-bold text-[var(--label)]">{data.usage.itemsUsed}</p>
                    </div>
                    <div className="rounded-lg bg-[var(--fill-2)]/55 p-2.5">
                      <p className="text-[var(--label-2)]">Tables / Branches</p>
                      <p className="font-mono text-base font-bold text-[var(--label)]">
                        {data.usage.tablesUsed}t · {data.usage.branchesUsed}b
                      </p>
                    </div>
                    <div className="rounded-lg bg-[var(--fill-2)]/55 p-2.5">
                      <p className="text-[var(--label-2)]">Active Staff</p>
                      <p className="font-mono text-base font-bold text-[var(--label)]">{data.usage.staffUsed}</p>
                    </div>
                    <div className="rounded-lg bg-[var(--fill-2)]/55 p-2.5">
                      <p className="text-[var(--label-2)]">Open Complaints</p>
                      <p className="font-mono text-base font-bold text-rose-700">
                        {data.overviewStats.openComplaints}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Tenant Audit Log */}
              <div className="rounded-xl border border-[var(--separator)] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--label-2)]">Recent Tenant Audit Activity</p>
                <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto text-xs">
                  {data.auditLogs.length === 0 ? (
                    <p className="text-[var(--label-3)]">No audit entries yet.</p>
                  ) : (
                    data.auditLogs.map((a) => (
                      <div key={a.id} className="flex items-center justify-between gap-2 border-b border-[var(--separator)] py-1.5">
                        <span className="font-mono font-semibold text-[var(--label)]">{a.action}</span>
                        <span className="truncate text-[var(--label-2)]">{a.reason || a.actor_email || a.actor_role}</span>
                        <span className="shrink-0 font-mono text-[12px] text-[var(--label-3)]">
                          {new Date(a.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {subTab === 'usage' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-[var(--separator)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[var(--label)]">
                      {data.entitlements.planName} ({data.entitlements.status})
                    </p>
                    {data.subscription && (
                      <p className="text-xs text-[var(--label-2)]">
                        Period ends {new Date(data.subscription.current_period_end).toLocaleDateString()}
                        {data.subscription.is_comp ? ` · Comp: ${data.subscription.comp_reason || 'Active'}` : ''}
                      </p>
                    )}
                  </div>
                </div>
                <UsageBar label="Tables" used={data.usage.tablesUsed} max={data.entitlements.maxTables} />
                <UsageBar label="Active Staff" used={data.usage.staffUsed} max={data.entitlements.maxStaff} />
                <UsageBar label="Active Branches" used={data.usage.branchesUsed} max={data.entitlements.maxBranches} />
                <UsageBar label="Menu Items" used={data.usage.itemsUsed} max={data.entitlements.maxMenuItems} />
                <UsageBar label="Monthly Orders" used={data.usage.ordersThisMonth} max={data.entitlements.monthlyOrderLimit} />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-[var(--separator)] p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--label-2)]">Assign Plan</p>
                  <div className="mt-3 flex gap-2">
                    <select
                      value={assignPlanCode}
                      onChange={(e) => setAssignPlanCode(e.target.value as 'starter' | 'growth' | 'pro')}
                      className="h-10 flex-1 rounded-xl border border-[var(--separator)] px-3 text-xs"
                    >
                      <option value="starter">Starter</option>
                      <option value="growth">Growth</option>
                      <option value="pro">Pro Enterprise</option>
                    </select>
                    <button
                      disabled={busy}
                      onClick={() =>
                        runRestaurantAction('assign_plan', {
                          planCode: assignPlanCode,
                          reason: `Assigned ${assignPlanCode} plan by Super Admin`,
                        })
                      }
                      className="min-h-[40px] rounded-xl bg-zinc-900 px-4 text-xs font-semibold text-white hover:bg-zinc-800"
                    >
                      Assign
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--separator)] p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--label-2)]">Grant Complimentary Days</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input
                      type="number"
                      min="1"
                      max="365"
                      value={compDays}
                      onChange={(e) => setCompDays(e.target.value)}
                      className="h-10 w-20 rounded-xl border border-[var(--separator)] px-3 font-mono text-xs"
                    />
                    <input
                      value={compReason}
                      onChange={(e) => setCompReason(e.target.value)}
                      placeholder="Comp reason"
                      className="h-10 min-w-[140px] flex-1 rounded-xl border border-[var(--separator)] px-3 text-xs"
                    />
                    <button
                      disabled={busy}
                      onClick={() =>
                        runRestaurantAction('comp_account', {
                          compDays: Math.max(1, Math.min(365, Number(compDays) || 30)),
                          reason: compReason.trim() || 'Complimentary grant',
                        })
                      }
                      className="min-h-[40px] rounded-xl bg-[var(--accent-fill)] px-4 text-xs font-semibold text-white hover:brightness-105"
                    >
                      Grant Comp
                    </button>
                  </div>
                </div>
              </div>

              {data.invoices.length > 0 && (
                <div className="rounded-xl border border-[var(--separator)] p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--label-2)]">Recent Invoices</p>
                  <div className="mt-2 space-y-1.5 text-xs">
                    {data.invoices.map((inv) => (
                      <div key={inv.id} className="flex items-center justify-between border-b border-[var(--separator)] py-1.5">
                        <span className="font-mono font-semibold">{inv.invoice_number}</span>
                        <span className="font-mono">{fmt(inv.total_poisha)}</span>
                        <StatusBadge tone={orderStatusTone(inv.status)}>{inv.status}</StatusBadge>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {subTab === 'team' && (
            <div className="grid gap-5 md:grid-cols-2">
              {/* Branches */}
              <div className="space-y-3 rounded-xl border border-[var(--separator)] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--label-2)]">
                  Branches ({data.usage.branchesUsed} / {data.entitlements.maxBranches} active)
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runDetailPatch(
                      { action: 'create_branch', code: branchCode, name: branchName, city: branchCity },
                      `Branch ${branchName} added.`
                    ).then(() => {
                      setBranchCode('');
                      setBranchName('');
                    });
                  }}
                  className="grid grid-cols-3 gap-2"
                >
                  <input
                    required
                    placeholder="Code (e.g. DHK2)"
                    value={branchCode}
                    onChange={(e) => setBranchCode(e.target.value)}
                    className="h-9 rounded-lg border border-[var(--separator)] px-2.5 font-mono text-xs"
                  />
                  <input
                    required
                    placeholder="Branch Name"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    className="col-span-2 h-9 rounded-lg border border-[var(--separator)] px-2.5 text-xs"
                  />
                  <input
                    placeholder="City"
                    value={branchCity}
                    onChange={(e) => setBranchCity(e.target.value)}
                    className="col-span-2 h-9 rounded-lg border border-[var(--separator)] px-2.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-[var(--accent-fill)] text-xs font-semibold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </form>
                <div className="space-y-2">
                  {data.branches.map((b) => (
                    <div key={b.id} className="flex items-center justify-between rounded-lg border border-[var(--separator)] p-2.5 text-xs">
                      <div>
                        <p className="font-semibold text-[var(--label)]">
                          <span className="font-mono text-[var(--accent-text)]">{b.code}</span> · {b.name}
                        </p>
                        <p className="text-[var(--label-2)]">
                          {b.city || '—'} {b.is_main ? '· Main Branch' : ''}
                        </p>
                      </div>
                      {!b.is_main && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            runDetailPatch(
                              { action: 'toggle_branch', branchId: b.id, isActive: !b.is_active },
                              `Branch ${b.code} ${b.is_active ? 'deactivated' : 'activated'}.`
                            )
                          }
                          className="rounded-lg border border-[var(--separator)] px-2.5 py-1 text-[12px] font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
                        >
                          {b.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Staff Overview */}
              <div className="space-y-3 rounded-xl border border-[var(--separator)] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--label-2)]">
                  Staff Roster ({data.staff.length})
                </p>
                <div className="max-h-72 space-y-2 overflow-y-auto">
                  {data.staff.map((m) => (
                    <div key={m.membership_id} className="flex items-center justify-between rounded-lg border border-[var(--separator)] p-2.5 text-xs">
                      <div className="min-w-0 pr-2">
                        <p className="truncate font-semibold text-[var(--label)]">{m.full_name || m.email}</p>
                        <p className="truncate text-[var(--label-2)]">{m.email}</p>
                      </div>
                      <StatusBadge tone="accent">{m.role_code}</StatusBadge>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {subTab === 'settings' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runDetailPatch(
                  {
                    action: 'update_profile_settings',
                    name: formName,
                    legalName: formLegalName || null,
                    email: formEmail || null,
                    phone: formPhone || null,
                    address: formAddress || null,
                    city: formCity || null,
                    operationalStatus: formOpStatus,
                    suspendedMenuVisible: formSuspendedVisible,
                    taxRateBps: Math.round(Number(formTaxPct || 0) * 100),
                    serviceChargeBps: Math.round(Number(formServicePct || 0) * 100),
                    allowCashPayment: formAllowCash,
                    allowOnlinePayment: formAllowOnline,
                    allowPayAfterMeal: formAllowPayAfter,
                  },
                  'Tenant profile & settings updated.'
                );
              }}
              className="space-y-4 rounded-xl border border-[var(--separator)] p-4 text-xs"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-medium text-[var(--label-2)]">Restaurant Name</label>
                  <input
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3"
                  />
                </div>
                <div>
                  <label className="font-medium text-[var(--label-2)]">Legal Entity Name</label>
                  <input
                    value={formLegalName}
                    onChange={(e) => setFormLegalName(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3"
                  />
                </div>
                <div>
                  <label className="font-medium text-[var(--label-2)]">Contact Email</label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3"
                  />
                </div>
                <div>
                  <label className="font-medium text-[var(--label-2)]">Phone</label>
                  <input
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3"
                  />
                </div>
                <div>
                  <label className="font-medium text-[var(--label-2)]">Address</label>
                  <input
                    value={formAddress}
                    onChange={(e) => setFormAddress(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3"
                  />
                </div>
                <div>
                  <label className="font-medium text-[var(--label-2)]">City</label>
                  <input
                    value={formCity}
                    onChange={(e) => setFormCity(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3"
                  />
                </div>
                <div>
                  <label className="font-medium text-[var(--label-2)]">Operational Status</label>
                  <select
                    value={formOpStatus}
                    onChange={(e) => setFormOpStatus(e.target.value as typeof formOpStatus)}
                    className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3"
                  >
                    <option value="open">Open</option>
                    <option value="busy">Busy</option>
                    <option value="paused">Paused</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-medium text-[var(--label-2)]">VAT (%)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="50"
                      value={formTaxPct}
                      onChange={(e) => setFormTaxPct(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3 font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-medium text-[var(--label-2)]">Service (%)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="30"
                      value={formServicePct}
                      onChange={(e) => setFormServicePct(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3 font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-4 border-t border-[var(--separator)] pt-3">
                <label className="inline-flex items-center gap-2 font-medium text-[var(--label)]">
                  <input type="checkbox" checked={formAllowCash} onChange={(e) => setFormAllowCash(e.target.checked)} />
                  Allow Cash
                </label>
                <label className="inline-flex items-center gap-2 font-medium text-[var(--label)]">
                  <input type="checkbox" checked={formAllowOnline} onChange={(e) => setFormAllowOnline(e.target.checked)} />
                  Allow Online
                </label>
                <label className="inline-flex items-center gap-2 font-medium text-[var(--label)]">
                  <input type="checkbox" checked={formAllowPayAfter} onChange={(e) => setFormAllowPayAfter(e.target.checked)} />
                  Allow Pay-After-Meal
                </label>
                <label className="inline-flex items-center gap-2 font-medium text-[var(--label)]">
                  <input
                    type="checkbox"
                    checked={formSuspendedVisible}
                    onChange={(e) => setFormSuspendedVisible(e.target.checked)}
                  />
                  Menu Visible When Suspended
                </label>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[38px] rounded-xl bg-[var(--accent-fill)] px-4 text-xs font-semibold text-white hover:brightness-105"
                >
                  Save Tenant Settings
                </button>
              </div>
            </form>
          )}
        </div>
      ) : null}
    </Modal>
  );
}
