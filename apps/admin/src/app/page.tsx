'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Store,
  LayoutDashboard,
  Settings,
  LayoutGrid,
  UtensilsCrossed,
  CalendarClock,
  Package,
  BarChart3,
  Tag,
  Gift,
  Mail,
  MessageSquare,
  Users,
  ShoppingBag,
  ChefHat,
  ExternalLink,
  RefreshCw,
  LogOut,
  Loader2,
  PanelLeft,
  Search,
  Sparkles,
  Menu as MenuIcon,
  X,
  ChevronsUpDown,
  Bell,
  ArrowUpRight,
  ArrowLeft,
  Plus,
  MoreHorizontal,
  Keyboard,
} from 'lucide-react';
import { CommandPalette, type CommandPaletteItem } from '@/components/admin/CommandPalette';
import { KeyboardShortcutsModal } from '@/components/admin/KeyboardShortcutsModal';
import { StatusBadge, orderStatusTone } from '@qrdine/ui/Badge';
import { TablesQrPanel } from '@qrdine/ui/restaurant/TablesPaymentsTab';
import { OverviewTab, type OverviewSummary } from '@/components/admin/OverviewTab';
import { OrdersApprovalTab } from '@/components/admin/OrdersApprovalTab';
import { RestaurantSetupTab } from '@/components/admin/RestaurantSetupTab';
import { MenuCatalogStudio } from '@/components/admin/MenuCatalogStudio';
import { ReservationsTab } from '@/components/admin/ReservationsTab';
import { InventoryExpensesTab } from '@/components/admin/InventoryExpensesTab';
import { SalesReportTab } from '@/components/admin/SalesReportTab';
import { MarketingTab } from '@/components/admin/MarketingTab';
import { CrmLoyaltyTab } from '@/components/admin/CrmLoyaltyTab';
import { EmailServicesTab } from '@/components/admin/EmailServicesTab';
import { FeedbackBillingTab } from '@/components/admin/FeedbackBillingTab';
import { EmployeeManagementTab } from '@/components/admin/EmployeeManagementTab';
import { APP_URLS } from '@qrdine/ui/urls';
import { useLiveSync } from '@qrdine/ui/useLiveSync';
import { ThemeSwitcher, HelmoraThemeToggle } from '@qrdine/ui/ThemeSwitcher';

export type AdminPanelTheme = 'helmora' | 'apple_glass' | 'emerald_bento';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'setup'
  | 'layout'
  | 'menu'
  | 'reservations'
  | 'inventory'
  | 'sales'
  | 'marketing'
  | 'crm'
  | 'email'
  | 'feedback_billing'
  | 'employees'
  | 'more';

type TabGroup = 'Core' | 'More';

interface TabMeta {
  id: Exclude<AdminTab, 'more'>;
  group: TabGroup;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const TABS: TabMeta[] = [
  { id: 'overview', group: 'Core', label: 'Overview', shortDesc: 'Today’s metrics, active orders, and quick approvals', icon: LayoutDashboard },
  { id: 'orders', group: 'Core', label: 'Orders & Approval', shortDesc: 'Approve incoming paid or cash orders and pass them directly to KDS', icon: ShoppingBag },
  { id: 'menu', group: 'Core', label: 'Menu Card', shortDesc: 'Categories, dishes, variants, add-ons, and live preview', icon: UtensilsCrossed },
  { id: 'layout', group: 'Core', label: 'Floor Plan', shortDesc: 'Zones, tables, chairs, QR codes, and waiter assignments', icon: LayoutGrid },
  { id: 'employees', group: 'Core', label: 'Employees', shortDesc: 'Approve kitchen & staff accounts, roles, shifts, and attendance', icon: Users },
  { id: 'setup', group: 'More', label: 'Setup & Themes', shortDesc: 'Profile, branding, admin & customer themes, tax, checkout rules, and branches', icon: Settings },
  { id: 'sales', group: 'More', label: 'Sales Report', shortDesc: 'Revenue trends, peak hours, mixes, and CSV export', icon: BarChart3 },
  { id: 'reservations', group: 'More', label: 'Reservations', shortDesc: 'Table bookings, overlap checks, and walk-in waitlist', icon: CalendarClock },
  { id: 'inventory', group: 'More', label: 'Inventory', shortDesc: 'Stock alerts, movements, and operating expenses', icon: Package },
  { id: 'marketing', group: 'More', label: 'Coupons', shortDesc: 'Promo codes, discount caps, and redemption limits', icon: Tag },
  { id: 'crm', group: 'More', label: 'CRM & Loyalty', shortDesc: 'Customer profiles, points rules, tiers, and rewards', icon: Gift },
  { id: 'email', group: 'More', label: 'Email Center', shortDesc: 'Sender identity, campaigns, providers, and quota', icon: Mail },
  { id: 'feedback_billing', group: 'More', label: 'Feedback & Plan', shortDesc: 'Guest ratings, complaints, plan usage, and invoices', icon: MessageSquare },
];

const CORE_TABS = TABS.filter((t) => t.group === 'Core');
const MORE_TABS = TABS.filter((t) => t.group === 'More');
const MORE_TAB_IDS = new Set<AdminTab>(MORE_TABS.map((t) => t.id));
const MORE_META = {
  id: 'more' as const,
  group: 'More' as const,
  label: 'More Tools',
  shortDesc: 'Setup, themes, analytics, reservations, inventory, coupons, loyalty, email, and billing',
  icon: MoreHorizontal,
};

export default function RestaurantAdminPage() {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [data, setData] = useState<OverviewSummary | null>(null);
  const [adminTheme, setAdminTheme] = useState<AdminPanelTheme>('helmora');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusBusy, setStatusBusy] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const searchRef = React.useRef<HTMLInputElement | null>(null);
  const chordRef = React.useRef<string | null>(null);
  const chordTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyAdminThemeAttr = useCallback((theme: AdminPanelTheme) => {
    if (typeof document === 'undefined') return;
    if (theme === 'helmora' || theme === 'emerald_bento') {
      document.documentElement.dataset.adminTheme = theme;
    } else {
      delete document.documentElement.dataset.adminTheme;
    }
  }, []);

  useEffect(() => {
    function isTypingTarget(target: EventTarget | null) {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
    }

    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
        return;
      }

      if (isTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (e.key === '?' || (e.shiftKey && key === '/')) {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
        return;
      }
      if (key === '[') {
        e.preventDefault();
        setSidebarCollapsed((c) => !c);
        return;
      }
      if (chordRef.current === 'g') {
        chordRef.current = null;
        if (chordTimerRef.current) clearTimeout(chordTimerRef.current);
        const map: Record<string, AdminTab> = {
          o: 'overview',
          d: 'orders',
          m: 'menu',
          f: 'layout',
          e: 'employees',
          s: 'setup',
        };
        if (map[key]) {
          e.preventDefault();
          setTab(map[key]);
        }
        return;
      }
      if (key === 'g') {
        chordRef.current = 'g';
        if (chordTimerRef.current) clearTimeout(chordTimerRef.current);
        chordTimerRef.current = setTimeout(() => {
          chordRef.current = null;
        }, 900);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (chordTimerRef.current) clearTimeout(chordTimerRef.current);
    };
  }, []);

  useEffect(() => {
    applyAdminThemeAttr(adminTheme);
    return () => {
      if (typeof document !== 'undefined') {
        delete document.documentElement.dataset.adminTheme;
      }
    };
  }, [adminTheme, applyAdminThemeAttr]);

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/restaurant/overview', {
        credentials: 'include',
        cache: 'no-store',
      });
      if (res.status === 401) {
        router.replace('/login');
        return;
      }
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Could not load restaurant workspace');
        return;
      }
      const summary = d as OverviewSummary;
      setData(summary);
      if (
        summary.adminThemePreset === 'helmora' ||
        summary.adminThemePreset === 'emerald_bento' ||
        summary.adminThemePreset === 'apple_glass'
      ) {
        setAdminTheme(summary.adminThemePreset);
      }
      setError('');
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadOverview();
    }, 0);
    return () => clearTimeout(id);
  }, [loadOverview]);

  useLiveSync({
    onSync: loadOverview,
    intervalMs: 4000,
    sseUrl: '/api/realtime/staff',
    sseEvent: 'staff_event',
  });

  async function switchAdminTheme(next: AdminPanelTheme) {
    setAdminTheme(next);
    applyAdminThemeAttr(next);
    setData((prev) => (prev ? { ...prev, adminThemePreset: next } : prev));
    try {
      await fetch('/api/restaurant/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'admin_theme', adminThemePreset: next }),
      });
    } catch {
      // keep optimistic UI state
    }
  }

  async function setOperationalStatus(operationalStatus: 'open' | 'busy' | 'paused') {
    setStatusBusy(true);
    try {
      setData((prev) =>
        prev ? { ...prev, restaurant: { ...prev.restaurant, operational_status: operationalStatus } } : prev
      );
      await fetch('/api/restaurant/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'operational_status',
          operationalStatus,
          pauseReason: operationalStatus === 'paused' ? 'Paused temporarily by admin' : null,
        }),
      });
    } finally {
      setStatusBusy(false);
    }
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  const matchingTabs = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return [];
    return TABS.filter(
      (t) => t.label.toLowerCase().includes(q) || t.shortDesc.toLowerCase().includes(q)
    );
  }, [navSearch]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-grouped)]">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-text)]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-grouped)] px-4">
        <div className="apple-card max-w-sm p-6 text-center">
          <p className="text-[15px] font-semibold text-[var(--red)]">{error || 'Access denied'}</p>
          <p className="mt-1.5 text-[13px] text-[var(--label-2)]">
            Sign in with an active restaurant owner or manager account to continue.
          </p>
          <Link href="/login" className="apple-btn-primary mt-5 inline-flex">
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  const rest = data.restaurant;
  const activeMeta = tab === 'more' ? MORE_META : TABS.find((t) => t.id === tab) ?? TABS[0];
  const isMoreSection = tab === 'more' || MORE_TAB_IDS.has(tab);

  const renderMoreHub = () => (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {MORE_TABS.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className="apple-card group flex flex-col justify-between p-5 text-left transition hover:border-[var(--accent)]"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent-text)]">
                  <Icon className="h-5 w-5" strokeWidth={1.85} />
                </div>
                <ArrowUpRight className="h-4 w-4 text-[var(--label-3)] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--label)]" />
              </div>
              <h3 className="mt-4 text-[15px] font-semibold text-[var(--label)]">{item.label}</h3>
              <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--label-2)]">
                {item.shortDesc}
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );

  const renderTabContent = () => (
    <>
      {tab === 'more' && renderMoreHub()}
      {tab === 'overview' && (
        <OverviewTab
          overview={data}
          adminTheme={adminTheme}
          onRefresh={loadOverview}
          onNavigate={(nextTab) => setTab(nextTab)}
          onSetOperationalStatus={(s) => void setOperationalStatus(s)}
        />
      )}
      {tab === 'orders' && <OrdersApprovalTab onUpdated={loadOverview} />}
      {tab === 'setup' && (
        <RestaurantSetupTab
          onSaved={loadOverview}
          onAdminThemeChange={(next) => {
            setAdminTheme(next);
            applyAdminThemeAttr(next);
          }}
        />
      )}
      {tab === 'layout' && <TablesQrPanel />}
      {tab === 'menu' && <MenuCatalogStudio />}
      {tab === 'reservations' && <ReservationsTab />}
      {tab === 'inventory' && <InventoryExpensesTab />}
      {tab === 'sales' && <SalesReportTab />}
      {tab === 'marketing' && <MarketingTab />}
      {tab === 'crm' && <CrmLoyaltyTab />}
      {tab === 'email' && <EmailServicesTab />}
      {tab === 'feedback_billing' && <FeedbackBillingTab />}
      {tab === 'employees' && <EmployeeManagementTab />}
    </>
  );

  /* -------------------------------------------------------------------------
   * HELMORA EDITORIAL (Default) — Floating Dark Obsidian Sidebar + Warm Stone Canvas
   * ------------------------------------------------------------------------- */
  if (adminTheme === 'helmora') {
    const activeOrdersCount = data.kpi.activeOrders;
    const paidRatio =
      data.kpi.todayGrossPoisha > 0
        ? Math.min(100, Math.round((data.kpi.todayPaidPoisha / data.kpi.todayGrossPoisha) * 100))
        : 0;
    const initials = rest.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'QR';
    const roleInitials = (data.roleCode || 'AD').slice(0, 2).toUpperCase();
    const formattedDate = new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });

    return (
      <div className="min-h-screen bg-[var(--hm-bg)] text-[var(--hm-text)]">
        {/* Desktop Floating Rounded Dark Obsidian Sidebar */}
        <aside
          aria-label="Workspace Sections"
          className={`hm-sidebar fixed bottom-3 left-3 top-3 z-40 hidden flex-col justify-between overflow-hidden transition-[width] duration-200 lg:flex print:hidden ${
            sidebarCollapsed ? 'w-[84px]' : 'w-[264px]'
          }`}
        >
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Brand Header */}
            <div className={`flex items-center gap-2.5 px-4 pb-4 pt-5 ${sidebarCollapsed ? 'justify-center' : ''}`}>
              <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] bg-[#c8f03c] text-[#16181d]">
                <Store className="h-[18px] w-[18px]" strokeWidth={2.4} />
              </div>
              {!sidebarCollapsed && (
                <div className="flex min-w-0 items-center gap-2">
                  <span className="text-[20px] font-bold tracking-[-0.04em] text-white">qrdine</span>
                  <span className="rounded-[6px] bg-[#c8f03c] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.04em] text-[#16181d]">
                    Admin
                  </span>
                </div>
              )}
            </div>

            {/* Workspace Switcher Pill */}
            {!sidebarCollapsed && (
              <div className="px-3.5 pb-4">
                <button
                  type="button"
                  onClick={() => setTab('setup')}
                  className="hm-ws flex w-full items-center gap-2.5 px-2.5 py-2 text-left transition hover:border-[#3c3f46]"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#f2a33a] text-[12px] font-bold text-[#16181d]">
                    {initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-white">{rest.name}</p>
                    <p className="truncate text-[11px] capitalize text-[#98999c]">
                      {data.roleCode} · {rest.operational_status}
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
                {CORE_TABS.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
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
                      {!sidebarCollapsed && (
                        item.id === 'orders' && (data.kpi.pendingApprovalCount ?? 0) > 0 ? (
                          <span className="rounded-full bg-[#c8f03c] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#16181d]">
                            {(data.kpi.pendingApprovalCount ?? 0) > 99 ? '99+' : data.kpi.pendingApprovalCount}
                          </span>
                        ) : active ? (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#c8f03c]" />
                        ) : null
                      )}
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
                  {!sidebarCollapsed && (
                    <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#c2c3c4]">
                      {MORE_TABS.length}
                    </span>
                  )}
                </button>
              </div>
            </nav>
          </div>

          {/* Pinned Dark Footer Storefront Card */}
          {!sidebarCollapsed && (
            <div className="p-3.5">
              <div className="hm-side-card p-3.5">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-[#c2c3c4]">Collection</span>
                  <span className="font-semibold tabular-nums text-white">{paidRatio}% paid</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[#c8f03c] transition-all"
                    style={{ width: `${Math.max(8, paidRatio)}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] leading-snug text-[#98999c]">
                  Live QR menu is published for table scans &amp; self-ordering.
                </p>
                <a
                  href={`${APP_URLS.customer}/r/${rest.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 flex h-8 w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#c8f03c] text-[12px] font-semibold text-[#16181d] transition hover:brightness-95"
                >
                  Open Live Menu
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.2} />
                </a>
              </div>
            </div>
          )}
        </aside>

        {/* Main Content Frame offset for floating sidebar */}
        <div
          className={`flex min-h-screen flex-col transition-[padding] duration-200 ${
            sidebarCollapsed ? 'lg:pl-[104px]' : 'lg:pl-[284px]'
          }`}
        >
          {/* Sticky Translucent 68px Topbar */}
          <header className="hm-topbar sticky top-0 z-30 flex min-h-[68px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-7 print:hidden">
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
                  id="hm-admin-search"
                  name="adminSearch"
                  type="search"
                  value={navSearch}
                  onChange={(e) => setNavSearch(e.target.value)}
                  placeholder="Search orders, menu, sections…"
                  className="h-[42px] w-full rounded-[12px] border border-[var(--hm-field-line)] bg-[var(--hm-surface)] pl-10 pr-16 text-[13px] text-[var(--hm-ink)] placeholder:text-[var(--hm-muted)] focus:border-[var(--hm-brand)] focus:outline-none focus:ring-2 focus:ring-[var(--hm-accent-soft)]"
                />
                <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-[6px] border border-[var(--hm-line)] bg-[var(--hm-surface-2)] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[var(--hm-muted)] sm:inline-block">
                  Ctrl K
                </kbd>

                {matchingTabs.length > 0 && (
                  <div className="hm-card absolute left-0 right-0 top-[48px] z-50 overflow-hidden py-1.5 shadow-xl">
                    {matchingTabs.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setTab(item.id);
                            setNavSearch('');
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
              <a href={APP_URLS.staff} className="hm-btn-brand">
                <Plus className="h-4 w-4" strokeWidth={2.2} />
                <span>Staff POS</span>
              </a>

              <HelmoraThemeToggle />

              <button
                type="button"
                onClick={() => void loadOverview()}
                aria-label="Refresh Dashboard"
                title="Refresh Dashboard"
                className="hm-icon-btn"
              >
                <RefreshCw className="h-[16px] w-[16px]" strokeWidth={1.8} />
              </button>

              <a
                href={APP_URLS.kitchen}
                aria-label="Open Kitchen KDS"
                title="Open Kitchen KDS"
                className="hm-icon-btn relative"
              >
                <Bell className="h-[16px] w-[16px]" strokeWidth={1.8} />
                {activeOrdersCount > 0 && (
                  <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#e8a317] ring-2 ring-[var(--hm-surface)]" />
                )}
              </a>

              <div className="flex h-[42px] items-center gap-2.5 rounded-[12px] border border-[var(--hm-line)] bg-[var(--hm-surface)] pl-2 pr-2">
                <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--hm-accent-soft)] text-[11px] font-bold text-[var(--hm-accent-text)]">
                  {roleInitials}
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#16a34a] ring-2 ring-[var(--hm-surface)]" />
                </div>
                <div className="hidden min-w-0 leading-tight sm:block">
                  <p className="truncate text-[12.5px] font-semibold text-[var(--hm-ink)]">{rest.name}</p>
                  <p className="truncate text-[11px] capitalize text-[var(--hm-muted)]">{data.roleCode}</p>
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

          {/* Editorial Main Content Canvas */}
          <main className="min-w-0 flex-1 px-4 pb-10 pt-3 sm:px-7">
            <div className="mx-auto max-w-[1400px]">
              {/* Breadcrumb + Heading + Controls Row */}
              <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-[12.5px] text-[var(--hm-muted)]">
                    Home <span className="mx-1 opacity-60">›</span> {activeMeta.group}{' '}
                    <span className="mx-1 opacity-60">›</span>{' '}
                    <span className="text-[var(--hm-text)]">{activeMeta.label}</span>
                  </p>
                  <h1 className="mt-1 text-[28px] font-semibold leading-[1.2] tracking-[-0.04em] text-[var(--hm-ink)] sm:text-[32px]">
                    {tab === 'overview' ? (
                      <>
                        Morning, <mark className="hm-hl">{rest.name}</mark>
                      </>
                    ) : (
                      activeMeta.label
                    )}
                  </h1>
                  <p className="mt-1 text-[13.5px] text-[var(--hm-muted)]">
                    {tab === 'overview'
                      ? `${formattedDate} · ${data.kpi.todayOrders} orders today, ${data.kpi.pendingCashCount} cash pending verification.`
                      : activeMeta.shortDesc}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 print:hidden">
                  <div role="group" aria-label="Operational Status" className="hm-seg">
                    {(['open', 'busy', 'paused'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        disabled={statusBusy}
                        aria-pressed={rest.operational_status === status}
                        onClick={() => void setOperationalStatus(status)}
                        className="hm-seg-btn capitalize"
                      >
                        {status === 'paused' ? 'Pause' : status}
                      </button>
                    ))}
                  </div>

                  {MORE_TAB_IDS.has(tab) && (
                    <button
                      type="button"
                      onClick={() => setTab('more')}
                      className="hm-btn-ghost"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      More Tools
                    </button>
                  )}

                  <a href={APP_URLS.kitchen} className="hm-btn-lime-soft">
                    <ChefHat className="h-4 w-4" strokeWidth={1.9} />
                    Kitchen KDS
                  </a>
                </div>
              </header>

              {renderTabContent()}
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
                    <Store className="h-4 w-4" strokeWidth={2.3} />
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
                  {CORE_TABS.map((item) => {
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
                      {MORE_TABS.length}
                    </span>
                  </button>
                </div>
              </nav>
            </aside>
          </div>
        )}
      </div>
    );
  }

  /* -------------------------------------------------------------------------
   * EMERALD BENTO (Donezo) Tri-Panel Shell (Pinterest Pin #645492559129937278)
   * ------------------------------------------------------------------------- */
  if (adminTheme === 'emerald_bento') {
    const activeOrdersCount = data.kpi.activeOrders;
    return (
      <div className="min-h-screen bg-white p-2.5 text-[#111814] sm:p-3.5">
        <div className="flex min-h-[calc(100vh-28px)] gap-3">
          {/* Desktop Left Recessed #F7F7F7 Sidebar Panel */}
          <aside
            aria-label="Workspace Sections"
            className="eb-panel hidden w-[238px] shrink-0 flex-col justify-between py-5 lg:flex print:hidden"
          >
            <div className="flex flex-col">
              {/* Brand Emblem */}
              <div className="mb-6 flex items-center gap-2.5 px-5">
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
                  style={{ background: 'linear-gradient(155deg, #13452E 0%, #217D52 100%)' }}
                >
                  <Store className="h-4.5 w-4.5" strokeWidth={2.1} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[16px] font-bold tracking-[-0.02em] text-[#111814]">
                    {rest.name}
                  </p>
                  <p className="text-[11px] font-medium capitalize text-[#7C8480]">
                    {rest.operational_status} · {data.roleCode}
                  </p>
                </div>
              </div>

              {/* Minimal Core + More Navigation */}
              <nav className="space-y-5">
                <div className="space-y-0.5">
                  <p className="mb-1.5 px-5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#9AA09E]">
                    Core
                  </p>
                  {CORE_TABS.map((item) => {
                    const Icon = item.icon;
                    const active = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={active ? 'page' : undefined}
                        onClick={() => setTab(item.id)}
                        className="relative flex min-h-[38px] w-full items-center justify-between px-5 text-left text-[13.5px] transition hover:text-[#111814]"
                      >
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1/2 h-[28px] w-[5px] -translate-y-1/2 rounded-r-[6px] bg-[#226649]"
                          />
                        )}
                        <span className="flex min-w-0 items-center gap-3">
                          <Icon
                            className={`h-[17px] w-[17px] shrink-0 ${
                              active ? 'text-[#1D6F48]' : 'text-[#8E9592]'
                            }`}
                            strokeWidth={active ? 2.2 : 1.75}
                          />
                          <span
                            className={`truncate ${
                              active ? 'font-semibold text-[#050505]' : 'font-medium text-[#7C8480]'
                            }`}
                          >
                            {item.label}
                          </span>
                        </span>
                        {item.id === 'orders' && (data.kpi.pendingApprovalCount ?? 0) > 0 && (
                          <span className="rounded-[6px] bg-[#184230] px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-white">
                            {data.kpi.pendingApprovalCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-0.5">
                  <p className="mb-1.5 px-5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#9AA09E]">
                    More
                  </p>
                  <button
                    type="button"
                    aria-current={isMoreSection ? 'page' : undefined}
                    onClick={() => setTab('more')}
                    className="relative flex min-h-[38px] w-full items-center justify-between px-5 text-left text-[13.5px] transition hover:text-[#111814]"
                  >
                    {isMoreSection && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 h-[28px] w-[5px] -translate-y-1/2 rounded-r-[6px] bg-[#226649]"
                      />
                    )}
                    <span className="flex min-w-0 items-center gap-3">
                      <MoreHorizontal
                        className={`h-[17px] w-[17px] shrink-0 ${
                          isMoreSection ? 'text-[#1D6F48]' : 'text-[#8E9592]'
                        }`}
                      />
                      <span className={isMoreSection ? 'font-semibold text-[#050505]' : 'font-medium text-[#7C8480]'}>
                        More Tools
                      </span>
                    </span>
                    <span className="rounded-[6px] bg-[#EAECEB] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#515D59]">
                      {MORE_TABS.length}
                    </span>
                  </button>
                </div>
              </nav>
            </div>

            {/* Pinned Obsidian-Emerald Organic Card */}
            <div className="mt-6 px-4">
              <div className="eb-dark-organic rounded-[16px] p-4">
                <p className="text-[13px] font-semibold leading-snug text-white">
                  Live Storefront
                </p>
                <p className="mt-0.5 text-[11px] text-white/70">
                  Preview what guests see on QR scan.
                </p>
                <a
                  href={`${APP_URLS.customer}/r/${rest.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-full text-[12px] font-semibold text-white transition hover:brightness-110"
                  style={{ background: 'linear-gradient(180deg, #1E7A50 0%, #155135 100%)' }}
                >
                  Open Live Menu
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </aside>

          {/* Right Column: Top Header Panel + Main Canvas Panel */}
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            {/* Top Recessed #F7F7F7 Toolbar Bar */}
            <header className="eb-panel px-4 py-3 print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Left: Mobile drawer button + Pure-white Search Pill */}
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <button
                    type="button"
                    aria-label="Open navigation"
                    onClick={() => setMobileDrawerOpen(true)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#142820] shadow-xs lg:hidden"
                  >
                    <MenuIcon className="h-4.5 w-4.5" />
                  </button>

                  <div className="relative w-full max-w-[300px]">
                    <Search
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#484B5C]"
                      strokeWidth={1.9}
                    />
                    <input
                      id="eb-admin-search"
                      name="adminSearch"
                      type="search"
                      value={navSearch}
                      onChange={(e) => setNavSearch(e.target.value)}
                      placeholder="Jump to section…"
                      className="h-[40px] w-full rounded-full bg-white pl-10 pr-14 text-[13px] text-[#111814] placeholder:text-[#939896] focus:outline-none focus:ring-2 focus:ring-[#1D6F48]/30"
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-[7px] border border-[#E6E6E6] bg-[#F1F1F3] px-1.5 py-0.5 text-[11px] font-medium text-[#5E5E6A]">
                      ⌘K
                    </span>

                    {matchingTabs.length > 0 && (
                      <div className="eb-card absolute left-0 right-0 top-[46px] z-40 overflow-hidden py-1.5 shadow-lg">
                        {matchingTabs.map((item) => {
                          const Icon = item.icon;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setTab(item.id);
                                setNavSearch('');
                              }}
                              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#111814] hover:bg-[#EAF4EC]"
                            >
                              <Icon className="h-4 w-4 text-[#1D6F48]" />
                              <span>{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Operational Status, Refresh, Quick Theme Toggle, Profile & Logout */}
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    role="group"
                    aria-label="Operational Status"
                    className="inline-flex items-center rounded-full bg-white p-1"
                  >
                    {(['open', 'busy', 'paused'] as const).map((status) => {
                      const active = rest.operational_status === status;
                      return (
                        <button
                          key={status}
                          type="button"
                          disabled={statusBusy}
                          aria-pressed={active}
                          onClick={() => void setOperationalStatus(status)}
                          className={`h-[30px] rounded-full px-3 text-[12px] font-semibold capitalize transition ${
                            active
                              ? 'bg-[#164F36] text-white'
                              : 'text-[#6D7571] hover:text-[#111814]'
                          }`}
                        >
                          {status === 'paused' ? 'Pause' : status}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => void switchAdminTheme('apple_glass')}
                    title="Switch to Apple Liquid Glass theme"
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-[12px] font-semibold text-[#142820] transition hover:bg-[#EAF4EC]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#1D6F48]" />
                    <span className="hidden sm:inline">Glass UI</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void loadOverview()}
                    aria-label="Refresh Dashboard"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#1A1A1A] transition hover:bg-[#EAF4EC]"
                  >
                    <RefreshCw className="h-4 w-4" strokeWidth={1.8} />
                  </button>

                  <button
                    type="button"
                    onClick={logout}
                    aria-label="Sign Out"
                    className="flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-[12px] font-semibold text-[#1A1A1A] transition hover:bg-[#FBE8E8] hover:text-[#9E4248]"
                  >
                    <LogOut className="h-3.5 w-3.5" strokeWidth={1.9} />
                    <span className="hidden sm:inline">Sign Out</span>
                  </button>
                </div>
              </div>
            </header>

            {/* Main Recessed #F7F7F7 Content Canvas */}
            <main className="eb-panel min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6">
              <div className="mx-auto max-w-[1360px]">
                {/* Page Header Row */}
                <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.025em] text-[#050505] sm:text-[31px]">
                      {activeMeta.label === 'Overview' ? 'Dashboard' : activeMeta.label}
                    </h1>
                    <p className="mt-0.5 text-[13.5px] text-[#7C8480]">{activeMeta.shortDesc}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 print:hidden">
                    <a
                      href={APP_URLS.staff}
                      className="eb-primary-pill h-[38px] px-4 text-[13px]"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" strokeWidth={2} />
                      Open POS
                    </a>
                    <a
                      href={APP_URLS.kitchen}
                      className="eb-outline-pill h-[38px] px-4 text-[13px]"
                    >
                      <ChefHat className="h-3.5 w-3.5" strokeWidth={2} />
                      Open KDS
                    </a>
                  </div>
                </header>

                {renderTabContent()}
              </div>
            </main>
          </div>
        </div>

        {/* Mobile Drawer for Emerald Bento */}
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
            <div
              className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <aside className="relative flex h-full w-[min(84vw,270px)] flex-col bg-[#F7F7F7] py-5 shadow-2xl">
              <div className="mb-4 flex items-center justify-between px-5">
                <span className="truncate text-[16px] font-bold text-[#111814]">{rest.name}</span>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close navigation"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex-1 space-y-5 overflow-y-auto">
                <div className="space-y-0.5">
                  <p className="mb-1 px-5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#9AA09E]">
                    Core
                  </p>
                  {CORE_TABS.map((item) => {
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
                        className="relative flex min-h-[44px] w-full items-center gap-3 px-5 text-left text-[14px]"
                      >
                        {active && (
                          <span className="absolute left-0 top-1/2 h-[28px] w-[5px] -translate-y-1/2 rounded-r-[6px] bg-[#226649]" />
                        )}
                        <Icon className={`h-[18px] w-[18px] ${active ? 'text-[#1D6F48]' : 'text-[#8E9592]'}`} />
                        <span className={active ? 'font-semibold text-[#050505]' : 'text-[#7C8480]'}>
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-0.5">
                  <p className="mb-1 px-5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#9AA09E]">
                    More
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('more');
                      setMobileDrawerOpen(false);
                    }}
                    className="relative flex min-h-[44px] w-full items-center gap-3 px-5 text-left text-[14px]"
                  >
                    {isMoreSection && (
                      <span className="absolute left-0 top-1/2 h-[28px] w-[5px] -translate-y-1/2 rounded-r-[6px] bg-[#226649]" />
                    )}
                    <MoreHorizontal className={`h-[18px] w-[18px] ${isMoreSection ? 'text-[#1D6F48]' : 'text-[#8E9592]'}`} />
                    <span className={isMoreSection ? 'font-semibold text-[#050505]' : 'text-[#7C8480]'}>
                      More Tools ({MORE_TABS.length})
                    </span>
                  </button>
                </div>
              </nav>
            </aside>
          </div>
        )}
      </div>
    );
  }

  /* -------------------------------------------------------------------------
   * Default: APPLE LIQUID GLASS Shell (100% intact)
   * ------------------------------------------------------------------------- */
  return (
    <div className="min-h-screen text-[var(--label)]">
      {/* Liquid Glass Top Toolbar (floating functional chrome only) */}
      <header data-refract="0.55" className="apple-glass apple-glass-text sticky top-0 z-30 border-b print:hidden">
        <div className="flex min-h-[56px] flex-wrap items-center justify-between gap-3 px-4 py-2 lg:px-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((open) => !open)}
              aria-label="Toggle Sidebar"
              aria-expanded={sidebarOpen}
              className="hidden h-8 w-8 items-center justify-center rounded-[8px] text-[var(--label-2)] transition hover:bg-[var(--fill-2)] hover:text-[var(--label)] lg:inline-flex"
            >
              <PanelLeft className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </button>

            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[var(--accent-fill)] text-white">
              <Store className="h-4 w-4" strokeWidth={2} />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[var(--label)]">
                  {rest.name}
                </h1>
                <StatusBadge tone={orderStatusTone(rest.operational_status)}>
                  <span className="capitalize">{rest.operational_status}</span>
                </StatusBadge>
              </div>
              <p className="text-[12px] text-[var(--label-2)]">
                <span className="capitalize">{data.roleCode}</span> ·{' '}
                <span className="font-mono tabular-nums">{data.businessDate}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ThemeSwitcher />

            <button
              type="button"
              onClick={() => void switchAdminTheme('emerald_bento')}
              title="Switch to Emerald Bento (Donezo) theme"
              className="apple-btn-secondary"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.9} />
              <span className="hidden sm:inline">Bento</span>
            </button>

            {/* Apple Segmented Control: Open | Busy | Pause */}
            <div role="group" aria-label="Operational Status" className="apple-segmented">
              {(['open', 'busy', 'paused'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={statusBusy}
                  aria-pressed={rest.operational_status === status}
                  onClick={() => void setOperationalStatus(status)}
                  className="apple-segmented-btn capitalize"
                >
                  {status === 'paused' ? 'Pause' : status}
                </button>
              ))}
            </div>

            <a href={APP_URLS.staff} className="apple-btn-secondary">
              <ShoppingBag className="h-3.5 w-3.5" strokeWidth={1.75} />
              POS
            </a>
            <a href={APP_URLS.kitchen} className="apple-btn-secondary">
              <ChefHat className="h-3.5 w-3.5" strokeWidth={1.75} />
              KDS
            </a>
            <a
              href={`${APP_URLS.customer}/r/${rest.slug}`}
              target="_blank"
              rel="noreferrer"
              className="apple-btn-secondary"
            >
              Menu
              <ExternalLink className="h-3 w-3 text-[var(--label-2)]" strokeWidth={1.75} />
            </a>
            <button
              type="button"
              onClick={() => void loadOverview()}
              aria-label="Refresh Dashboard"
              className="apple-btn-secondary !w-[34px] !px-0"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
            <button type="button" onClick={logout} className="apple-btn-secondary">
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
              Sign Out
            </button>
          </div>
        </div>

        {/* Mobile scrollable nav bar (>=44px touch targets) */}
        <nav aria-label="Primary Navigation" className="border-t border-[var(--separator)] lg:hidden">
          <div className="flex gap-1 overflow-x-auto px-3 py-1.5">
            {CORE_TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setTab(t.id)}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-medium transition ${
                    active
                      ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
                      : 'text-[var(--label-2)] hover:bg-[var(--fill-2)] hover:text-[var(--label)]'
                  }`}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.75} />
                  {t.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setTab('more')}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-medium transition ${
                isMoreSection
                  ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
                  : 'text-[var(--label-2)] hover:bg-[var(--fill-2)] hover:text-[var(--label)]'
              }`}
            >
              <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />
              More Tools
            </button>
          </div>
        </nav>
      </header>

      <div className="flex min-h-[calc(100vh-56px)]">
        {sidebarOpen && (
          <aside
            aria-label="Workspace Sections"
            className="apple-glass apple-glass-text hidden w-[260px] shrink-0 border-r lg:block print:hidden"
          >
            <nav className="sticky top-[56px] max-h-[calc(100vh-56px)] space-y-6 overflow-y-auto p-3.5">
              <div className="space-y-0.5">
                <p className="mb-1.5 px-3 text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
                  Core
                </p>
                {CORE_TABS.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => setTab(item.id)}
                      className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-[10px] px-3 text-left text-[14px] transition ${
                        active
                          ? 'bg-[var(--fill-2)] font-semibold text-[var(--accent-text)]'
                          : 'font-normal text-[var(--label)] hover:bg-[var(--fill-2)]/60'
                      }`}
                    >
                      <Icon
                        className={`h-[17px] w-[17px] shrink-0 ${active ? 'text-[var(--accent-text)]' : 'text-[var(--label-2)]'}`}
                        strokeWidth={active ? 2 : 1.75}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="space-y-0.5">
                <p className="mb-1.5 px-3 text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
                  More
                </p>
                <button
                  type="button"
                  aria-current={isMoreSection ? 'page' : undefined}
                  onClick={() => setTab('more')}
                  className={`flex min-h-[38px] w-full items-center justify-between gap-2.5 rounded-[10px] px-3 text-left text-[14px] transition ${
                    isMoreSection
                      ? 'bg-[var(--fill-2)] font-semibold text-[var(--accent-text)]'
                      : 'font-normal text-[var(--label)] hover:bg-[var(--fill-2)]/60'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <MoreHorizontal
                      className={`h-[17px] w-[17px] shrink-0 ${isMoreSection ? 'text-[var(--accent-text)]' : 'text-[var(--label-2)]'}`}
                      strokeWidth={isMoreSection ? 2 : 1.75}
                    />
                    <span className="truncate">More Tools</span>
                  </span>
                  <span className="text-[12px] text-[var(--label-2)]">{MORE_TABS.length}</span>
                </button>
              </div>
            </nav>
          </aside>
        )}

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-7">
          <div className="mx-auto max-w-[1360px]">
            <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-[var(--label)]">
                  {activeMeta.label}
                </h2>
                <p className="mt-1 text-[14px] text-[var(--label-2)]">{activeMeta.shortDesc}</p>
              </div>
              {MORE_TAB_IDS.has(tab) && (
                <button
                  type="button"
                  onClick={() => setTab('more')}
                  className="apple-btn-secondary"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  More Tools
                </button>
              )}
            </header>

            {renderTabContent()}
          </div>
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        items={(() => {
          const tabItems: CommandPaletteItem[] = TABS.map((t) => ({
            id: `tab-${t.id}`,
            label: t.label,
            description: t.shortDesc,
            group: t.group,
            icon: t.icon,
            onSelect: () => setTab(t.id),
          }));
          const actionItems: CommandPaletteItem[] = [
            {
              id: 'act-refresh',
              label: 'Refresh Live Data',
              description: 'Reload overview metrics and order counts',
              group: 'Actions',
              shortcut: 'R',
              icon: RefreshCw,
              onSelect: () => void loadOverview(),
            },
            {
              id: 'act-sidebar',
              label: sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar',
              description: 'Toggle left navigation rail width',
              group: 'Actions',
              shortcut: '[',
              icon: PanelLeft,
              onSelect: () => setSidebarCollapsed((c) => !c),
            },
            {
              id: 'act-shortcuts',
              label: 'Keyboard Shortcuts',
              description: 'View all admin keyboard shortcuts',
              group: 'Actions',
              shortcut: '?',
              icon: Keyboard,
              onSelect: () => setShortcutsOpen(true),
            },
          ];
          return [...tabItems, ...actionItems];
        })()}
      />

      <KeyboardShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </div>
  );
}
