'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Home,
  QrCode,
  UtensilsCrossed,
  Receipt,
  Gift,
  Gamepad2,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { TierBadge } from '@/components/TierBadge';
import { useCustomerTheme } from '@/lib/theme';
import { readLastRestaurantMenuHref } from '@/lib/lastRestaurant';
import { throttle } from '@/lib/hooks';

const SCROLL_STORAGE_KEY = 'qrdine_scroll_positions_v1';

const CHROMELESS_PREFIXES = [
  '/q/',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/auth/',
  '/checkout/',
  '/maintenance',
];

const CHROMELESS_GAME_ARENAS = [
  '/games/burger-stack',
  '/games/penalty-shootout',
  '/games/tic-tac-toe',
  '/games/uno',
];

function shouldShowPersistentNav(pathname: string): boolean {
  if (!pathname) return true;
  if (CHROMELESS_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return false;
  if (CHROMELESS_GAME_ARENAS.some((prefix) => pathname.startsWith(prefix))) return false;
  return true;
}

function readScrollMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(SCROLL_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function writeScrollPos(key: string, y: number) {
  if (typeof window === 'undefined') return;
  try {
    const map = readScrollMap();
    map[key] = Math.max(0, Math.round(y));
    const keys = Object.keys(map);
    if (keys.length > 40) {
      delete map[keys[0]];
    }
    window.sessionStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota failures
  }
}

export function CustomerAppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const searchParams = useSearchParams();
  const theme = useCustomerTheme();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [menuHref, setMenuHref] = useState('/scan');
  const [bagCount, setBagCount] = useState(0);
  const [memberPoints, setMemberPoints] = useState(0);
  const isPopNavigationRef = useRef(false);

  const routeKey = useMemo(() => {
    const qs = searchParams?.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }, [pathname, searchParams]);

  // Track browser back/forward navigation for exact scroll restoration
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    const onPopState = () => {
      isPopNavigationRef.current = true;
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Save current scroll position (throttled) and restore on return
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const saveCurrent = throttle(() => {
      writeScrollPos(routeKey, window.scrollY);
    }, 120);

    const onPageHide = () => {
      writeScrollPos(routeKey, window.scrollY);
    };

    window.addEventListener('scroll', saveCurrent, { passive: true });
    window.addEventListener('pagehide', onPageHide);

    // Restore saved scroll position when returning to a previously visited page
    const map = readScrollMap();
    const savedY = map[routeKey];
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    if (typeof savedY === 'number' && savedY > 0) {
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedY, behavior: 'instant' as ScrollBehavior });
      });
      retryTimer = setTimeout(() => {
        if (Math.abs(window.scrollY - savedY) > 24) {
          window.scrollTo({ top: savedY, behavior: 'instant' as ScrollBehavior });
        }
      }, 120);
    } else if (!isPopNavigationRef.current) {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    isPopNavigationRef.current = false;

    return () => {
      saveCurrent.cancel();
      window.removeEventListener('scroll', saveCurrent);
      window.removeEventListener('pagehide', onPageHide);
      if (retryTimer) clearTimeout(retryTimer);
      writeScrollPos(routeKey, window.scrollY);
    };
  }, [routeKey]);

  // Read last visited restaurant slug, cart count, and loyalty points from localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncLocalContext = () => {
      try {
        const storedHref = readLastRestaurantMenuHref('');
        if (storedHref) {
          setMenuHref(storedHref);
        } else if (pathname.startsWith('/r/')) {
          const seg = pathname.split('/')[2];
          if (seg) setMenuHref(`/r/${encodeURIComponent(seg)}`);
        } else {
          setMenuHref('/scan');
        }

        const cartRaw = window.localStorage.getItem('qrdine_active_bag_count');
        if (cartRaw) setBagCount(Math.max(0, Number(cartRaw) || 0));

        const ptsRaw = window.localStorage.getItem('qrdine_loyalty_points');
        if (ptsRaw) setMemberPoints(Math.max(0, Number(ptsRaw) || 0));
      } catch {
        // ignore
      }
    };

    syncLocalContext();
    window.addEventListener('storage', syncLocalContext);
    window.addEventListener('qrdine-context-updated', syncLocalContext);
    return () => {
      window.removeEventListener('storage', syncLocalContext);
      window.removeEventListener('qrdine-context-updated', syncLocalContext);
    };
  }, [pathname]);

  const showNav = shouldShowPersistentNav(pathname);

  const isCrispy = theme === 'crispy_flame_cream';
  const isFresh = theme === 'fresh_market_green';

  interface NavItem {
    id: string;
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    active: boolean;
    badge?: number;
  }

  const navItems: NavItem[] = useMemo(
    () => [
      {
        id: 'menu',
        label: 'Menu',
        href: menuHref,
        icon: UtensilsCrossed,
        active: pathname.startsWith('/r/'),
        badge: bagCount > 0 ? bagCount : undefined,
      },
      {
        id: 'games',
        label: 'Games',
        href: '/games',
        icon: Gamepad2,
        active: pathname.startsWith('/games'),
      },
      {
        id: 'scan',
        label: 'Scan',
        href: '/scan',
        icon: QrCode,
        active: pathname.startsWith('/scan') || pathname.startsWith('/q/'),
      },
      {
        id: 'orders',
        label: 'Orders',
        href: '/customer/orders',
        icon: Receipt,
        active: pathname.startsWith('/customer/orders') || pathname.startsWith('/track/'),
      },
      {
        id: 'referrals',
        label: 'Referrals',
        href: '/referrals',
        icon: Gift,
        active: pathname.startsWith('/referrals'),
      },
    ],
    [pathname, menuHref, bagCount]
  );

  const sideExtraItems: NavItem[] = useMemo(
    () => [
      ...(menuHref === '/scan'
        ? [
            {
              id: 'home',
              label: 'Home',
              href: '/',
              icon: Home,
              active: pathname === '/',
            },
          ]
        : []),
      {
        id: 'onboarding',
        label: 'Preferences',
        href: '/onboarding',
        icon: SlidersHorizontal,
        active: pathname.startsWith('/onboarding'),
      },
    ],
    [pathname, menuHref]
  );

  if (!showNav) {
    return (
      <div key={pathname} className="ct-page-transition min-h-screen">
        {children}
      </div>
    );
  }

  const sidebarSurface = isCrispy
    ? 'border-r border-[#EEDBC9] bg-[#FDFCFA] text-[#140905]'
    : isFresh
      ? 'border-r border-[#DCE9DB] bg-white text-[#1C1C1C]'
      : 'border-r border-white/12 bg-[#530901] text-white';

  const activeSideCls = isCrispy
    ? 'bg-[#E3430C] text-white shadow-sm'
    : isFresh
      ? 'bg-[#03A601] text-white shadow-sm'
      : 'bg-[#FF943B] text-black shadow-sm';

  const idleSideCls = isCrispy
    ? 'text-[#733F32] hover:bg-[#FDEFE2]'
    : isFresh
      ? 'text-[#545454] hover:bg-[#E4F7E3]/70'
      : 'text-white/80 hover:bg-white/10 hover:text-white';

  const bottomBarSurface = isCrispy
    ? 'border border-[#EEDBC9] bg-[#FDFCFA]/95 text-[#7B716A] shadow-[0_12px_34px_rgba(20,9,5,0.14)]'
    : isFresh
      ? 'border border-[#DCE9DB] bg-white/95 text-[#545454] shadow-[0_12px_34px_rgba(0,0,0,0.12)]'
      : 'border border-white/14 bg-[#530901]/95 text-white/75 shadow-[0_14px_38px_rgba(0,0,0,0.45)]';

  const liquidDropletCls = isCrispy
    ? 'bg-[#E3430C]/14 border border-[#E3430C]/25'
    : isFresh
      ? 'bg-[#03A601]/14 border border-[#03A601]/25'
      : 'bg-[#FF943B]/18 border border-[#FF943B]/30';

  const activeIndex = navItems.findIndex((item) => item.active);

  const activePopIconCls = isCrispy
    ? 'bg-[#E3430C] text-white ring-4 ring-[#FDFCFA] shadow-[0_8px_18px_rgba(227,67,12,0.38)]'
    : isFresh
      ? 'bg-[#03A601] text-white ring-4 ring-white shadow-[0_8px_18px_rgba(3,166,1,0.32)]'
      : 'bg-[#FF943B] text-black ring-4 ring-[#530901] shadow-[0_8px_20px_rgba(255,148,59,0.42)]';

  const activeTextCls = isCrispy
    ? 'text-[#E3430C] font-bold'
    : isFresh
      ? 'text-[#03A601] font-bold'
      : 'text-[#FF943B] font-bold';

  const brandIconCls = isCrispy
    ? 'h-8 w-8 text-[#E3430C]'
    : isFresh
      ? 'h-8 w-8 text-[#03A601]'
      : 'h-8 w-8 text-[#FF943B]';

  return (
    <div className="flex min-h-screen w-full max-w-full overflow-x-clip">
      {/* Persistent Desktop Sidebar */}
      <aside
        aria-label="Customer Sidebar Navigation"
        className={`hidden md:sticky md:top-0 md:flex md:h-screen md:shrink-0 md:flex-col md:justify-between md:transition-all md:duration-200 ${sidebarSurface} ${
          sidebarCollapsed ? 'md:w-[76px]' : 'md:w-[232px]'
        }`}
      >
        <div className="flex flex-col gap-5 p-3">
          <div className="flex items-center justify-between gap-2 px-1 pt-1">
            <Link href={menuHref !== '/scan' ? menuHref : '/'} className="flex items-center gap-2.5 overflow-hidden">
              <BrandMark className={`${brandIconCls} shrink-0`} />
              {!sidebarCollapsed && (
                <span className="truncate font-display text-[19px] tracking-[0.02em]">
                  QR DINE
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg opacity-70 transition hover:bg-black/10 hover:opacity-100"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          </div>

          <nav className="flex flex-col gap-1" aria-label="Sidebar links">
            {[...navItems, ...sideExtraItems].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`group flex min-h-[40px] items-center gap-3 rounded-xl px-3 text-[13.5px] font-semibold transition-all duration-200 ease-in-out ${
                    item.active ? activeSideCls : idleSideCls
                  }`}
                >
                  <Icon
                    className="h-4.5 w-4.5 shrink-0 transition-transform duration-200 ease-in-out group-hover:scale-110"
                    strokeWidth={item.active ? 2.3 : 1.9}
                  />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  {!sidebarCollapsed && 'badge' in item && item.badge ? (
                    <span className="ml-auto rounded-full bg-black/20 px-2 py-0.5 text-[11px] font-bold">
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>

        {!sidebarCollapsed && (
          <div className="p-3">
            <Link
              href="/customer/orders"
              className={`block rounded-2xl p-3 transition hover:opacity-90 ${
                isCrispy || isFresh
                  ? 'border border-black/10 bg-black/[0.03]'
                  : 'border border-white/12 bg-white/[0.06]'
              }`}
            >
              <TierBadge points={memberPoints} compact lightSurface={isCrispy || isFresh} />
              <p className="mt-1.5 text-[11.5px] opacity-75">
                {memberPoints.toLocaleString()} loyalty pts • View perks
              </p>
            </Link>
          </div>
        )}
      </aside>

      {/* Main Content Area with Follow-Through Page Transition */}
      <div className="ct-shell min-w-0 max-w-full flex-1 overflow-x-clip pb-[112px] md:pb-0">
        <div key={pathname} className="ct-page-transition min-h-screen">
          {children}
        </div>
      </div>

      {/* Persistent Rounded Floating Mobile Bottom Navigation Bar with Liquid Animation */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className={`ct-mobile-bottom-nav fixed bottom-[calc(10px+env(safe-area-inset-bottom))] left-3 right-3 z-30 mx-auto max-w-[460px] rounded-[28px] px-1.5 py-1.5 backdrop-blur-xl md:hidden ${bottomBarSurface}`}
      >
        <div className="relative grid grid-cols-5 items-center">
          {/* Sliding Liquid Droplet Indicator */}
          {activeIndex >= 0 && (
            <div
              aria-hidden="true"
              className="ct-liquid-track pointer-events-none absolute inset-y-0 left-0 w-1/5 p-0.5"
              style={{ transform: `translateX(${activeIndex * 100}%)` }}
            >
              <div
                key={activeIndex}
                className={`ct-liquid-droplet h-full w-full rounded-[22px] ${liquidDropletCls}`}
              />
            </div>
          )}

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.active;
            const isCenterScan = item.id === 'scan';
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className="group relative z-10 flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-[22px] px-1 py-1 transition-all duration-200 ease-in-out active:scale-95"
              >
                {isCenterScan ? (
                  <span
                    className={`relative -mt-6 flex h-12 w-12 items-center justify-center rounded-full transition-all duration-300 ease-in-out ${activePopIconCls} ${
                      isActive ? '-translate-y-1 scale-110' : 'group-hover:-translate-y-0.5 group-hover:scale-105'
                    }`}
                  >
                    <Icon className="h-[22px] w-[22px]" strokeWidth={2.3} />
                  </span>
                ) : (
                  <span
                    className={`ct-nav-icon-wrap relative flex h-9 w-9 items-center justify-center rounded-full ${
                      isActive
                        ? `ct-nav-icon-active ${activePopIconCls}`
                        : 'bg-transparent group-hover:scale-105'
                    }`}
                  >
                    <Icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2.4 : 1.9} />
                    {item.badge ? (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[9.5px] font-bold text-white">
                        {item.badge}
                      </span>
                    ) : null}
                  </span>
                )}
                <span
                  className={`text-[10.5px] leading-none transition-all duration-200 ease-in-out ${
                    isCenterScan
                      ? isActive
                        ? `mt-0.5 ${activeTextCls}`
                        : 'mt-0.5 font-bold opacity-90'
                      : isActive
                        ? `-mt-0.5 ${activeTextCls}`
                        : 'font-medium opacity-80'
                  }`}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
