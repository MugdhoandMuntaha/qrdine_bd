'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  LayoutGrid,
  List,
  Search,
  RefreshCw,
  Plus,
  Loader2,
  AlertCircle,
  MapPin,
  Mail,
  Phone,
  Store,
  Eye,
  Ban,
  CheckCircle2,
  Building2,
  ArrowRight,
} from 'lucide-react';
import { APP_URLS } from '@qrdine/ui/urls';
import { useLiveSync } from '@qrdine/ui/useLiveSync';

interface DirectoryRestaurant {
  id: string;
  slug: string;
  name: string;
  legal_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  currency: string | null;
  timezone: string;
  onboarding_status: string;
  operational_status: string;
  manual_approval_mode: boolean;
  logo_url: string | null;
  banner_url: string | null;
  created_at: string;
  updated_at: string;
  theme_preset: string | null;
  admin_theme_preset: string | null;
  default_serving_mode: string | null;
  allow_cash_payment: boolean | null;
  allow_online_payment: boolean | null;
  allow_pay_after_meal: boolean | null;
  plan_code: string | null;
  plan_name: string | null;
  subscription_status: string | null;
  billing_cycle: string | null;
  is_comp: boolean | null;
  current_period_end: string | null;
  owner_name: string | null;
  owner_email: string | null;
  owner_phone: string | null;
  order_count: number;
  gross_revenue_poisha: number | string;
  table_count: number;
  menu_item_count: number;
  branch_count: number;
  staff_count: number;
}

interface DirectoryCounts {
  total: number;
  approved: number;
  pending_verification: number;
  suspended: number;
  rejected: number;
}

const VIEW_STORAGE_KEY = 'qrdine-super-all-restaurants-view';

const AVATAR_TONES = [
  'bg-[#ecfabd] text-[#485616]',
  'bg-[#fcebd4] text-[#79572a]',
  'bg-[#eaefe5] text-[#32580f]',
  'bg-[#e4f2f7] text-[#1b6582]',
];

function fmtBdt(poisha: number | string) {
  return '৳' + (Number(poisha || 0) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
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

function fmtPreset(value: string | null | undefined) {
  if (!value) return 'Default';
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function statusPill(status: string): { cls: string; dot: string } {
  const s = status.toLowerCase();
  if (['approved', 'open', 'active', 'paid'].includes(s)) {
    return { cls: 'hm-pill hm-pill-ok', dot: 'var(--hm-ok-dot)' };
  }
  if (['pending_verification', 'busy', 'trial', 'grace'].includes(s)) {
    return { cls: 'hm-pill hm-pill-warn', dot: 'var(--hm-warn-dot)' };
  }
  if (['suspended', 'rejected', 'paused', 'past_due'].includes(s)) {
    return { cls: 'hm-pill hm-pill-danger', dot: 'var(--hm-danger-dot)' };
  }
  return { cls: 'hm-pill hm-pill-info', dot: 'var(--hm-info-dot)' };
}

export function AllRestaurantsTab({
  onSelectRestaurant,
  onOpenCreate,
  onTenantAction,
  refreshNonce,
}: {
  onSelectRestaurant: (restaurantId: string) => void;
  onOpenCreate: () => void;
  onTenantAction: (
    restaurantId: string,
    action: 'approve' | 'reject' | 'suspend' | 'unsuspend'
  ) => Promise<void>;
  refreshNonce: number;
}) {
  const [restaurants, setRestaurants] = useState<DirectoryRestaurant[]>([]);
  const [counts, setCounts] = useState<DirectoryCounts>({
    total: 0,
    approved: 0,
    pending_verification: 0,
    suspended: 0,
    rejected: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
      if (saved === 'grid' || saved === 'list') {
        setViewMode(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  function updateViewMode(next: 'grid' | 'list') {
    setViewMode(next);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }

  const loadDirectory = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await fetch('/api/super-admin/restaurants', {
        credentials: 'include',
        cache: 'no-store',
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error || 'Could not load restaurants directory.');
        return;
      }
      setRestaurants(Array.isArray(d.restaurants) ? d.restaurants : []);
      if (d.counts) setCounts(d.counts);
      setError('');
    } catch {
      setError('Network error while loading restaurants.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDirectory(false);
  }, [loadDirectory, refreshNonce]);

  useLiveSync({
    onSync: () => loadDirectory(false),
    intervalMs: 8000,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return restaurants.filter((r) => {
      if (statusFilter && r.onboarding_status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        (r.legal_name ?? '').toLowerCase().includes(q) ||
        r.slug.toLowerCase().includes(q) ||
        (r.city ?? '').toLowerCase().includes(q) ||
        (r.address ?? '').toLowerCase().includes(q) ||
        (r.email ?? '').toLowerCase().includes(q) ||
        (r.phone ?? '').toLowerCase().includes(q) ||
        (r.owner_name ?? '').toLowerCase().includes(q) ||
        (r.owner_email ?? '').toLowerCase().includes(q)
      );
    });
  }, [restaurants, search, statusFilter]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-[var(--hm-brand)]" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="flex items-center gap-2 rounded-[14px] border border-[var(--hm-danger-text)]/25 bg-[var(--hm-danger-soft)] px-4 py-3 text-[13px] font-medium text-[var(--hm-danger-text)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Toolbar: Search, View Toggle, Refresh & Create */}
      <div className="hm-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
          <div className="relative w-full max-w-[360px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hm-muted)]"
              strokeWidth={1.85}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, slug, city, owner, email, phone…"
              className="hm-field !h-10 w-full pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Grid / List View Switcher */}
            <div role="group" aria-label="View mode" className="hm-seg">
              <button
                type="button"
                aria-pressed={viewMode === 'grid'}
                onClick={() => updateViewMode('grid')}
                className="hm-seg-btn inline-flex items-center gap-1.5"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Grid</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                onClick={() => updateViewMode('list')}
                className="hm-seg-btn inline-flex items-center gap-1.5"
              >
                <List className="h-3.5 w-3.5" />
                <span>List</span>
              </button>
            </div>

            <button
              type="button"
              disabled={refreshing}
              onClick={() => void loadDirectory(true)}
              className="hm-btn-ghost !h-9 !px-3"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <button
              type="button"
              onClick={onOpenCreate}
              className="hm-btn-brand !h-9 !px-3.5 !text-[12.5px]"
            >
              <Plus className="h-3.5 w-3.5" />
              New Restaurant
            </button>
          </div>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex gap-5 overflow-x-auto border-b border-[var(--hm-line-soft)] px-5">
          {([
            { v: '', l: 'All', cnt: counts.total },
            { v: 'approved', l: 'Approved', cnt: counts.approved },
            { v: 'pending_verification', l: 'Pending', cnt: counts.pending_verification },
            { v: 'suspended', l: 'Suspended', cnt: counts.suspended },
            { v: 'rejected', l: 'Rejected', cnt: counts.rejected },
          ] as const).map((f) => {
            const active = statusFilter === f.v;
            return (
              <button
                key={f.v || 'all'}
                type="button"
                onClick={() => setStatusFilter(f.v)}
                className={`flex shrink-0 items-center gap-1.5 border-b-2 pb-2.5 text-[13px] transition ${
                  active
                    ? 'border-[var(--hm-ink)] font-semibold text-[var(--hm-ink)]'
                    : 'border-transparent font-medium text-[var(--hm-muted)] hover:text-[var(--hm-ink)]'
                }`}
              >
                <span>{f.l}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                    active ? 'bg-[#c8f03c] text-[#16181d]' : 'bg-[var(--hm-surface-2)] text-[var(--hm-muted)]'
                  }`}
                >
                  {f.cnt}
                </span>
              </button>
            );
          })}
        </div>

        <div className="p-4 sm:p-5">
          {filtered.length === 0 ? (
            <div className="py-16 text-center">
              <Building2 className="mx-auto h-8 w-8 text-[var(--hm-muted)]" strokeWidth={1.6} />
              <p className="mt-2.5 text-[15px] font-semibold text-[var(--hm-ink)]">
                No matching restaurants
              </p>
              <p className="mt-1 text-[13px] text-[var(--hm-muted)]">
                Try clearing your search or switching the status filter above.
              </p>
            </div>
          ) : viewMode === 'grid' ? (
            /* GRID VIEW */
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((r, idx) => {
                const ob = statusPill(r.onboarding_status);
                const op = statusPill(r.operational_status);
                const location = [r.address, r.city, r.country || 'BD'].filter(Boolean).join(', ');

                return (
                  <article
                    key={r.id}
                    onClick={() => onSelectRestaurant(r.id)}
                    title="Click to view full restaurant description and details"
                    className="hm-card group flex cursor-pointer flex-col overflow-hidden transition hover:border-[var(--hm-brand)]"
                  >
                    {/* Header Band / Banner */}
                    <div className="relative h-20 w-full overflow-hidden border-b border-[var(--hm-line-soft)] bg-[var(--hm-surface-2)]">
                      {r.banner_url ? (
                        <img
                          src={r.banner_url}
                          alt={`${r.name} banner`}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="h-full w-full bg-gradient-to-br from-[#16181d] via-[#23262e] to-[#2e3819]" />
                      )}
                      <div className="absolute left-3 right-3 top-2.5 flex items-center justify-between gap-2">
                        <span className={ob.cls}>
                          <span className="hm-pill-dot" style={{ background: ob.dot }} />
                          <span className="capitalize">{r.onboarding_status.replace('_', ' ')}</span>
                        </span>
                        <span className="rounded-full bg-[#16181d]/80 px-2.5 py-0.5 text-[10.5px] font-semibold text-white backdrop-blur-sm">
                          {r.plan_name || 'No plan'}
                        </span>
                      </div>
                    </div>

                    {/* Body */}
                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <div className="flex items-start gap-3">
                          {r.logo_url ? (
                            <img
                              src={r.logo_url}
                              alt={r.name}
                              className="-mt-9 h-12 w-12 shrink-0 rounded-[12px] border-2 border-[var(--hm-surface)] bg-[var(--hm-surface)] object-cover shadow-sm"
                            />
                          ) : (
                            <span
                              className={`-mt-9 flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] border-2 border-[var(--hm-surface)] text-[14px] font-bold shadow-sm ${
                                AVATAR_TONES[idx % AVATAR_TONES.length]
                              }`}
                            >
                              {getInitials(r.name)}
                            </span>
                          )}
                          <div className="min-w-0 flex-1 pt-0.5">
                            <h3 className="truncate text-[15px] font-semibold text-[var(--hm-ink)]">
                              {r.name}
                            </h3>
                            <p className="truncate text-[11.5px] text-[var(--hm-muted)]">
                              /{r.slug}
                              {r.legal_name ? ` · ${r.legal_name}` : ''}
                            </p>
                          </div>
                          <span className={`${op.cls} shrink-0`}>
                            <span className="hm-pill-dot" style={{ background: op.dot }} />
                            <span className="capitalize">{r.operational_status}</span>
                          </span>
                        </div>

                        {/* Contact & Location Description */}
                        <div className="mt-3 space-y-1.5 text-[12px] text-[var(--hm-muted)]">
                          <p className="flex items-start gap-1.5">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-75" />
                            <span className="line-clamp-1">{location || 'Address not set'}</span>
                          </p>
                          <p className="flex items-center gap-1.5 truncate">
                            <Mail className="h-3.5 w-3.5 shrink-0 opacity-75" />
                            <span className="truncate">
                              {r.owner_name ? `${r.owner_name} · ` : ''}
                              {r.email || r.owner_email || 'No email'}
                            </span>
                          </p>
                          {r.phone && (
                            <p className="flex items-center gap-1.5 font-mono text-[11.5px]">
                              <Phone className="h-3.5 w-3.5 shrink-0 opacity-75" />
                              <span>{r.phone}</span>
                            </p>
                          )}
                        </div>

                        {/* 4-Stat Footprint Grid */}
                        <div className="mt-3.5 grid grid-cols-2 gap-2 rounded-[12px] bg-[var(--hm-surface-2)]/70 p-2.5 text-[12px]">
                          <div>
                            <p className="text-[10.5px] uppercase tracking-[0.04em] text-[var(--hm-muted)]">Orders</p>
                            <p className="font-mono font-semibold tabular-nums text-[var(--hm-ink)]">
                              {r.order_count}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10.5px] uppercase tracking-[0.04em] text-[var(--hm-muted)]">Revenue</p>
                            <p className="font-mono font-semibold tabular-nums text-[var(--hm-ink)]">
                              {fmtBdt(r.gross_revenue_poisha)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10.5px] uppercase tracking-[0.04em] text-[var(--hm-muted)]">Menu Items</p>
                            <p className="font-mono font-semibold tabular-nums text-[var(--hm-ink)]">
                              {r.menu_item_count}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10.5px] uppercase tracking-[0.04em] text-[var(--hm-muted)]">Tables / Br.</p>
                            <p className="font-mono font-semibold tabular-nums text-[var(--hm-ink)]">
                              {r.table_count}t · {r.branch_count}b
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Card Footer */}
                      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hm-line-soft)] pt-3">
                        <div className="min-w-0">
                          <p className="text-[11px] text-[var(--hm-muted)]">
                            Joined {new Date(r.created_at).toLocaleDateString()}
                          </p>
                          <p className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--hm-brand-text)]">
                            View full details
                            <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" />
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <a
                            href={`${APP_URLS.customer}/r/${r.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            className="hm-icon-btn !h-8 !w-8"
                            title="Preview live customer menu"
                          >
                            <Store className="h-3.5 w-3.5" />
                          </a>
                          {r.onboarding_status === 'pending_verification' && (
                            <button
                              type="button"
                              onClick={() => void onTenantAction(r.id, 'approve')}
                              className="hm-btn-lime-soft !h-8 !px-2.5 !text-[11.5px]"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Approve
                            </button>
                          )}
                          {r.onboarding_status === 'approved' && (
                            <button
                              type="button"
                              onClick={() => void onTenantAction(r.id, 'suspend')}
                              className="inline-flex h-8 items-center gap-1 rounded-[10px] border border-[var(--hm-danger-text)]/25 bg-[var(--hm-danger-soft)] px-2.5 text-[11.5px] font-semibold text-[var(--hm-danger-text)] transition hover:opacity-90"
                            >
                              <Ban className="h-3 w-3" />
                              Suspend
                            </button>
                          )}
                          {(r.onboarding_status === 'suspended' || r.onboarding_status === 'rejected') && (
                            <button
                              type="button"
                              onClick={() => void onTenantAction(r.id, 'unsuspend')}
                              className="hm-btn-brand !h-8 !px-2.5 !text-[11.5px]"
                            >
                              Unsuspend
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            /* LIST VIEW */
            <div className="overflow-x-auto">
              <table className="hm-table">
                <thead>
                  <tr>
                    <th>Restaurant</th>
                    <th>Owner &amp; Contact</th>
                    <th>Status</th>
                    <th>Plan &amp; Theme</th>
                    <th>Footprint &amp; Sales</th>
                    <th>Registered</th>
                    <th className="!text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r, idx) => {
                    const ob = statusPill(r.onboarding_status);
                    const op = statusPill(r.operational_status);
                    return (
                      <tr
                        key={r.id}
                        onClick={() => onSelectRestaurant(r.id)}
                        title="Click to view full restaurant description and details"
                        className="cursor-pointer transition hover:bg-[var(--hm-surface-2)]/70"
                      >
                        <td>
                          <div className="flex items-center gap-2.5">
                            {r.logo_url ? (
                              <img
                                src={r.logo_url}
                                alt={r.name}
                                className="h-9 w-9 shrink-0 rounded-full border border-[var(--hm-line-soft)] object-cover"
                              />
                            ) : (
                              <span
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11.5px] font-bold ${
                                  AVATAR_TONES[idx % AVATAR_TONES.length]
                                }`}
                              >
                                {getInitials(r.name)}
                              </span>
                            )}
                            <div className="min-w-0 leading-tight">
                              <p className="truncate font-semibold text-[var(--hm-ink)]">{r.name}</p>
                              <p className="truncate text-[11.5px] text-[var(--hm-muted)]">
                                /{r.slug} · {r.city || 'BD'}
                              </p>
                              {r.address && (
                                <p className="max-w-[220px] truncate text-[11px] text-[var(--hm-muted)]">
                                  {r.address}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="leading-tight">
                          <p className="font-medium text-[var(--hm-ink)]">{r.owner_name || '—'}</p>
                          <p className="max-w-[200px] truncate text-[11.5px] text-[var(--hm-muted)]">
                            {r.email || r.owner_email || '—'}
                          </p>
                          {r.phone && (
                            <p className="font-mono text-[11px] text-[var(--hm-muted)]">{r.phone}</p>
                          )}
                        </td>
                        <td>
                          <div className="flex flex-wrap gap-1.5">
                            <span className={ob.cls}>
                              <span className="hm-pill-dot" style={{ background: ob.dot }} />
                              <span className="capitalize">{r.onboarding_status.replace('_', ' ')}</span>
                            </span>
                            <span className={op.cls}>
                              <span className="hm-pill-dot" style={{ background: op.dot }} />
                              <span className="capitalize">{r.operational_status}</span>
                            </span>
                          </div>
                        </td>
                        <td className="leading-tight">
                          <p className="font-medium text-[var(--hm-ink)]">{r.plan_name || 'None'}</p>
                          <p className="text-[11px] capitalize text-[var(--hm-muted)]">
                            {r.subscription_status || 'inactive'}
                            {r.is_comp ? ' · comp' : ''}
                          </p>
                          <p className="text-[11px] text-[var(--hm-muted)]">
                            {fmtPreset(r.theme_preset)}
                          </p>
                        </td>
                        <td className="leading-tight">
                          <p className="font-mono text-[12px] font-semibold tabular-nums text-[var(--hm-ink)]">
                            {fmtBdt(r.gross_revenue_poisha)} · {r.order_count} ord
                          </p>
                          <p className="font-mono text-[11px] tabular-nums text-[var(--hm-muted)]">
                            {r.menu_item_count}m · {r.table_count}t · {r.staff_count}s · {r.branch_count}b
                          </p>
                        </td>
                        <td className="whitespace-nowrap text-[12px] tabular-nums text-[var(--hm-muted)]">
                          {new Date(r.created_at).toLocaleDateString()}
                        </td>
                        <td>
                          <div
                            className="flex flex-wrap justify-end gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => onSelectRestaurant(r.id)}
                              className="hm-btn-ghost !h-8 !px-2.5 !text-[12px]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Details
                            </button>
                            <a
                              href={`${APP_URLS.customer}/r/${r.slug}`}
                              target="_blank"
                              rel="noreferrer"
                              className="hm-icon-btn !h-8 !w-8"
                              title="Preview live menu"
                            >
                              <Store className="h-3.5 w-3.5" />
                            </a>
                            {r.onboarding_status === 'pending_verification' && (
                              <button
                                type="button"
                                onClick={() => void onTenantAction(r.id, 'approve')}
                                className="hm-btn-lime-soft !h-8 !px-2.5 !text-[12px]"
                              >
                                Approve
                              </button>
                            )}
                            {r.onboarding_status === 'approved' && (
                              <button
                                type="button"
                                onClick={() => void onTenantAction(r.id, 'suspend')}
                                className="inline-flex h-8 items-center gap-1 rounded-[10px] border border-[var(--hm-danger-text)]/25 bg-[var(--hm-danger-soft)] px-2.5 text-[12px] font-semibold text-[var(--hm-danger-text)] transition hover:opacity-90"
                              >
                                <Ban className="h-3 w-3" />
                                Suspend
                              </button>
                            )}
                            {(r.onboarding_status === 'suspended' || r.onboarding_status === 'rejected') && (
                              <button
                                type="button"
                                onClick={() => void onTenantAction(r.id, 'unsuspend')}
                                className="hm-btn-brand !h-8 !px-2.5 !text-[12px]"
                              >
                                Unsuspend
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hm-line-soft)] px-5 py-3 text-[12.5px] text-[var(--hm-muted)]">
          <span>
            Showing {filtered.length} of {counts.total} registered restaurants
          </span>
          <span>Click any restaurant to view its full profile, owner, plan &amp; activity</span>
        </div>
      </div>
    </div>
  );
}
