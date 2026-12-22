'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Store,
  Settings,
  LayoutGrid,
  UtensilsCrossed,
  BarChart3,
  Users,
  ShoppingBag,
  ChefHat,
  ExternalLink,
  RefreshCw,
  LogOut,
  Loader2,
  PlayCircle,
  Clock,
  PauseCircle,
} from 'lucide-react';
import { StatusBadge, orderStatusTone } from '@qrdine/ui/Badge';
import { TablesQrPanel } from '@qrdine/ui/restaurant/TablesPaymentsTab';
import { RestaurantSetupTab } from '@/components/admin/RestaurantSetupTab';
import { MenuCatalogStudio } from '@/components/admin/MenuCatalogStudio';
import { SalesReportTab } from '@/components/admin/SalesReportTab';
import { EmployeeManagementTab } from '@/components/admin/EmployeeManagementTab';
import { APP_URLS } from '@qrdine/ui/urls';

type AdminTab = 'setup' | 'layout' | 'menu' | 'sales' | 'employees';

interface OverviewData {
  restaurant: {
    id: string;
    slug: string;
    name: string;
    onboarding_status: string;
    operational_status: string;
  };
  businessDate: string;
  roleCode: string;
}

const TABS: Array<{
  id: AdminTab;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'setup', label: 'Restaurant Setup', shortDesc: 'Profile, theme, tax, checkout rules & branches', icon: Settings },
  { id: 'layout', label: 'Restaurant Layout', shortDesc: 'Floor plan editor, tables, chairs, QR & waiters', icon: LayoutGrid },
  { id: 'menu', label: 'Menu Card', shortDesc: 'Categories, dishes, variants, add-ons & live preview', icon: UtensilsCrossed },
  { id: 'sales', label: 'Sales Report', shortDesc: 'Revenue trends, peak hours, mixes & CSV export', icon: BarChart3 },
  { id: 'employees', label: 'Employees', shortDesc: 'Staff accounts, roles, shifts & attendance', icon: Users },
];

export default function RestaurantAdminPage() {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>('setup');
  const [data, setData] = useState<OverviewData | null>(null);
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
      setData(d);
      setError('');
    } catch {
      setError('Network error loading dashboard');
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
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5]">
        <Loader2 className="h-6 w-6 animate-spin text-[#C2410C]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] px-4">
        <div className="max-w-sm rounded-xl border border-zinc-200 bg-white p-6 text-center">
          <p className="text-sm font-semibold text-rose-700">{error || 'Access denied'}</p>
          <Link href="/login" className="mt-4 inline-block text-sm font-semibold text-[#C2410C] hover:underline">
            Sign in with admin account
          </Link>
        </div>
      </div>
    );
  }

  const rest = data.restaurant;
  const activeMeta = TABS.find((t) => t.id === tab)!;

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-zinc-900">
      {/* Compact Top Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 lg:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#C2410C] text-white">
              <Store className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold text-zinc-900">{rest.name}</h1>
                <StatusBadge tone={orderStatusTone(rest.operational_status)}>
                  {rest.operational_status}
                </StatusBadge>
              </div>
              <p className="text-[10px] text-zinc-500">
                <span className="font-semibold capitalize">{data.roleCode}</span> · Day{' '}
                <span className="font-mono tabular-nums">{data.businessDate}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
              <button
                disabled={statusBusy}
                onClick={() => void setOperationalStatus('open')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                  rest.operational_status === 'open' ? 'bg-emerald-700 text-white' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <PlayCircle className="h-3 w-3" />
                Open
              </button>
              <button
                disabled={statusBusy}
                onClick={() => void setOperationalStatus('busy')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                  rest.operational_status === 'busy' ? 'bg-amber-600 text-white' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Clock className="h-3 w-3" />
                Busy
              </button>
              <button
                disabled={statusBusy}
                onClick={() => void setOperationalStatus('paused')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                  rest.operational_status === 'paused' ? 'bg-rose-700 text-white' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <PauseCircle className="h-3 w-3" />
                Pause
              </button>
            </div>

            <a
              href={APP_URLS.staff}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              <ShoppingBag className="h-3 w-3" />
              POS
            </a>
            <a
              href={APP_URLS.kitchen}
              className="inline-flex h-7 items-center gap-1 rounded-lg bg-zinc-900 px-2.5 text-[11px] font-semibold text-white hover:bg-zinc-800"
            >
              <ChefHat className="h-3 w-3" />
              KDS
            </a>
            <a
              href={`${APP_URLS.customer}/r/${rest.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              Menu
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
            <button
              onClick={() => void loadOverview()}
              aria-label="Refresh"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
            >
              <RefreshCw className="h-3 w-3" />
            </button>
            <button
              onClick={logout}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-200 px-2 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50"
            >
              <LogOut className="h-3 w-3" />
              Out
            </button>
          </div>
        </div>

        {/* Mobile Pill Nav */}
        <div className="border-t border-zinc-100 bg-zinc-50/70 lg:hidden">
          <div className="flex gap-1 overflow-x-auto px-3 py-1.5">
            {TABS.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition ${
                    tab === t.id ? 'bg-[#C2410C] text-white' : 'text-zinc-700 hover:bg-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <div className="flex min-h-[calc(100vh-53px)]">
        {/* Compact 5-item Desktop Sidebar */}
        <aside className="hidden w-52 shrink-0 border-r border-zinc-200 bg-white lg:block print:hidden">
          <nav className="sticky top-[53px] space-y-1 p-3">
            <p className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Admin
            </p>
            {TABS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition ${
                    active
                      ? 'bg-orange-50 font-semibold text-[#C2410C]'
                      : 'text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#C2410C]' : 'text-zinc-400'}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Workspace */}
        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6">
          <div className="mx-auto max-w-[1400px]">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-zinc-200/80 pb-3">
              <div>
                <h2 className="text-base font-bold tracking-tight text-zinc-900">
                  {activeMeta.label}
                </h2>
                <p className="text-xs text-zinc-500">{activeMeta.shortDesc}</p>
              </div>
            </div>

            {tab === 'setup' && <RestaurantSetupTab onSaved={loadOverview} />}
            {tab === 'layout' && <TablesQrPanel />}
            {tab === 'menu' && <MenuCatalogStudio />}
            {tab === 'sales' && <SalesReportTab />}
            {tab === 'employees' && <EmployeeManagementTab />}
          </div>
        </main>
      </div>
    </div>
  );
}
