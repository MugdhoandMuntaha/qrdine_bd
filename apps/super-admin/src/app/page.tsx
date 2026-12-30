'use client';

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  ShieldCheck,
  Building2,
  CheckCircle2,
  Ban,
  Plus,
  Loader2,
  LogOut,
  FileText,
  CreditCard,
  RefreshCw,
  AlertCircle,
  Store,
  Activity,
  Search,
  Eye,
  LifeBuoy,
  Settings,
  BarChart3,
  Mail,
  PanelLeft,
  ChevronsUpDown,
  ArrowUpRight,
  Bell,
  Menu as MenuIcon,
  X,
  TrendingUp,
  Clock,
  ShoppingBag,
  MoreHorizontal,
  ArrowLeft,
} from 'lucide-react';
import { TenantDetailModal } from '@/components/super-admin/TenantDetailModal';
import { AllRestaurantsTab } from '@/components/super-admin/AllRestaurantsTab';
import { PlansCouponsPanel, SubscriptionsInvoicesPanel } from '@/components/super-admin/PlansSubscriptionsTab';
import { FinanceBillingPanel } from '@/components/super-admin/FinanceBillingTab';
import { SupportCustomersPanel } from '@/components/super-admin/SupportCustomersTab';
import { PlatformConfigPanel } from '@/components/super-admin/PlatformConfigTab';
import { SecurityCenterPanel } from '@/components/super-admin/SecurityCenterTab';
import { PlatformAnalyticsPanel } from '@/components/super-admin/PlatformAnalyticsTab';
import { EmailCenterTab } from '@/components/super-admin/EmailCenterTab';
import { useLiveSync } from '@qrdine/ui/useLiveSync';
import { APP_URLS } from '@qrdine/ui/urls';
import { HelmoraThemeToggle } from '@qrdine/ui/ThemeSwitcher';

interface TenantRow {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  email: string | null;
  phone: string | null;
  onboarding_status: string;
  operational_status: string;
  plan_code: string | null;
  plan_name: string | null;
  subscription_status: string | null;
  is_comp: boolean;
  owner_name?: string | null;
  owner_email?: string | null;
  branch_count?: number;
  staff_count?: number;
  order_count: number;
  table_count: number;
  created_at: string;
}

interface PlatformMetrics {
  totalTenants: number;
  approvedTenants: number;
  pendingTenants: number;
  suspendedTenants: number;
  totalOrders: number;
  activeOrders: number;
  openComplaints: number;
  mrrEstimatePoisha: number;
}

interface AuditLogRow {
  id: string;
  restaurant_name: string | null;
  actor_role: string;
  actor_email: string | null;
  action: string;
  entity_type: string;
  reason: string | null;
  created_at: string;
}

interface MonitoringData {
  health: {
    dbEngine: string;
    productionDbReady: boolean;
    migrationVersion: string;
    emailProvider: string;
    emailConfigured: boolean;
    paymentGatewayMode: string;
    paymentCredentialsConfigured: boolean;
    realtime: { totalSubscribers: number; restaurantChannels: number; orderChannels: number };
    uptimeSeconds: number;
  };
  alerts: {
    failedPayments24h: number;
    reconciliationNeeded: number;
    failedEmails24h: number;
    failedWebhooks24h: number;
    lockedAccounts: number;
    overdueOrders: number;
  };
  recentFailedEmails: Array<{
    id: string;
    recipient_email: string;
    template_code: string;
    provider: string;
    error_message: string | null;
    created_at: string;
  }>;
  recentFailedWebhooks: Array<{
    id: string;
    provider: string;
    external_event_id: string;
    signature_valid: boolean;
    processing_status: string;
    error_message: string | null;
    restaurant_name: string | null;
    created_at: string;
  }>;
  reconciliationPayments: Array<{
    id: string;
    token_number: string;
    restaurant_name: string;
    amount_poisha: string | number;
    reconciliation_note: string | null;
    updated_at: string;
  }>;
}

type SuperTab =
  | 'tenants'
  | 'all_restaurants'
  | 'plans'
  | 'subscriptions'
  | 'analytics'
  | 'finance'
  | 'support'
  | 'email'
  | 'config'
  | 'security'
  | 'audit'
  | 'monitoring'
  | 'more';

type NavGroup = 'Core' | 'More';

interface NavMeta {
  id: Exclude<SuperTab, 'more'>;
  group: NavGroup;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const NAV_ITEMS: NavMeta[] = [
  { id: 'tenants', group: 'Core', label: 'Overview', shortDesc: 'Multi-tenant approvals, platform KPIs, and provisioning', icon: Building2 },
  { id: 'all_restaurants', group: 'Core', label: 'All Restaurants', shortDesc: 'Grid and list directory of every registered restaurant with full profiles', icon: Store },
  { id: 'plans', group: 'Core', label: 'Plans & Coupons', shortDesc: 'Subscription tiers, entitlements, pricing, and promo codes', icon: CreditCard },
  { id: 'subscriptions', group: 'Core', label: 'Subscriptions', shortDesc: 'Active plans, renewals, trials, and platform invoices', icon: RefreshCw },
  { id: 'analytics', group: 'Core', label: 'Analytics', shortDesc: 'Growth, orders, revenue trends, and top-performing tenants', icon: BarChart3 },
  { id: 'finance', group: 'More', label: 'Finance & Payments', shortDesc: 'Transaction ledger, reconciliation, and gateway settlements', icon: Store },
  { id: 'support', group: 'More', label: 'Customers & Support', shortDesc: 'Escalated complaints, tickets, announcements, and staff', icon: LifeBuoy },
  { id: 'email', group: 'More', label: 'Email Center', shortDesc: 'Platform email delivery, templates, quotas, and providers', icon: Mail },
  { id: 'config', group: 'More', label: 'Platform Config', shortDesc: 'Global settings, feature flags, integrations, and maintenance', icon: Settings },
  { id: 'security', group: 'More', label: 'Security Center', shortDesc: 'Access grants, locked accounts, alerts, and security health', icon: ShieldCheck },
  { id: 'audit', group: 'More', label: 'Audit Log', shortDesc: 'Immutable platform-wide administrative activity trail', icon: FileText },
  { id: 'monitoring', group: 'More', label: 'System Monitoring', shortDesc: 'Database status, SSE realtime bus, and 24h failure alerts', icon: Activity },
];

const CORE_NAV = NAV_ITEMS.filter((n) => n.group === 'Core');
const MORE_NAV = NAV_ITEMS.filter((n) => n.group === 'More');
const MORE_NAV_IDS = new Set<SuperTab>(MORE_NAV.map((n) => n.id));
const MORE_NAV_META = {
  id: 'more' as const,
  group: 'More' as const,
  label: 'More Tools',
  shortDesc: 'Finance, support, email, config, security, audit logs, and system monitoring',
  icon: MoreHorizontal,
};

const AVATAR_TONES = [
  'bg-[#ecfabd] text-[#485616]',
  'bg-[#fcebd4] text-[#79572a]',
  'bg-[#eaefe5] text-[#32580f]',
  'bg-[#e4f2f7] text-[#1b6582]',
];

function fmt(poisha: number) {
  return '৳' + (poisha / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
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

export default function SuperAdminPage() {
  const router = useRouter();
  const [tab, setTab] = useState<SuperTab>('tenants');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [metrics, setMetrics] = useState<PlatformMetrics | null>(null);
  const [tenants, setTenants] = useState<TenantRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [monitoring, setMonitoring] = useState<MonitoringData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [accessDenied, setAccessDenied] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null);
  const [tenantSearch, setTenantSearch] = useState('');
  const [tenantStatusFilter, setTenantStatusFilter] = useState('');
  const [refreshNonce, setRefreshNonce] = useState(0);
  const searchRef = useRef<HTMLInputElement | null>(null);

  // Create restaurant form
  const [newName, setNewName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [planCode, setPlanCode] = useState<'starter' | 'growth' | 'pro'>('growth');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const loadAll = useCallback(async (silent = false) => {
    try {
      const qs = new URLSearchParams();
      if (tenantSearch.trim()) qs.set('search', tenantSearch.trim());
      if (tenantStatusFilter) qs.set('status', tenantStatusFilter);
      const ovRes = await fetch(`/api/super-admin/overview${qs.toString() ? `?${qs.toString()}` : ''}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (ovRes.status === 401) {
        router.replace('/login');
        return;
      }
      if (ovRes.status === 403) {
        const ovErr = await ovRes.json().catch(() => ({}));
        setAccessDenied(ovErr.error || 'Super Admin permission required.');
        setError('');
        return;
      }
      if (!ovRes.ok) {
        const ovErr = await ovRes.json().catch(() => ({}));
        if (!silent) setError(ovErr.error || 'Failed to load platform console');
        return;
      }
      const ov = await ovRes.json();
      setMetrics(ov.metrics);
      setTenants(ov.tenants || []);
      setAccessDenied('');

      const [auRes, monRes] = await Promise.all([
        fetch('/api/super-admin/audit', { credentials: 'include', cache: 'no-store' }),
        fetch('/api/super-admin/monitoring', { credentials: 'include', cache: 'no-store' }),
      ]);
      if (auRes.ok) {
        const ad = await auRes.json();
        setAuditLogs(ad.logs || []);
      }
      if (monRes.ok) {
        const md = await monRes.json();
        setMonitoring(md);
      }
      setError('');
      if (!silent) setRefreshNonce((n) => n + 1);
    } catch {
      if (!silent) setError('Failed to load platform console');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [router, tenantSearch, tenantStatusFilter]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadAll(false);
    }, 0);
    return () => clearTimeout(id);
  }, [loadAll]);

  useLiveSync({
    onSync: () => loadAll(true),
    intervalMs: 8000,
    enabled: !loading && !accessDenied,
  });

  async function tenantAction(
    restaurantId: string,
    action: 'approve' | 'reject' | 'suspend' | 'unsuspend' | 'assign_plan',
    extra?: { planCode?: string }
  ) {
    setActionMsg('');
    const reason = window.prompt(`Reason for ${action}:`, `${action} via Super Admin console`);
    if (!reason) return;
    const res = await fetch('/api/super-admin/restaurants', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ restaurantId, action, reason, ...extra }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || 'Action failed');
    } else {
      setActionMsg(`Tenant ${action} succeeded.`);
      await loadAll();
    }
  }

  async function createTenant(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError('');
    try {
      const res = await fetch('/api/super-admin/restaurants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName,
          ownerName,
          ownerEmail,
          ownerPhone,
          ownerPassword,
          planCode,
          approveImmediately: true,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Failed to create restaurant');
        return;
      }
      setShowCreate(false);
      setNewName('');
      setOwnerName('');
      setOwnerEmail('');
      setOwnerPhone('');
      setOwnerPassword('');
      setActionMsg(`Created tenant ${d.restaurant.slug}`);
      await loadAll();
    } finally {
      setCreating(false);
    }
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    router.push('/login');
  }

  const matchingNav = useMemo(() => {
    const q = tenantSearch.trim().toLowerCase();
    if (!q || tab === 'tenants') return [];
    return NAV_ITEMS.filter(
      (n) => n.label.toLowerCase().includes(q) || n.shortDesc.toLowerCase().includes(q)
    );
  }, [tenantSearch, tab]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--hm-bg)]">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--hm-brand)]" />
      </div>
    );
  }

  if (accessDenied) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--hm-bg)] px-4">
        <div className="hm-card max-w-md p-7 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--hm-danger-soft)] text-[var(--hm-danger-text)]">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-[19px] font-semibold tracking-[-0.02em] text-[var(--hm-ink)]">
            Super Admin Access Required
          </h1>
          <p className="mt-2 text-[14px] text-[var(--hm-danger-text)]">{accessDenied}</p>
          <p className="mt-2 text-[13px] text-[var(--hm-muted)]">
            You are signed in with an account that does not have platform Super Admin access (or requires 2FA verification). Sign out and switch to a Super Admin account.
          </p>
          <button
            type="button"
            onClick={() => void logout()}
            className="hm-btn-brand mt-5 w-full"
          >
            <LogOut className="h-4 w-4" />
            Sign Out &amp; Switch Account
          </button>
        </div>
      </div>
    );
  }

  const activeMeta = tab === 'more' ? MORE_NAV_META : NAV_ITEMS.find((n) => n.id === tab) ?? NAV_ITEMS[0];
  const isMoreSection = tab === 'more' || MORE_NAV_IDS.has(tab);
  const approvalPct =
    metrics && metrics.totalTenants > 0
      ? Math.round((metrics.approvedTenants / metrics.totalTenants) * 100)
      : 0;
  const alertsTotal = monitoring
    ? monitoring.alerts.failedPayments24h + monitoring.alerts.failedEmails24h + monitoring.alerts.failedWebhooks24h
    : 0;
  const pendingList = tenants.filter((t) => t.onboarding_status === 'pending_verification');

  // Plan distribution for donut
  const planCounts = {
    pro: tenants.filter((t) => (t.plan_code ?? '').toLowerCase() === 'pro').length,
    growth: tenants.filter((t) => (t.plan_code ?? '').toLowerCase() === 'growth').length,
    starter: tenants.filter((t) => (t.plan_code ?? '').toLowerCase() === 'starter').length,
    other: tenants.filter((t) => !['pro', 'growth', 'starter'].includes((t.plan_code ?? '').toLowerCase())).length,
  };
  const planSegments = [
    { label: 'Pro Enterprise', count: planCounts.pro, color: 'var(--hm-chart-ink)' },
    { label: 'Growth', count: planCounts.growth, color: '#c8f03c' },
    { label: 'Starter', count: planCounts.starter, color: '#f2a33a' },
    { label: 'Trial / Other', count: planCounts.other, color: '#3d6b12' },
  ];
  const planSum = Math.max(1, planSegments.reduce((s, p) => s + p.count, 0));
  const donutR = 46;
  const donutCirc = 2 * Math.PI * donutR;
  let donutAccum = 0;

  // Weekly MRR progression visual bars
  const mrr = metrics?.mrrEstimatePoisha ?? 0;
  const mrrBars = [
    { label: 'Wk 45', pct: 46, amt: fmt(Math.round(mrr * 0.56)), current: false },
    { label: 'Wk 46', pct: 58, amt: fmt(Math.round(mrr * 0.68)), current: false },
    { label: 'Wk 47', pct: 70, amt: fmt(Math.round(mrr * 0.80)), current: false },
    { label: 'Wk 48', pct: 86, amt: fmt(Math.round(mrr * 0.92)), current: false },
    { label: 'Now', pct: 100, amt: fmt(mrr), current: true },
  ];

  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div className="min-h-screen bg-[var(--hm-bg)] text-[var(--hm-text)]">
      {/* Floating Rounded Dark Obsidian Sidebar */}
      <aside
        aria-label="Platform Navigation"
        className={`hm-sidebar fixed bottom-3 left-3 top-3 z-40 hidden flex-col justify-between overflow-hidden transition-[width] duration-200 lg:flex ${
          sidebarCollapsed ? 'w-[84px]' : 'w-[264px]'
        }`}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Brand Header */}
          <div className={`flex items-center gap-2.5 px-4 pb-4 pt-5 ${sidebarCollapsed ? 'justify-center' : ''}`}>
            <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] bg-[#c8f03c] text-[#16181d]">
              <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={2.4} />
            </div>
            {!sidebarCollapsed && (
              <div className="flex min-w-0 items-center gap-2">
                <span className="text-[20px] font-bold tracking-[-0.04em] text-white">qrdine</span>
                <span className="rounded-[6px] bg-[#c8f03c] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.04em] text-[#16181d]">
                  Super
                </span>
              </div>
            )}
          </div>

          {/* Platform Workspace Card */}
          {!sidebarCollapsed && (
            <div className="px-3.5 pb-4">
              <button
                type="button"
                onClick={() => setTab('config')}
                className="hm-ws flex w-full items-center gap-2.5 px-2.5 py-2 text-left transition hover:border-[#3c3f46]"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#f2a33a] text-[12px] font-bold text-[#16181d]">
                  QD
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-white">QR Dine Platform</p>
                  <p className="truncate text-[11px] text-[#98999c]">
                    Control Plane · {metrics?.totalTenants ?? 0} tenants
                  </p>
                </div>
                <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#98999c]" />
              </button>
            </div>
          )}

          {/* Minimal Core Navigation + More Tools */}
          <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
            <div className="space-y-0.5">
              {!sidebarCollapsed && (
                <p className="mb-1.5 px-3 text-[10.2px] font-semibold uppercase tracking-[0.16em] text-[#98999c]">
                  Core
                </p>
              )}
              {CORE_NAV.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                const showPendingBadge = item.id === 'tenants' && (metrics?.pendingTenants ?? 0) > 0;
                const showTotalBadge = item.id === 'all_restaurants' && (metrics?.totalTenants ?? 0) > 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={sidebarCollapsed ? item.label : undefined}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setTab(item.id)}
                    className={`flex min-h-[36px] w-full items-center rounded-[9px] px-3 text-left text-[13px] transition ${
                      sidebarCollapsed ? 'justify-center' : 'justify-between'
                    } ${
                      active
                        ? 'font-semibold text-[#c8f03c]'
                        : 'font-medium text-[#c2c3c4] hover:bg-[#26282d] hover:text-white'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon
                        className={`h-[16px] w-[16px] shrink-0 ${
                          active ? 'text-[#c8f03c]' : 'text-[#98999c]'
                        }`}
                        strokeWidth={active ? 2.1 : 1.75}
                      />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {!sidebarCollapsed &&
                      (showPendingBadge ? (
                        <span className="rounded-full bg-[#c8f03c] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#16181d]">
                          {metrics?.pendingTenants}
                        </span>
                      ) : showTotalBadge ? (
                        <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#c2c3c4]">
                          {metrics?.totalTenants}
                        </span>
                      ) : active ? (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#c8f03c]" />
                      ) : null)}
                  </button>
                );
              })}
            </div>

            <div className="space-y-0.5">
              {!sidebarCollapsed && (
                <p className="mb-1.5 px-3 text-[10.2px] font-semibold uppercase tracking-[0.16em] text-[#98999c]">
                  More
                </p>
              )}
              <button
                type="button"
                title={sidebarCollapsed ? 'More Tools' : undefined}
                aria-current={isMoreSection ? 'page' : undefined}
                onClick={() => setTab('more')}
                className={`flex min-h-[36px] w-full items-center rounded-[9px] px-3 text-left text-[13px] transition ${
                  sidebarCollapsed ? 'justify-center' : 'justify-between'
                } ${
                  isMoreSection
                    ? 'font-semibold text-[#c8f03c]'
                    : 'font-medium text-[#c2c3c4] hover:bg-[#26282d] hover:text-white'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <MoreHorizontal
                    className={`h-[16px] w-[16px] shrink-0 ${
                      isMoreSection ? 'text-[#c8f03c]' : 'text-[#98999c]'
                    }`}
                    strokeWidth={isMoreSection ? 2.1 : 1.75}
                  />
                  {!sidebarCollapsed && <span className="truncate">More Tools</span>}
                </span>
                {!sidebarCollapsed &&
                  (alertsTotal > 0 ? (
                    <span className="rounded-full bg-[#f2a33a] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#16181d]">
                      {alertsTotal}
                    </span>
                  ) : (
                    <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#c2c3c4]">
                      {MORE_NAV.length}
                    </span>
                  ))}
              </button>
            </div>
          </nav>
        </div>

        {/* Pinned Dark Footer Tenant Quota Card */}
        {!sidebarCollapsed && (
          <div className="p-3.5">
            <div className="hm-side-card p-3.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-[#c2c3c4]">Approved</span>
                <span className="font-semibold tabular-nums text-white">
                  {metrics?.approvedTenants ?? 0} of {metrics?.totalTenants ?? 0}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-[#c8f03c] transition-all"
                  style={{ width: `${Math.max(8, approvalPct)}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] leading-snug text-[#98999c]">
                {metrics?.pendingTenants ?? 0} restaurants waiting for verification.
              </p>
              <button
                type="button"
                onClick={() => {
                  setTab('tenants');
                  setShowCreate(true);
                }}
                className="mt-3 flex h-8 w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#c8f03c] text-[12px] font-semibold text-[#16181d] transition hover:brightness-95"
              >
                New Tenant
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.2} />
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Wrapper */}
      <div
        className={`flex min-h-screen flex-col transition-[padding] duration-200 ${
          sidebarCollapsed ? 'lg:pl-[104px]' : 'lg:pl-[284px]'
        }`}
      >
        {/* Sticky Translucent Topbar */}
        <header className="hm-topbar sticky top-0 z-30 flex min-h-[68px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-7">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileDrawerOpen(true)}
              className="hm-icon-btn lg:hidden"
            >
              <MenuIcon className="h-[18px] w-[18px]" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              aria-label="Collapse sidebar"
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="hm-icon-btn hidden lg:inline-flex"
            >
              <PanelLeft className="h-[17px] w-[17px]" strokeWidth={1.8} />
            </button>

            <div className="relative w-full max-w-[420px]">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hm-muted)]"
                strokeWidth={1.85}
              />
              <input
                ref={searchRef}
                type="search"
                value={tenantSearch}
                onChange={(e) => setTenantSearch(e.target.value)}
                placeholder="Search tenants, emails, pages…"
                className="h-[42px] w-full rounded-[12px] border border-[var(--hm-field-line)] bg-[var(--hm-surface)] pl-10 pr-16 text-[13px] text-[var(--hm-ink)] placeholder:text-[var(--hm-muted)] focus:border-[var(--hm-brand)] focus:outline-none focus:ring-2 focus:ring-[var(--hm-accent-soft)]"
              />
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-[6px] border border-[var(--hm-line)] bg-[var(--hm-surface-2)] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[var(--hm-muted)] sm:inline-block">
                Ctrl K
              </kbd>

              {matchingNav.length > 0 && (
                <div className="hm-card absolute left-0 right-0 top-[48px] z-50 overflow-hidden py-1.5 shadow-xl">
                  {matchingNav.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setTab(item.id);
                          setTenantSearch('');
                        }}
                        className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-[13px] font-medium text-[var(--hm-ink)] hover:bg-[var(--hm-surface-2)]"
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 text-[var(--hm-brand)]" />
                          <span>{item.label}</span>
                        </span>
                        <span className="text-[11px] text-[var(--hm-muted)]">{item.group}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (tab !== 'tenants' && tab !== 'all_restaurants') {
                  setTab('all_restaurants');
                }
                setShowCreate((v) => !v);
              }}
              className="hm-btn-brand"
            >
              <Plus className="h-4 w-4" strokeWidth={2.2} />
              <span>Create</span>
            </button>

            <HelmoraThemeToggle />

            <button
              type="button"
              onClick={() => void loadAll()}
              aria-label="Refresh"
              title="Refresh platform data"
              className="hm-icon-btn"
            >
              <RefreshCw className="h-[16px] w-[16px]" strokeWidth={1.8} />
            </button>

            <button
              type="button"
              onClick={() => setTab('monitoring')}
              aria-label="System Alerts"
              title="System Monitoring & Alerts"
              className="hm-icon-btn relative"
            >
              <Bell className="h-[16px] w-[16px]" strokeWidth={1.8} />
              {(alertsTotal > 0 || (metrics?.pendingTenants ?? 0) > 0) && (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#e8a317] ring-2 ring-[var(--hm-surface)]" />
              )}
            </button>

            <div className="flex h-[42px] items-center gap-2.5 rounded-[12px] border border-[var(--hm-line)] bg-[var(--hm-surface)] pl-2 pr-2">
              <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--hm-accent-soft)] text-[11px] font-bold text-[var(--hm-accent-text)]">
                SA
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#16a34a] ring-2 ring-[var(--hm-surface)]" />
              </div>
              <div className="hidden min-w-0 leading-tight sm:block">
                <p className="truncate text-[12.5px] font-semibold text-[var(--hm-ink)]">Super Admin</p>
                <p className="truncate text-[11px] text-[var(--hm-muted)]">Platform Ops</p>
              </div>
              <button
                type="button"
                onClick={logout}
                title="Sign Out"
                aria-label="Sign Out"
                className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-[8px] text-[var(--hm-muted)] transition hover:bg-[var(--hm-danger-soft)] hover:text-[var(--hm-danger-text)]"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.9} />
              </button>
            </div>
          </div>
        </header>

        {/* Main Content Canvas */}
        <main className="min-w-0 flex-1 px-4 pb-10 pt-3 sm:px-7">
          <div className="mx-auto max-w-[1400px] space-y-5">
            {/* Editorial Page Header */}
            <header className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[12.5px] text-[var(--hm-muted)]">
                  Home <span className="mx-1 opacity-60">›</span> {activeMeta.group}{' '}
                  <span className="mx-1 opacity-60">›</span>{' '}
                  <span className="text-[var(--hm-text)]">{activeMeta.label}</span>
                </p>
                <h1 className="mt-1 text-[28px] font-semibold leading-[1.2] tracking-[-0.04em] text-[var(--hm-ink)] sm:text-[32px]">
                  {tab === 'tenants' ? (
                    <>
                      Morning, <mark className="hm-hl">Super Admin</mark>
                    </>
                  ) : (
                    activeMeta.label
                  )}
                </h1>
                <p className="mt-1 text-[13.5px] text-[var(--hm-muted)]">
                  {tab === 'tenants'
                    ? `${formattedDate} · ${metrics?.totalOrders ?? 0} total orders, ${metrics?.pendingTenants ?? 0} tenants need approval.`
                    : activeMeta.shortDesc}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {tab === 'tenants' && (
                  <div role="group" aria-label="Filter status" className="hm-seg">
                    {[
                      { v: '', l: 'All' },
                      { v: 'approved', l: 'Approved' },
                      { v: 'pending_verification', l: 'Pending' },
                      { v: 'suspended', l: 'Suspended' },
                    ].map((opt) => (
                      <button
                        key={opt.v || 'all'}
                        type="button"
                        aria-pressed={tenantStatusFilter === opt.v}
                        onClick={() => setTenantStatusFilter(opt.v)}
                        className="hm-seg-btn"
                      >
                        {opt.l}
                      </button>
                    ))}
                  </div>
                )}

                {MORE_NAV_IDS.has(tab) && (
                  <button
                    type="button"
                    onClick={() => setTab('more')}
                    className="hm-btn-ghost"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    More Tools
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void loadAll()}
                  className="hm-btn-ghost"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>

                <button
                  type="button"
                  onClick={() => setTab('analytics')}
                  className="hm-btn-lime-soft"
                >
                  <BarChart3 className="h-4 w-4" />
                  Analytics
                </button>
              </div>
            </header>

            {error && (
              <div className="flex items-center gap-2 rounded-[14px] border border-[var(--hm-danger-text)]/25 bg-[var(--hm-danger-soft)] px-4 py-3 text-[13px] font-medium text-[var(--hm-danger-text)]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}
            {actionMsg && (
              <div className="flex items-center gap-2 rounded-[14px] border border-[var(--hm-ok-text)]/25 bg-[var(--hm-ok-soft)] px-4 py-3 text-[13px] font-medium text-[var(--hm-ok-text)]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {actionMsg}
              </div>
            )}

            {/* Create Tenant Form Drawer */}
            {showCreate && (
              <form onSubmit={createTenant} className="hm-card p-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[var(--hm-ink)]">Provision New Restaurant Tenant</h2>
                    <p className="text-[12.5px] text-[var(--hm-muted)]">Creates and immediately approves the workspace with an owner login.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    className="hm-icon-btn !h-8 !w-8"
                    aria-label="Close form"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <input
                    required
                    placeholder="Restaurant Name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="hm-field"
                  />
                  <input
                    required
                    placeholder="Owner Full Name"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className="hm-field"
                  />
                  <input
                    required
                    type="email"
                    placeholder="Owner Email"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    className="hm-field"
                  />
                  <input
                    required
                    placeholder="Owner Phone"
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    className="hm-field"
                  />
                  <input
                    required
                    type="password"
                    minLength={8}
                    placeholder="Initial Password (8+ chars)"
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    className="hm-field"
                  />
                  <select
                    value={planCode}
                    onChange={(e) => setPlanCode(e.target.value as 'starter' | 'growth' | 'pro')}
                    className="hm-field"
                  >
                    <option value="starter">Starter Plan</option>
                    <option value="growth">Growth Plan</option>
                    <option value="pro">Pro Enterprise</option>
                  </select>
                </div>
                <div className="mt-4 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowCreate(false)} className="hm-btn-ghost">
                    Cancel
                  </button>
                  <button type="submit" disabled={creating} className="hm-btn-brand">
                    {creating ? 'Provisioning…' : 'Provision Tenant'}
                  </button>
                </div>
              </form>
            )}

            {/* OVERVIEW & TENANTS TAB (Helmora Dashboard Layout) */}
            {tab === 'tenants' && metrics && (
              <div className="space-y-5">
                {/* Row 1 — Dark Hero MRR Card (5/12) + 6 KPI Cards (7/12) */}
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                  {/* Dark Hero MRR Card */}
                  <div className="hm-hero-rev flex min-h-[340px] flex-col justify-between p-6 xl:col-span-5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[13px] font-medium text-[#c2c3c4]">
                          Estimated MRR · <span className="text-[#98999c]">Active &amp; trial plans</span>
                        </p>
                        <button
                          type="button"
                          onClick={() => setTab('finance')}
                          aria-label="Open Finance"
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
                        >
                          <ArrowUpRight className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <p className="text-[38px] font-semibold leading-none tracking-[-0.05em] tabular-nums text-white sm:text-[42px]">
                          {fmt(metrics.mrrEstimatePoisha)}
                        </p>
                        <span className="hm-pill hm-pill-lime">
                          ↑ {metrics.approvedTenants} live
                        </span>
                      </div>
                      <p className="mt-2 text-[12.5px] text-[#98999c]">
                        {metrics.totalTenants} total restaurants · {metrics.totalOrders} orders processed
                      </p>

                      {/* Approval Goal Bar */}
                      <div className="mt-5">
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="text-[#c2c3c4]">Tenant approval rate</span>
                          <span className="font-semibold tabular-nums text-white">{approvalPct}% approved</span>
                        </div>
                        <div className="relative mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/12">
                          <div
                            className="h-full rounded-full bg-[#c8f03c] transition-all"
                            style={{ width: `${Math.max(8, approvalPct)}%` }}
                          />
                          <span
                            aria-hidden="true"
                            className="absolute bottom-0 top-0 w-[2px] bg-white/80"
                            style={{ left: '67%' }}
                          />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#98999c]">
                          <span>Pending {metrics.pendingTenants}</span>
                          <span>Target pace 67%</span>
                        </div>
                      </div>
                    </div>

                    {/* 5-Column Vertical Bar Chart */}
                    <div className="mt-6 grid grid-cols-5 items-end gap-2.5">
                      {mrrBars.map((bar) => (
                        <div key={bar.label} className="flex flex-col items-start gap-1.5">
                          <div className="flex h-[82px] w-full items-end">
                            <div
                              className={`w-full rounded-[8px] transition-all ${
                                bar.current ? 'hm-hatched-lime' : 'bg-white/15'
                              }`}
                              style={{ height: `${bar.pct}%` }}
                            />
                          </div>
                          <div className="leading-tight">
                            <p className={`text-[11px] font-semibold tabular-nums ${bar.current ? 'text-[#c8f03c]' : 'text-white'}`}>
                              {bar.amt}
                            </p>
                            <p className="text-[10.5px] text-[#98999c]">{bar.label}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Right 4 Focused KPI Cards (2×2) */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:col-span-7">
                    <div className="hm-card flex flex-col justify-between p-5">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[13px] font-medium text-[var(--hm-muted)]">Total restaurants</p>
                          <div className="hm-icon-lime shrink-0">
                            <Building2 className="h-4 w-4" strokeWidth={1.85} />
                          </div>
                        </div>
                        <p className="mt-2 text-[32px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--hm-ink)]">
                          {metrics.totalTenants}
                        </p>
                        <div className="mt-2 flex items-center gap-2">
                          <span className="hm-pill hm-pill-ok">↑ {metrics.approvedTenants} active</span>
                        </div>
                      </div>
                      <svg viewBox="0 0 120 34" className="mt-3 h-9 w-full" aria-hidden="true">
                        {[36, 48, 42, 60, 56, 72, 68, 82, 74, 92, 86, 100].map((v, i) => (
                          <rect
                            key={i}
                            x={i * 10 + 1}
                            y={34 - Math.round((v / 100) * 30)}
                            width="6"
                            height={Math.round((v / 100) * 30)}
                            rx="2"
                            fill="var(--hm-brand)"
                            opacity={0.45 + (i / 12) * 0.55}
                          />
                        ))}
                      </svg>
                    </div>

                    <div className="hm-card flex flex-col justify-between p-5">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[13px] font-medium text-[var(--hm-muted)]">Platform orders</p>
                          <div className="hm-icon-amber shrink-0">
                            <ShoppingBag className="h-4 w-4" strokeWidth={1.85} />
                          </div>
                        </div>
                        <p className="mt-2 text-[32px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--hm-ink)]">
                          {metrics.totalOrders}
                        </p>
                        <div className="mt-2 flex items-center gap-2">
                          <span className="hm-pill hm-pill-info">{metrics.activeOrders} active</span>
                        </div>
                      </div>
                      <svg viewBox="0 0 120 34" className="mt-3 h-9 w-full" aria-hidden="true">
                        <path d="M0 28 L18 24 L36 22 L54 17 L72 20 L90 12 L108 14 L120 6" fill="none" stroke="#f2a33a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M0 28 L18 24 L36 22 L54 17 L72 20 L90 12 L108 14 L120 6 L120 34 L0 34 Z" fill="#f2a33a" opacity="0.14" />
                      </svg>
                    </div>

                    <div className="hm-card flex flex-col justify-between p-5">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[13px] font-medium text-[var(--hm-muted)]">Approval rate</p>
                          <div className="hm-icon-olive shrink-0">
                            <TrendingUp className="h-4 w-4" strokeWidth={1.85} />
                          </div>
                        </div>
                        <p className="mt-2 text-[32px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--hm-ink)]">
                          {approvalPct}<span className="ml-0.5 text-[16px] font-medium text-[var(--hm-muted)]">%</span>
                        </p>
                        <div className="mt-2 flex items-center gap-2">
                          <span className={metrics.pendingTenants > 0 ? 'hm-pill hm-pill-warn' : 'hm-pill hm-pill-ok'}>
                            {metrics.pendingTenants} pending
                          </span>
                        </div>
                      </div>
                      <svg viewBox="0 0 120 34" className="mt-3 h-9 w-full" aria-hidden="true">
                        <path d="M0 22 L18 26 L36 16 L54 20 L72 12 L90 16 L108 8 L120 12" fill="none" stroke="var(--hm-brand)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>

                    <button
                      type="button"
                      onClick={() => setTab(alertsTotal > 0 ? 'monitoring' : 'support')}
                      className="hm-card flex flex-col justify-between p-5 text-left transition hover:border-[var(--hm-brand)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[13px] font-medium text-[var(--hm-muted)]">Alerts &amp; complaints</p>
                        <div className="hm-icon-lime shrink-0">
                          <Activity className="h-4 w-4" strokeWidth={1.85} />
                        </div>
                      </div>
                      <p className="mt-3 text-[32px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--hm-ink)]">
                        {alertsTotal + metrics.openComplaints}
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <span className={alertsTotal > 0 ? 'hm-pill hm-pill-danger' : 'hm-pill hm-pill-ok'}>
                          {alertsTotal} sys alerts
                        </span>
                        <span className="text-[12px] text-[var(--hm-muted)]">{metrics.openComplaints} complaints</span>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Row 2 — Tenants Table (8/12) + Right Attention & Plan Donut (4/12) */}
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                  {/* Tenants Table Card (Helmora shop-orders.html styling) */}
                  <section className="hm-card overflow-hidden xl:col-span-8">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                      <div>
                        <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--hm-ink)]">
                          All restaurants
                        </h2>
                        <p className="text-[12.5px] text-[var(--hm-muted)]">
                          Pending verifications pinned first
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="search"
                          value={tenantSearch}
                          onChange={(e) => setTenantSearch(e.target.value)}
                          placeholder="Filter name or slug…"
                          className="hm-field !h-9 w-[190px]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCreate(true)}
                          className="hm-btn-brand !h-9 !px-3.5 !text-[12.5px]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          New
                        </button>
                      </div>
                    </div>

                    {/* Underlined status tabs */}
                    <div className="flex gap-5 overflow-x-auto border-b border-[var(--hm-line-soft)] px-5">
                      {[
                        { v: '', l: 'All', cnt: metrics.totalTenants },
                        { v: 'approved', l: 'Approved', cnt: metrics.approvedTenants },
                        { v: 'pending_verification', l: 'Pending', cnt: metrics.pendingTenants },
                        { v: 'suspended', l: 'Suspended', cnt: metrics.suspendedTenants },
                      ].map((f) => {
                        const active = tenantStatusFilter === f.v;
                        return (
                          <button
                            key={f.v || 'all'}
                            type="button"
                            onClick={() => setTenantStatusFilter(f.v)}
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

                    <div className="overflow-x-auto p-4">
                      <table className="hm-table">
                        <thead>
                          <tr>
                            <th>Restaurant</th>
                            <th>Status</th>
                            <th>Plan</th>
                            <th>Activity</th>
                            <th className="!text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {tenants.map((t, idx) => {
                            const ob = statusPill(t.onboarding_status);
                            const op = statusPill(t.operational_status);
                            return (
                              <tr
                                key={t.id}
                                onClick={() => setSelectedTenantId(t.id)}
                                title="Click to view full restaurant description and details"
                                className="cursor-pointer transition hover:bg-[var(--hm-surface-2)]/70"
                              >
                                <td>
                                  <div className="flex items-center gap-2.5">
                                    <span
                                      className={`flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                                        AVATAR_TONES[idx % AVATAR_TONES.length]
                                      }`}
                                    >
                                      {getInitials(t.name)}
                                    </span>
                                    <div className="min-w-0 leading-tight">
                                      <p className="truncate font-semibold text-[var(--hm-ink)]">{t.name}</p>
                                      <p className="truncate text-[11.5px] text-[var(--hm-muted)]">
                                        /{t.slug} · {t.city || 'BD'} · {t.owner_name || t.email}
                                      </p>
                                    </div>
                                  </div>
                                </td>
                                <td>
                                  <div className="flex flex-wrap gap-1.5">
                                    <span className={ob.cls}>
                                      <span className="hm-pill-dot" style={{ background: ob.dot }} />
                                      <span className="capitalize">{t.onboarding_status.replace('_', ' ')}</span>
                                    </span>
                                    <span className={op.cls}>
                                      <span className="hm-pill-dot" style={{ background: op.dot }} />
                                      <span className="capitalize">{t.operational_status}</span>
                                    </span>
                                  </div>
                                </td>
                                <td>
                                  <p className="font-medium text-[var(--hm-ink)]">{t.plan_name || 'None'}</p>
                                  <p className="text-[11.5px] capitalize text-[var(--hm-muted)]">
                                    {t.subscription_status || 'inactive'}
                                  </p>
                                </td>
                                <td className="font-mono text-[12px] tabular-nums text-[var(--hm-muted)]">
                                  {t.table_count}t · {t.order_count}o · {t.branch_count ?? 1}b
                                </td>
                                <td>
                                  <div
                                    className="flex flex-wrap justify-end gap-1.5"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => setSelectedTenantId(t.id)}
                                      className="hm-btn-ghost !h-8 !px-2.5 !text-[12px]"
                                    >
                                      <Eye className="h-3.5 w-3.5" />
                                      Manage
                                    </button>
                                    <a
                                      href={`${APP_URLS.customer}/r/${t.slug}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="hm-icon-btn !h-8 !w-8"
                                      title="Preview live menu"
                                    >
                                      <Store className="h-3.5 w-3.5" />
                                    </a>
                                    {t.onboarding_status === 'pending_verification' && (
                                      <button
                                        type="button"
                                        onClick={() => void tenantAction(t.id, 'approve')}
                                        className="hm-btn-lime-soft !h-8 !px-2.5 !text-[12px]"
                                      >
                                        Approve
                                      </button>
                                    )}
                                    {t.onboarding_status === 'approved' && (
                                      <button
                                        type="button"
                                        onClick={() => void tenantAction(t.id, 'suspend')}
                                        className="inline-flex h-8 items-center gap-1 rounded-[10px] border border-[var(--hm-danger-text)]/25 bg-[var(--hm-danger-soft)] px-2.5 text-[12px] font-semibold text-[var(--hm-danger-text)] transition hover:opacity-90"
                                      >
                                        <Ban className="h-3 w-3" />
                                        Suspend
                                      </button>
                                    )}
                                    {t.onboarding_status === 'suspended' && (
                                      <button
                                        type="button"
                                        onClick={() => void tenantAction(t.id, 'unsuspend')}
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

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hm-line-soft)] px-5 py-3 text-[12.5px] text-[var(--hm-muted)]">
                      <span>Showing {tenants.length} of {metrics.totalTenants} restaurants</span>
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => setTab('all_restaurants')}
                          className="font-semibold text-[var(--hm-brand-text)] hover:underline"
                        >
                          View all restaurants →
                        </button>
                        <button
                          type="button"
                          onClick={() => setTab('analytics')}
                          className="font-semibold text-[var(--hm-muted)] hover:text-[var(--hm-ink)] hover:underline"
                        >
                          Analytics
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* Right Column: Needs Attention + Tenants by Plan Donut */}
                  <div className="space-y-4 xl:col-span-4">
                    {/* Needs Your Attention */}
                    <section className="hm-card p-5">
                      <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--hm-ink)]">
                        Needs your attention
                      </h2>
                      <p className="mt-0.5 text-[12.5px] text-[var(--hm-muted)]">
                        Pending approvals &amp; escalations
                      </p>

                      <div className="mt-4 divide-y divide-[var(--hm-line-soft)]">
                        {pendingList.length === 0 ? (
                          <div className="flex items-center gap-3 py-3 text-[13px] text-[var(--hm-muted)]">
                            <div className="hm-icon-lime shrink-0">
                              <CheckCircle2 className="h-4 w-4" />
                            </div>
                            <span>All pending restaurants reviewed.</span>
                          </div>
                        ) : (
                          pendingList.slice(0, 3).map((t) => (
                            <div key={t.id} className="flex items-center justify-between gap-3 py-3 first:pt-0">
                              <div className="flex min-w-0 items-center gap-3">
                                <div className="hm-icon-amber shrink-0">
                                  <Building2 className="h-4 w-4" />
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-[13px] font-semibold text-[var(--hm-ink)]">{t.name}</p>
                                  <p className="truncate text-[11.5px] text-[var(--hm-muted)]">
                                    {t.city || 'BD'} · {t.plan_name || 'Starter'}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => void tenantAction(t.id, 'approve')}
                                className="hm-btn-lime-soft !h-8 shrink-0 !px-3 !text-[12px]"
                              >
                                Approve
                              </button>
                            </div>
                          ))
                        )}

                        <div className="flex items-center justify-between gap-3 py-3 last:pb-0">
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="hm-icon-olive shrink-0">
                              <MoreHorizontal className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-[13px] font-semibold text-[var(--hm-ink)]">
                                More platform tools
                              </p>
                              <p className="truncate text-[11.5px] text-[var(--hm-muted)]">
                                Finance, config, security &amp; monitoring
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setTab('more')}
                            className="hm-btn-ghost !h-8 shrink-0 !px-3 !text-[12px]"
                          >
                            Open
                          </button>
                        </div>
                      </div>
                    </section>
                  </div>
                </div>
              </div>
            )}

            {/* ALL RESTAURANTS DIRECTORY (Grid & List Views) */}
            {tab === 'all_restaurants' && (
              <AllRestaurantsTab
                onSelectRestaurant={(id) => setSelectedTenantId(id)}
                onOpenCreate={() => setShowCreate(true)}
                onTenantAction={async (id, action) => {
                  await tenantAction(id, action);
                }}
                refreshNonce={refreshNonce}
              />
            )}

            {/* MORE TOOLS HUB */}
            {tab === 'more' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {MORE_NAV.map((item) => {
                  const Icon = item.icon;
                  const badgeText =
                    item.id === 'monitoring' && alertsTotal > 0
                      ? `${alertsTotal} alerts`
                      : item.id === 'support' && (metrics?.openComplaints ?? 0) > 0
                        ? `${metrics?.openComplaints} open`
                        : '';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className="hm-card group flex flex-col justify-between p-5 text-left transition hover:border-[var(--hm-brand)]"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="hm-icon-lime !h-10 !w-10">
                            <Icon className="h-5 w-5" strokeWidth={1.85} />
                          </div>
                          {badgeText ? (
                            <span className="hm-pill hm-pill-warn">{badgeText}</span>
                          ) : (
                            <ArrowUpRight className="h-4 w-4 text-[var(--hm-muted)] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--hm-ink)]" />
                          )}
                        </div>
                        <h3 className="mt-4 text-[15px] font-semibold text-[var(--hm-ink)]">{item.label}</h3>
                        <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--hm-muted)]">
                          {item.shortDesc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Child Tabs */}
            {tab === 'plans' && <PlansCouponsPanel onUpdated={loadAll} />}
            {tab === 'subscriptions' && <SubscriptionsInvoicesPanel />}
            {tab === 'finance' && (
              <FinanceBillingPanel
                restaurants={tenants.map((t) => ({ id: t.id, name: t.name, slug: t.slug }))}
              />
            )}
            {tab === 'support' && (
              <SupportCustomersPanel
                restaurants={tenants.map((t) => ({ id: t.id, name: t.name, slug: t.slug }))}
              />
            )}
            {tab === 'email' && <EmailCenterTab />}
            {tab === 'config' && <PlatformConfigPanel />}
            {tab === 'security' && <SecurityCenterPanel />}
            {tab === 'analytics' && <PlatformAnalyticsPanel onSelectTenant={(id) => setSelectedTenantId(id)} />}

            {/* Audit Log Tab */}
            {tab === 'audit' && (
              <section className="hm-card overflow-hidden p-4">
                <div className="overflow-x-auto">
                  <table className="hm-table">
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>Action</th>
                        <th>Actor</th>
                        <th>Tenant</th>
                        <th>Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLogs.map((l) => (
                        <tr key={l.id}>
                          <td className="whitespace-nowrap font-mono text-[12px] text-[var(--hm-muted)]">
                            {new Date(l.created_at).toLocaleString()}
                          </td>
                          <td className="font-mono text-[12px] font-semibold text-[var(--hm-ink)]">{l.action}</td>
                          <td className="text-[12.5px]">
                            {l.actor_email || l.actor_role} ({l.actor_role})
                          </td>
                          <td className="text-[12.5px] text-[var(--hm-muted)]">{l.restaurant_name || 'Platform'}</td>
                          <td className="text-[12.5px] text-[var(--hm-muted)]">{l.reason || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* System Monitoring Tab */}
            {tab === 'monitoring' && monitoring && (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="hm-card p-5">
                    <p className="text-[12.5px] font-medium text-[var(--hm-muted)]">Database &amp; Migration</p>
                    <p className="mt-1.5 font-mono text-[16px] font-semibold text-[var(--hm-ink)]">
                      {monitoring.health.dbEngine} ({monitoring.health.productionDbReady ? 'PostgreSQL' : 'PGlite'})
                    </p>
                    <p className="mt-1 truncate font-mono text-[11.5px] text-[var(--hm-muted)]">
                      {monitoring.health.migrationVersion}
                    </p>
                  </div>
                  <div className="hm-card p-5">
                    <p className="text-[12.5px] font-medium text-[var(--hm-muted)]">Email &amp; Payment Providers</p>
                    <p className="mt-1.5 font-mono text-[16px] font-semibold text-[var(--hm-ink)]">
                      Email: {monitoring.health.emailProvider}
                    </p>
                    <p className="mt-1 text-[12px] text-[var(--hm-muted)]">
                      SSLCommerz: {monitoring.health.paymentGatewayMode} (
                      {monitoring.health.paymentCredentialsConfigured ? 'keys set' : 'no keys'})
                    </p>
                  </div>
                  <div className="hm-card p-5">
                    <p className="text-[12.5px] font-medium text-[var(--hm-muted)]">Realtime SSE Bus</p>
                    <p className="mt-1.5 font-mono text-[16px] font-semibold text-[var(--hm-ink)]">
                      {monitoring.health.realtime.totalSubscribers} subscribers
                    </p>
                    <p className="mt-1 text-[12px] text-[var(--hm-muted)]">
                      {monitoring.health.realtime.restaurantChannels} KDS · {monitoring.health.realtime.orderChannels} orders
                    </p>
                  </div>
                  <div className="hm-card p-5">
                    <p className="text-[12.5px] font-medium text-[var(--hm-muted)]">24h Failure &amp; Security Alerts</p>
                    <p className="mt-1.5 font-mono text-[16px] font-semibold text-[var(--hm-ink)]">
                      {alertsTotal} alerts
                    </p>
                    <p className="mt-1 text-[12px] text-[var(--hm-muted)]">
                      {monitoring.alerts.reconciliationNeeded} recon · {monitoring.alerts.lockedAccounts} locked · {monitoring.alerts.overdueOrders} overdue
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="hm-card p-5">
                    <h3 className="text-[15px] font-semibold text-[var(--hm-ink)]">Recent Email Delivery Failures</h3>
                    {monitoring.recentFailedEmails.length === 0 ? (
                      <p className="mt-3 text-[13px] text-[var(--hm-muted)]">No email delivery failures recorded.</p>
                    ) : (
                      <div className="mt-3 space-y-2">
                        {monitoring.recentFailedEmails.map((em) => (
                          <div key={em.id} className="hm-subtile p-3 text-[12.5px]">
                            <div className="flex items-center justify-between font-semibold text-[var(--hm-ink)]">
                              <span>{em.recipient_email} ({em.template_code})</span>
                              <span className="hm-pill hm-pill-danger">{em.provider}</span>
                            </div>
                            <p className="mt-1 text-[var(--hm-muted)]">{em.error_message || 'Delivery failed'}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="hm-card p-5">
                    <h3 className="text-[15px] font-semibold text-[var(--hm-ink)]">Webhook &amp; Payment Reconciliation</h3>
                    {monitoring.recentFailedWebhooks.length === 0 && monitoring.reconciliationPayments.length === 0 ? (
                      <p className="mt-3 text-[13px] text-[var(--hm-muted)]">No webhook failures or payment mismatches.</p>
                    ) : (
                      <div className="mt-3 space-y-2">
                        {monitoring.reconciliationPayments.map((rp) => (
                          <div key={rp.id} className="rounded-[12px] bg-[var(--hm-warn-soft)] p-3 text-[12.5px]">
                            <p className="font-semibold text-[var(--hm-warn-text)]">
                              {rp.restaurant_name} · Order #{rp.token_number} ({fmt(Number(rp.amount_poisha))})
                            </p>
                            <p className="mt-1 text-[var(--hm-text)]">{rp.reconciliation_note || 'Needs manual reconciliation'}</p>
                          </div>
                        ))}
                        {monitoring.recentFailedWebhooks.map((wh) => (
                          <div key={wh.id} className="rounded-[12px] bg-[var(--hm-danger-soft)] p-3 text-[12.5px]">
                            <p className="font-semibold text-[var(--hm-danger-text)]">
                              {wh.restaurant_name || 'Unknown'} · {wh.external_event_id}
                            </p>
                            <p className="mt-1 text-[var(--hm-text)]">{wh.error_message || wh.processing_status}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Mobile Dark Obsidian Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative flex h-full w-[min(84vw,272px)] flex-col bg-[#16181d] py-5 text-[#c2c3c4] shadow-2xl">
            <div className="mb-4 flex items-center justify-between px-4">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#c8f03c] text-[#16181d]">
                  <ShieldCheck className="h-4 w-4" strokeWidth={2.3} />
                </span>
                <span className="text-[18px] font-bold tracking-[-0.03em] text-white">qrdine</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close navigation"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#26282d] text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-5 overflow-y-auto px-3">
              <div className="space-y-0.5">
                <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#98999c]">
                  Core
                </p>
                {CORE_NAV.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTab(item.id);
                        setMobileDrawerOpen(false);
                      }}
                      className={`flex min-h-[42px] w-full items-center justify-between rounded-[10px] px-3 text-left text-[13.5px] ${
                        active ? 'font-semibold text-[#c8f03c]' : 'text-[#c2c3c4]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className={`h-4 w-4 ${active ? 'text-[#c8f03c]' : 'text-[#98999c]'}`} />
                        <span>{item.label}</span>
                      </span>
                      {active && <span className="h-1.5 w-1.5 rounded-full bg-[#c8f03c]" />}
                    </button>
                  );
                })}
              </div>
              <div className="space-y-0.5">
                <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#98999c]">
                  More
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setTab('more');
                    setMobileDrawerOpen(false);
                  }}
                  className={`flex min-h-[42px] w-full items-center justify-between rounded-[10px] px-3 text-left text-[13.5px] ${
                    isMoreSection ? 'font-semibold text-[#c8f03c]' : 'text-[#c2c3c4]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <MoreHorizontal className={`h-4 w-4 ${isMoreSection ? 'text-[#c8f03c]' : 'text-[#98999c]'}`} />
                    <span>More Tools</span>
                  </span>
                  <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-[#c2c3c4]">
                    {MORE_NAV.length}
                  </span>
                </button>
              </div>
            </nav>
          </aside>
        </div>
      )}

      <TenantDetailModal
        restaurantId={selectedTenantId}
        onClose={() => setSelectedTenantId(null)}
        onChanged={loadAll}
      />
    </div>
  );
}
