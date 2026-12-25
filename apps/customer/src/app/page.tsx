import Link from 'next/link';
import { QrCode, ChevronRight, User, UtensilsCrossed, Home, Receipt, Camera, ScanLine } from 'lucide-react';
import { StatusBadge, orderStatusTone } from '@qrdine/ui/Badge';
import { APP_URLS } from '@qrdine/ui/urls';
import { ThemeSwitcher } from '@qrdine/ui/ThemeSwitcher';
import { QuickQrBar } from '@/components/QuickQrBar';

export const dynamic = 'force-dynamic';

interface RestaurantRow {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  operational_status: string;
  onboarding_status: string;
}

async function fetchApprovedRestaurants(): Promise<RestaurantRow[]> {
  const apiUrl = process.env.API_INTERNAL_URL || 'http://localhost:3000';
  try {
    const res = await fetch(`${apiUrl}/api/public/restaurants`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.restaurants) ? data.restaurants : [];
  } catch {
    return [];
  }
}

export default async function CustomerHomePage() {
  const restaurants = await fetchApprovedRestaurants();

  return (
    <div className="min-h-screen pb-28 text-[var(--label)]">
      {/* Liquid Glass Top Bar */}
      <header data-refract="0.55" className="apple-glass apple-glass-text sticky top-0 z-30 border-b">
        <div className="mx-auto flex h-[56px] max-w-[680px] items-center justify-between gap-2 px-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[var(--accent-fill)] text-white">
              <QrCode className="h-[18px] w-[18px]" strokeWidth={2} />
            </div>
            <span className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--label)]">
              QR Dine
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <ThemeSwitcher />
            <Link
              href="/customer/orders"
              aria-label="My Orders and Account"
              className="apple-btn-secondary !min-h-[34px] !px-2.5"
            >
              <User className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Account</span>
            </Link>
          </div>
        </div>
      </header>
      <div className="apple-scroll-edge" aria-hidden="true" />

      <main className="mx-auto max-w-[680px] space-y-6 px-4 pt-8">
        {/* Compact Mobile-App Hero */}
        <section className="px-1 text-center sm:text-left">
          <h1 className="text-[30px] font-semibold leading-[1.12] tracking-[-0.025em] text-[var(--label)] sm:text-[34px]">
            Scan, order, and enjoy.
          </h1>
          <p className="mt-2.5 text-[16px] leading-relaxed text-[var(--label-2)]">
            Open any restaurant menu from your table QR code, customize dishes, pay your way, and track preparation live.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 sm:justify-start">
            <Link
              href="/scan"
              className="apple-btn-primary !min-h-[46px] !rounded-[14px] !px-5 !text-[15px]"
            >
              <Camera className="h-4 w-4" strokeWidth={2} />
              Scan Table QR
            </Link>
            <Link
              href="/q/qr-demo-t1"
              className="apple-btn-secondary !min-h-[46px] !rounded-[14px] !px-4 !text-[15px]"
            >
              Demo Table
            </Link>
            <Link
              href="/login"
              className="apple-btn-secondary !min-h-[46px] !rounded-[14px] !px-4 !text-[15px]"
            >
              Sign In
            </Link>
          </div>
          <div className="mt-5">
            <QuickQrBar />
          </div>
        </section>

        {/* Restaurants Grouped List (iOS Settings-style card) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
              Restaurants
            </h2>
            <span className="text-[12px] tabular-nums text-[var(--label-2)]">
              {restaurants.length} available
            </span>
          </div>

          <div className="apple-card divide-y divide-[var(--separator)] overflow-hidden">
            {restaurants.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <UtensilsCrossed className="mx-auto h-7 w-7 text-[var(--label-3)]" strokeWidth={1.5} />
                <p className="mt-2.5 text-[15px] font-semibold text-[var(--label)]">
                  No Restaurants Available
                </p>
                <p className="mt-1 text-[13px] text-[var(--label-2)]">
                  Scan a table QR code at a participating venue or check back shortly.
                </p>
              </div>
            ) : (
              restaurants.map((r) => (
                <Link
                  key={r.id}
                  href={`/r/${r.slug}`}
                  className="flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 transition hover:bg-[var(--fill-2)]/45 active:bg-[var(--fill-2)]"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] bg-[var(--accent-soft)] text-[16px] font-semibold text-[var(--accent-text)]">
                      {r.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[16px] font-semibold tracking-[-0.01em] text-[var(--label)]">
                        {r.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] text-[var(--label-2)]">
                        <span>{r.city || 'Bangladesh'}</span>
                        <span>·</span>
                        <StatusBadge tone={orderStatusTone(r.operational_status)} className="!px-2 !py-0 !text-[12px]">
                          <span className="capitalize">{r.operational_status}</span>
                        </StatusBadge>
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-[var(--label-3)]" strokeWidth={1.75} />
                </Link>
              ))
            )}
          </div>
        </section>

        {/* Minimal Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 px-1 pt-4 text-[12px] text-[var(--label-2)]">
          <div className="flex flex-wrap gap-4">
            <Link href="/customer/orders" className="hover:text-[var(--accent-text)]">
              My Orders
            </Link>
            <Link href="/register" className="hover:text-[var(--accent-text)]">
              Create Account
            </Link>
          </div>
          <div className="flex flex-wrap gap-3 text-[var(--label-3)]">
            <a href={APP_URLS.admin} className="hover:text-[var(--label)]">Admin</a>
            <a href={APP_URLS.staff} className="hover:text-[var(--label)]">POS</a>
            <a href={APP_URLS.kitchen} className="hover:text-[var(--label)]">KDS</a>
          </div>
        </footer>
      </main>

      {/* Floating Liquid Glass Bottom Tab Bar */}
      <nav
        aria-label="Customer Navigation"
        data-refract="0.9"
        className="apple-glass apple-glass-text fixed inset-x-0 bottom-[calc(10px+env(safe-area-inset-bottom))] z-30 mx-auto flex min-h-[58px] w-[min(92vw,390px)] items-center justify-around rounded-[28px] border px-2 shadow-lg"
      >
        <Link
          href="/"
          className="flex min-h-[44px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-3 text-[11px] font-semibold text-[var(--accent-text)]"
        >
          <Home className="h-[19px] w-[19px]" strokeWidth={1.85} />
          Home
        </Link>
        <Link
          href="/scan"
          className="flex min-h-[44px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-3 text-[11px] font-medium text-[var(--label-2)] transition hover:text-[var(--label)]"
        >
          <ScanLine className="h-[19px] w-[19px]" strokeWidth={1.85} />
          Scan QR
        </Link>
        <Link
          href="/customer/orders"
          className="flex min-h-[44px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-3 text-[11px] font-medium text-[var(--label-2)] transition hover:text-[var(--label)]"
        >
          <Receipt className="h-[19px] w-[19px]" strokeWidth={1.85} />
          Orders
        </Link>
        <Link
          href="/customer/orders?tab=profile"
          className="flex min-h-[44px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-3 text-[11px] font-medium text-[var(--label-2)] transition hover:text-[var(--label)]"
        >
          <User className="h-[19px] w-[19px]" strokeWidth={1.85} />
          Account
        </Link>
      </nav>
    </div>
  );
}
