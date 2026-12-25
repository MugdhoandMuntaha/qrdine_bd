'use client';

import React, { useEffect, useState, useCallback } from 'react';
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
} from 'lucide-react';
import { StatusBadge, orderStatusTone } from '@qrdine/ui/Badge';
import { TablesQrPanel } from '@qrdine/ui/restaurant/TablesPaymentsTab';
import { OverviewTab, type OverviewSummary } from '@/components/admin/OverviewTab';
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
import { ThemeSwitcher } from '@qrdine/ui/ThemeSwitcher';

type AdminTab =
  | 'overview'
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
  | 'employees';

type TabGroup = 'Operations' | 'Business';

interface TabMeta {
  id: AdminTab;
  group: TabGroup;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const TABS: TabMeta[] = [
  { id: 'overview', group: 'Operations', label: 'Overview', shortDesc: 'Today’s metrics, active orders, and platform announcements', icon: LayoutDashboard },
  { id: 'setup', group: 'Operations', label: 'Setup', shortDesc: 'Profile, branding, tax, checkout rules, and branches', icon: Settings },
  { id: 'layout', group: 'Operations', label: 'Floor Plan', shortDesc: 'Zones, tables, chairs, QR codes, and waiter assignments', icon: LayoutGrid },
  { id: 'menu', group: 'Operations', label: 'Menu Card', shortDesc: 'Categories, dishes, variants, add-ons, and live preview', icon: UtensilsCrossed },
  { id: 'reservations', group: 'Operations', label: 'Reservations', shortDesc: 'Table bookings, overlap checks, and walk-in waitlist', icon: CalendarClock },
  { id: 'inventory', group: 'Operations', label: 'Inventory', shortDesc: 'Stock alerts, movements, and operating expenses', icon: Package },
  { id: 'sales', group: 'Business', label: 'Sales Report', shortDesc: 'Revenue trends, peak hours, mixes, and CSV export', icon: BarChart3 },
  { id: 'marketing', group: 'Business', label: 'Coupons', shortDesc: 'Promo codes, discount caps, and redemption limits', icon: Tag },
  { id: 'crm', group: 'Business', label: 'CRM & Loyalty', shortDesc: 'Customer profiles, points rules, tiers, and rewards', icon: Gift },
  { id: 'email', group: 'Business', label: 'Email Center', shortDesc: 'Sender identity, campaigns, providers, and quota', icon: Mail },
  { id: 'feedback_billing', group: 'Business', label: 'Feedback & Plan', shortDesc: 'Guest ratings, complaints, plan usage, and invoices', icon: MessageSquare },
  { id: 'employees', group: 'Business', label: 'Employees', shortDesc: 'Team accounts, roles, shifts, and attendance', icon: Users },
];

const GROUPS: TabGroup[] = ['Operations', 'Business'];

export default function RestaurantAdminPage() {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [data, setData] = useState<OverviewSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusBusy, setStatusBusy] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/restaurant/overview');
      if (res.status === 401) {
        router.replace('/login');
        return;
      }
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Could not load restaurant workspace');
        return;
      }
      setData(d as OverviewSummary);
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
  const activeMeta = TABS.find((t) => t.id === tab)!;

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
            {/* Appearance: Light / Dark / System */}
            <ThemeSwitcher />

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
            {TABS.map((t) => {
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
          </div>
        </nav>
      </header>

      <div className="flex min-h-[calc(100vh-56px)]">
        {/* Collapsible macOS Split View Sidebar (Liquid Glass chrome, max 2 groups) */}
        {sidebarOpen && (
          <aside
            aria-label="Workspace Sections"
            className="apple-glass apple-glass-text hidden w-[260px] shrink-0 border-r lg:block print:hidden"
          >
            <nav className="sticky top-[56px] max-h-[calc(100vh-56px)] space-y-6 overflow-y-auto p-3.5">
              {GROUPS.map((group) => (
                <div key={group} className="space-y-0.5">
                  <p className="mb-1.5 px-3 text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
                    {group}
                  </p>
                  {TABS.filter((item) => item.group === group).map((item) => {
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
              ))}
            </nav>
          </aside>
        )}

        {/* Solid Grouped Main Content Area */}
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-7">
          <div className="mx-auto max-w-[1360px]">
            <header className="mb-6">
              <h2 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-[var(--label)]">
                {activeMeta.label}
              </h2>
              <p className="mt-1 text-[14px] text-[var(--label-2)]">{activeMeta.shortDesc}</p>
            </header>

            {tab === 'overview' && (
              <OverviewTab
                overview={data}
                onRefresh={loadOverview}
                onNavigate={(nextTab) => setTab(nextTab)}
              />
            )}
            {tab === 'setup' && <RestaurantSetupTab onSaved={loadOverview} />}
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
          </div>
        </main>
      </div>
    </div>
  );
}
