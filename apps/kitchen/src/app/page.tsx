'use client';

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChefHat,
  Clock,
  Bell,
  Check,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  LogOut,
  Flame,
  ArrowRight,
  KeyRound,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  ListChecks,
  MoreVertical,
  X,
  Timer,
} from 'lucide-react';
import { HelmoraThemeToggle } from '@qrdine/ui/ThemeSwitcher';
import { ChangePasswordModal } from '@qrdine/ui/ChangePasswordModal';
import { useLiveSync } from '@qrdine/ui/useLiveSync';
import {
  computeAllDaySummary,
  filterKdsOrders,
  formatElapsedClock,
  formatOrderDestination,
  getOrderUrgency,
  getTicketProgress,
  type ActivePing,
  type KdsOrder,
  type KdsStation,
  type KdsStatusFilter,
  type KdsUrgency,
} from '@/lib/kdsUtils';

function playKitchenChime(kind: 'order' | 'ping') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = kind === 'ping' ? [987.77, 1318.51, 987.77] : [587.33, 880.0];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.13;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.26);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // autoplay blocked before user interaction
  }
}

const URGENCY_STYLES: Record<
  KdsUrgency,
  {
    bar: string;
    border: string;
    timerBg: string;
    timerText: string;
    label: string;
  }
> = {
  ready: {
    bar: 'bg-emerald-500',
    border: 'border-emerald-500/45',
    timerBg: 'bg-[var(--hm-ok-soft)]',
    timerText: 'text-[var(--hm-ok-text)]',
    label: 'Ready',
  },
  critical: {
    bar: 'bg-rose-500',
    border: 'border-rose-500/60',
    timerBg: 'bg-[var(--hm-danger-soft)]',
    timerText: 'text-[var(--hm-danger-text)]',
    label: 'Urgent',
  },
  warning: {
    bar: 'bg-amber-500',
    border: 'border-amber-500/55',
    timerBg: 'bg-[var(--hm-warn-soft)]',
    timerText: 'text-[var(--hm-warn-text)]',
    label: 'Watch',
  },
  new: {
    bar: 'bg-sky-500',
    border: 'border-sky-500/50',
    timerBg: 'bg-[var(--hm-info-soft)]',
    timerText: 'text-[var(--hm-info-text)]',
    label: 'New',
  },
  normal: {
    bar: 'bg-[#c8f03c]',
    border: 'border-[var(--hm-line)]',
    timerBg: 'bg-[var(--hm-surface-2)]',
    timerText: 'text-[var(--hm-ink)]',
    label: 'Cooking',
  },
};

function formatWallClock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export default function KdsPage() {
  const router = useRouter();
  const [stations, setStations] = useState<KdsStation[]>([]);
  const [selectedStation, setSelectedStation] = useState('');
  const [statusFilter, setStatusFilter] = useState<KdsStatusFilter>('all');
  const [orders, setOrders] = useState<KdsOrder[]>([]);
  const [activePings, setActivePings] = useState<ActivePing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [bigDisplay, setBigDisplay] = useState(false);
  const [allDayOpen, setAllDayOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [pwdBannerMsg, setPwdBannerMsg] = useState('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const pwdPromptedRef = useRef(false);
  const soundOnRef = useRef(true);
  soundOnRef.current = soundOn;
  const seenOrderIdsRef = useRef<Set<string> | null>(null);
  const seenPingIdsRef = useRef<Set<string> | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const savedSound = localStorage.getItem('qrdine-kds-sound');
      if (savedSound === 'off') setSoundOn(false);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setBigDisplay(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const toggleSound = useCallback(() => {
    setSoundOn((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('qrdine-kds-sound', next ? 'on' : 'off');
      } catch {
        // ignore storage errors
      }
      if (next) playKitchenChime('order');
      return next;
    });
  }, []);

  const toggleBigDisplay = useCallback(() => {
    setBigDisplay((prev) => {
      const next = !prev;
      try {
        if (next && !document.fullscreenElement) {
          void document.documentElement.requestFullscreen?.().catch(() => {});
        } else if (!next && document.fullscreenElement) {
          void document.exitFullscreen?.().catch(() => {});
        }
      } catch {
        // visual big-display mode still works even if fullscreen API is unavailable
      }
      return next;
    });
  }, []);

  const fetchQueue = useCallback(async () => {
    try {
      const qs = selectedStation ? `?station=${encodeURIComponent(selectedStation)}` : '';
      const res = await fetch(`/api/restaurant/kds${qs}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (res.status === 401) {
        router.replace('/login');
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load kitchen queue');
        return;
      }
      setStations(data.stations || []);
      const sortedOrders: KdsOrder[] = Array.isArray(data.orders)
        ? [...data.orders].sort(
            (a: KdsOrder, b: KdsOrder) =>
              new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          )
        : [];
      const pings: ActivePing[] = Array.isArray(data.activePings) ? data.activePings : [];

      const orderIds = new Set(sortedOrders.map((o) => o.id));
      const pingIds = new Set(pings.map((p) => p.id));
      if (seenOrderIdsRef.current !== null && seenPingIdsRef.current !== null && soundOnRef.current) {
        let hasNewPing = false;
        for (const id of pingIds) {
          if (!seenPingIdsRef.current.has(id)) {
            hasNewPing = true;
            break;
          }
        }
        if (hasNewPing) {
          playKitchenChime('ping');
        } else {
          for (const id of orderIds) {
            if (!seenOrderIdsRef.current.has(id)) {
              playKitchenChime('order');
              break;
            }
          }
        }
      }
      seenOrderIdsRef.current = orderIds;
      seenPingIdsRef.current = pingIds;

      setOrders(sortedOrders);
      setActivePings(pings);
      setError('');
    } catch {
      setError('Connection error loading KDS');
    } finally {
      setLoading(false);
    }
  }, [selectedStation, router]);

  useEffect(() => {
    const initId = setTimeout(() => {
      void fetchQueue();
      fetch('/api/auth/me', { credentials: 'include', cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((me) => {
          if (!me?.user) return;
          const mustChange = Boolean(me.user.mustChangePassword);
          setMustChangePassword(mustChange);
          if (mustChange && !pwdPromptedRef.current) {
            pwdPromptedRef.current = true;
            setPwdModalOpen(true);
          }
        })
        .catch(() => {});
    }, 0);

    const tick = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearTimeout(initId);
      window.clearInterval(tick);
    };
  }, [fetchQueue]);

  useLiveSync({
    onSync: fetchQueue,
    intervalMs: 3000,
    sseUrl: '/api/realtime/kds',
    sseEvent: 'kds_event',
    onSseStatusChange: setConnected,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'f') toggleBigDisplay();
      else if (key === 's') setAllDayOpen((v) => !v);
      else if (key === 'm') toggleSound();
      else if (key === '1') setStatusFilter('all');
      else if (key === '2') setStatusFilter('new');
      else if (key === '3') setStatusFilter('cooking');
      else if (key === '4') setStatusFilter('ready');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleBigDisplay, toggleSound]);

  async function updateItemStatus(
    orderId: string,
    orderItemId: string,
    itemStatus: 'pending' | 'preparing' | 'ready'
  ) {
    setBusyId(orderItemId);
    try {
      await fetch('/api/restaurant/kds', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, orderItemId, itemStatus }),
      });
      await fetchQueue();
    } finally {
      setBusyId(null);
    }
  }

  async function updateOrderStatus(
    orderId: string,
    nextOrderStatus: 'accepted' | 'preparing' | 'delayed' | 'ready' | 'collected'
  ) {
    setBusyId(orderId);
    try {
      await fetch('/api/restaurant/kds', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, nextOrderStatus }),
      });
      await fetchQueue();
    } finally {
      setBusyId(null);
    }
  }

  async function acknowledgePing(orderId: string) {
    setBusyId(`ping-${orderId}`);
    try {
      await fetch(`/api/restaurant/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ack_ping' }),
      });
      await fetchQueue();
    } finally {
      setBusyId(null);
    }
  }

  async function bumpEta(order: KdsOrder, extraMinutes: number) {
    setBusyId(order.id);
    const nextMinutes = Math.min(180, Math.max(5, (Number(order.estimated_prep_minutes) || 15) + extraMinutes));
    try {
      await fetch(`/api/restaurant/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'adjust_eta', etaMinutes: nextMinutes }),
      });
      await fetchQueue();
    } finally {
      setBusyId(null);
    }
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  const counts = useMemo(() => {
    const c = { all: orders.length, new: 0, cooking: 0, ready: 0 };
    for (const o of orders) {
      if (o.status === 'submitted' || o.status === 'awaiting_verification' || o.status === 'accepted') c.new++;
      else if (o.status === 'preparing' || o.status === 'delayed') c.cooking++;
      else if (o.status === 'ready') c.ready++;
    }
    return c;
  }, [orders]);

  const visibleOrders = useMemo(
    () => filterKdsOrders(orders, statusFilter),
    [orders, statusFilter]
  );

  const allDayRows = useMemo(() => computeAllDaySummary(orders), [orders]);
  const totalPendingUnits = useMemo(
    () => allDayRows.reduce((sum, r) => sum + r.pendingQty, 0),
    [allDayRows]
  );

  const gridColsClass = bigDisplay
    ? allDayOpen
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4'
    : allDayOpen
    ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4'
    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 min-[1920px]:grid-cols-5';

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--hm-bg)] text-[var(--hm-ink)]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-[var(--hm-brand)]" />
          <p className="text-sm font-medium text-[var(--hm-muted)]">Loading Kitchen Display...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--hm-bg)] text-[var(--hm-ink)]">
      {/* FULL-BLEED KDS COMMAND HEADER */}
      <header className="sticky top-0 z-30 border-b border-[var(--hm-line)] bg-[var(--hm-surface)]/95 backdrop-blur-md">
        <div className="flex h-14 items-center justify-between gap-2 px-3 sm:h-16 sm:px-5 lg:px-6">
          {/* Brand + Live Status + Digital Clock */}
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--hm-ink)] text-[var(--hm-surface)] sm:h-10 sm:w-10">
              <ChefHat className="h-5 w-5" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-[14px] font-bold tracking-[-0.02em] text-[var(--hm-ink)] sm:text-[16px]">
                  Kitchen Display
                </h1>
                <span
                  title={connected ? 'Realtime SSE connected' : 'Live sync active (3s)'}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--hm-ok-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--hm-ok-text)]"
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-500 animate-pulse' : 'bg-emerald-500'}`} />
                  Live
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--hm-muted)] tabular-nums sm:text-[12px]">
                <span>{formatWallClock(nowMs)}</span>
                <span>·</span>
                <span>{orders.length} active</span>
              </div>
            </div>
          </div>

          {/* Right Action Controls */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundOn ? 'Mute sound alerts' : 'Enable sound alerts'}
              aria-pressed={soundOn}
              title={soundOn ? 'Sound alerts ON (M)' : 'Sound alerts muted (M)'}
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition sm:h-10 sm:w-10 ${
                soundOn
                  ? 'border-[var(--hm-line)] bg-[var(--hm-surface-2)] text-[var(--hm-ink)] hover:border-[var(--hm-ink)]/30'
                  : 'border-[var(--hm-danger-soft)] bg-[var(--hm-danger-soft)] text-[var(--hm-danger-text)]'
              }`}
            >
              {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setAllDayOpen((v) => !v)}
              aria-pressed={allDayOpen}
              title="Toggle All-Day Prep summary (S)"
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-[12px] font-semibold transition sm:h-10 sm:px-3 ${
                allDayOpen
                  ? 'border-[var(--hm-ink)] bg-[var(--hm-ink)] text-[var(--hm-surface)]'
                  : 'border-[var(--hm-line)] bg-[var(--hm-surface-2)] text-[var(--hm-ink)] hover:border-[var(--hm-ink)]/30'
              }`}
            >
              <ListChecks className="h-4 w-4 shrink-0" />
              <span className="hidden md:inline">Prep</span>
              {totalPendingUnits > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none font-bold tabular-nums ${
                    allDayOpen
                      ? 'bg-[#c8f03c] text-[#16181d]'
                      : 'bg-[var(--hm-accent-soft)] text-[var(--hm-accent-text)]'
                  }`}
                >
                  {totalPendingUnits}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleBigDisplay}
              aria-pressed={bigDisplay}
              aria-label={bigDisplay ? 'Exit Big Display mode' : 'Enter Big Display mode'}
              title={bigDisplay ? 'Exit Big Display / Fullscreen (F)' : 'Big Display / Fullscreen (F)'}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-[12px] font-semibold transition sm:h-10 sm:px-3 ${
                bigDisplay
                  ? 'border-[var(--hm-brand)] bg-[var(--hm-brand)] text-white'
                  : 'border-[var(--hm-line)] bg-[var(--hm-surface-2)] text-[var(--hm-ink)] hover:border-[var(--hm-ink)]/30'
              }`}
            >
              {bigDisplay ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              <span className="hidden lg:inline">{bigDisplay ? 'Normal' : 'Big Screen'}</span>
            </button>

            <HelmoraThemeToggle />

            {/* Compact Account Menu (secondary actions tucked cleanly away) */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Account menu"
                aria-expanded={menuOpen}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--hm-line)] bg-[var(--hm-surface-2)] text-[var(--hm-ink)] transition hover:border-[var(--hm-ink)]/30 sm:h-10 sm:w-10"
              >
                <MoreVertical className="h-4 w-4" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 mt-2 w-48 rounded-xl border border-[var(--hm-line)] bg-[var(--hm-surface)] p-1.5 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setPwdBannerMsg('');
                      setPwdModalOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium text-[var(--hm-ink)] hover:bg-[var(--hm-surface-2)]"
                  >
                    <KeyRound className="h-4 w-4 text-[var(--hm-muted)]" />
                    Change Password
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      void logout();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium text-[var(--hm-danger-text)] hover:bg-[var(--hm-danger-soft)]"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Filter Bar: Status Buckets + Kitchen Stations (horizontally scrollable on mobile) */}
        <div className="flex items-center gap-2 overflow-x-auto border-t border-[var(--hm-line-soft)] px-3 py-2 sm:px-5 lg:px-6">
          <div role="group" aria-label="Order status filters" className="flex shrink-0 items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All', count: counts.all },
                { id: 'new', label: 'New', count: counts.new },
                { id: 'cooking', label: 'Cooking', count: counts.cooking },
                { id: 'ready', label: 'Ready', count: counts.ready },
              ] as const
            ).map((item) => {
              const active = statusFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(item.id)}
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition ${
                    active
                      ? 'bg-[var(--hm-ink)] text-[var(--hm-surface)]'
                      : 'bg-[var(--hm-surface-2)] text-[var(--hm-muted)] hover:text-[var(--hm-ink)]'
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] leading-none font-bold tabular-nums ${
                      active ? 'bg-[#c8f03c] text-[#16181d]' : 'bg-[var(--hm-surface)] text-[var(--hm-ink)]'
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          {stations.length > 0 && (
            <>
              <span className="h-5 w-px shrink-0 bg-[var(--hm-line)]" />
              <div role="group" aria-label="Kitchen stations" className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={selectedStation === ''}
                  onClick={() => setSelectedStation('')}
                  className={`h-9 shrink-0 rounded-full border px-3 text-[12.5px] font-semibold transition ${
                    selectedStation === ''
                      ? 'border-[var(--hm-brand)] bg-[var(--hm-brand-soft)] text-[var(--hm-brand-text)]'
                      : 'border-[var(--hm-line)] bg-[var(--hm-surface)] text-[var(--hm-muted)] hover:text-[var(--hm-ink)]'
                  }`}
                >
                  All Stations
                </button>
                {stations.map((st) => {
                  const active = selectedStation === st.code;
                  return (
                    <button
                      key={st.code}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedStation(st.code)}
                      className={`h-9 shrink-0 rounded-full border px-3 text-[12.5px] font-semibold transition ${
                        active
                          ? 'border-[var(--hm-brand)] bg-[var(--hm-brand-soft)] text-[var(--hm-brand-text)]'
                          : 'border-[var(--hm-line)] bg-[var(--hm-surface)] text-[var(--hm-muted)] hover:text-[var(--hm-ink)]'
                      }`}
                    >
                      {st.name}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </header>

      {/* BODY: TICKET BOARD + OPTIONAL ALL-DAY PREP DOCK */}
      <div className="flex flex-1 min-h-0">
        <main className="min-w-0 flex-1 px-3 py-4 sm:px-5 sm:py-5 lg:px-6">
          {mustChangePassword && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-[var(--hm-warn-soft)] px-4 py-3 text-sm text-[var(--hm-warn-text)]">
              <div className="flex items-center gap-2 font-medium">
                <KeyRound className="h-4 w-4 shrink-0" />
                <span>Temporary password active. Update it to secure this kitchen display.</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPwdBannerMsg('');
                  setPwdModalOpen(true);
                }}
                className="min-h-[38px] rounded-lg bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                Change Password
              </button>
            </div>
          )}

          {pwdBannerMsg && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-[var(--hm-ok-soft)] px-4 py-3 text-sm font-medium text-[var(--hm-ok-text)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{pwdBannerMsg}</span>
            </div>
          )}

          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-[var(--hm-danger-soft)] px-4 py-3 text-sm font-medium text-[var(--hm-danger-text)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* URGENT CUSTOMER PING STRIP */}
          {activePings.length > 0 && (
            <section
              aria-label="Customer pings"
              className="mb-4 rounded-2xl border-2 border-amber-500/60 bg-[var(--hm-warn-soft)] p-3 sm:p-4"
            >
              <div className="mb-2.5 flex items-center gap-2 text-[12px] font-bold tracking-wider text-[var(--hm-warn-text)] uppercase">
                <Bell className="h-4 w-4 animate-bounce" />
                <span>Guest Check-In ({activePings.length})</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {activePings.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-[var(--hm-surface)] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-base font-bold text-[var(--hm-ink)] tabular-nums">
                        #{p.token_number}
                      </p>
                      <p className="truncate text-xs text-[var(--hm-muted)]">{p.reason}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void acknowledgePing(p.order_id)}
                      disabled={busyId === `ping-${p.order_id}`}
                      className="min-h-[42px] shrink-0 rounded-xl bg-amber-500 px-3.5 text-xs font-bold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-50"
                    >
                      Acknowledge
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* TICKET GRID */}
          {visibleOrders.length === 0 ? (
            <div className="flex min-h-[55vh] flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--hm-line)] bg-[var(--hm-surface)] p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--hm-surface-2)] text-[var(--hm-muted)]">
                <ChefHat className="h-7 w-7" />
              </div>
              <p className="mt-4 text-lg font-bold text-[var(--hm-ink)]">
                {orders.length === 0 ? 'All caught up — kitchen is clear' : 'No tickets in this filter'}
              </p>
              <p className="mt-1 max-w-sm text-sm text-[var(--hm-muted)]">
                {orders.length === 0
                  ? 'New approved orders appear here automatically in real time.'
                  : 'Switch back to All to view every active kitchen ticket.'}
              </p>
              {statusFilter !== 'all' && orders.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className="mt-4 min-h-[44px] rounded-xl bg-[var(--hm-ink)] px-5 text-sm font-semibold text-[var(--hm-surface)]"
                >
                  Show All ({orders.length})
                </button>
              )}
            </div>
          ) : (
            <div className={`grid gap-3.5 sm:gap-4 ${gridColsClass}`}>
              {visibleOrders.map((ord) => {
                const urgency = getOrderUrgency(ord, nowMs);
                const us = URGENCY_STYLES[urgency];
                const elapsed = formatElapsedClock(ord.created_at, nowMs);
                const progress = getTicketProgress(ord);
                const destination = formatOrderDestination(ord);

                return (
                  <article
                    key={ord.id}
                    className={`flex flex-col overflow-hidden rounded-2xl border bg-[var(--hm-surface)] shadow-sm transition ${us.border}`}
                  >
                    {/* Semantic Urgency Top Accent Bar */}
                    <div className={`h-1.5 w-full ${us.bar}`} />

                    {/* Ticket Header */}
                    <div className="flex items-start justify-between gap-2 border-b border-[var(--hm-line-soft)] px-4 py-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`font-mono leading-none font-bold tracking-tight text-[var(--hm-ink)] tabular-nums ${
                              bigDisplay ? 'text-3xl sm:text-4xl' : 'text-2xl sm:text-[26px]'
                            }`}
                          >
                            #{ord.token_number}
                          </span>
                          {ord.priority > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--hm-danger-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--hm-danger-text)] uppercase">
                              <Flame className="h-3 w-3" /> Rush
                            </span>
                          )}
                          {ord.has_active_ping && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--hm-warn-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--hm-warn-text)] uppercase">
                              <Bell className="h-3 w-3" /> Ping
                            </span>
                          )}
                        </div>
                        <p
                          className={`mt-1.5 truncate font-semibold text-[var(--hm-muted)] ${
                            bigDisplay ? 'text-base' : 'text-[13px]'
                          }`}
                        >
                          {destination}
                          {ord.status === 'delayed' && (
                            <span className="ml-2 text-[var(--hm-danger-text)]">· Delayed</span>
                          )}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono font-bold tabular-nums ${us.timerBg} ${us.timerText} ${
                            bigDisplay ? 'text-base' : 'text-sm'
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                          {elapsed}
                        </span>
                        <span className="font-mono text-[11px] font-medium text-[var(--hm-muted)] tabular-nums">
                          {progress.readyCount}/{progress.totalCount} done
                        </span>
                      </div>
                    </div>

                    {/* Slim Prep Progress Bar */}
                    <div className="h-1 w-full bg-[var(--hm-surface-2)]">
                      <div
                        style={{ width: `${progress.pct}%` }}
                        className={`h-full transition-all duration-300 ${
                          progress.pct === 100 ? 'bg-emerald-500' : 'bg-[var(--hm-brand)]'
                        }`}
                      />
                    </div>

                    {/* Order Note (only if present) */}
                    {ord.notes && (
                      <div className="mx-3 mt-3 rounded-xl border border-amber-500/35 bg-[var(--hm-warn-soft)] px-3 py-2 text-[12.5px] font-medium text-[var(--hm-warn-text)]">
                        <span className="font-bold uppercase tracking-wide">Note:</span> {ord.notes}
                      </div>
                    )}

                    {/* Tappable Dish Checklist */}
                    <div className="flex-1 space-y-2 p-3">
                      {ord.items.map((it) => {
                        const isReady = it.item_status === 'ready';
                        const isCancelled = it.item_status === 'cancelled';
                        const busy = busyId === it.id;

                        return (
                          <button
                            key={it.id}
                            type="button"
                            disabled={busy || isCancelled}
                            onClick={() =>
                              void updateItemStatus(
                                ord.id,
                                it.id,
                                isReady ? 'preparing' : 'ready'
                              )
                            }
                            className={`flex min-h-[50px] w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.99] disabled:opacity-50 ${
                              isReady
                                ? 'border-emerald-500/35 bg-[var(--hm-ok-soft)]/70'
                                : 'border-[var(--hm-line-soft)] bg-[var(--hm-surface-2)]/70 hover:border-[var(--hm-ink)]/30'
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-7 min-w-[30px] shrink-0 items-center justify-center rounded-lg px-1.5 font-mono font-bold tabular-nums ${
                                bigDisplay ? 'text-base' : 'text-[14px]'
                              } ${
                                isReady
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-[var(--hm-ink)] text-[var(--hm-surface)]'
                              }`}
                            >
                              {it.quantity}×
                            </span>

                            <div className="min-w-0 flex-1">
                              <p
                                className={`font-semibold leading-snug ${
                                  bigDisplay ? 'text-[17px]' : 'text-[15px]'
                                } ${
                                  isReady || isCancelled
                                    ? 'line-through text-[var(--hm-muted)]'
                                    : 'text-[var(--hm-ink)]'
                                }`}
                              >
                                {it.item_name_snapshot}
                              </p>
                              {it.variant_name_snapshot && (
                                <p className={`text-[var(--hm-muted)] ${bigDisplay ? 'text-sm' : 'text-xs'}`}>
                                  {it.variant_name_snapshot}
                                </p>
                              )}
                              {it.modifiers?.length > 0 && (
                                <p className={`font-medium text-[var(--hm-muted)] ${bigDisplay ? 'text-sm' : 'text-xs'}`}>
                                  + {it.modifiers.join(', ')}
                                </p>
                              )}
                              {it.special_instructions && (
                                <p
                                  className={`mt-1 inline-block rounded-md bg-[var(--hm-warn-soft)] px-2 py-0.5 font-semibold text-[var(--hm-warn-text)] ${
                                    bigDisplay ? 'text-[13px]' : 'text-xs'
                                  }`}
                                >
                                  {it.special_instructions}
                                </p>
                              )}
                            </div>

                            <span
                              aria-hidden="true"
                              className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition ${
                                isReady
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-[var(--hm-line)] bg-[var(--hm-surface)] text-transparent'
                              }`}
                            >
                              {busy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--hm-muted)]" />
                              ) : (
                                <Check className="h-4 w-4" strokeWidth={2.5} />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Ticket Footer Action Bar (48px touch targets) */}
                    <div className="border-t border-[var(--hm-line-soft)] bg-[var(--hm-surface-2)]/40 p-3">
                      {['submitted', 'awaiting_verification'].includes(ord.status) && (
                        <button
                          type="button"
                          onClick={() => void updateOrderStatus(ord.id, 'accepted')}
                          disabled={busyId === ord.id}
                          className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-sky-600 font-bold text-white transition hover:bg-sky-500 disabled:opacity-50 ${
                            bigDisplay ? 'text-base' : 'text-sm'
                          }`}
                        >
                          <CheckCircle2 className="h-5 w-5" />
                          Accept Ticket
                        </button>
                      )}

                      {ord.status === 'accepted' && (
                        <button
                          type="button"
                          onClick={() => void updateOrderStatus(ord.id, 'preparing')}
                          disabled={busyId === ord.id}
                          className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--hm-ink)] font-bold text-[var(--hm-surface)] transition hover:opacity-90 disabled:opacity-50 ${
                            bigDisplay ? 'text-base' : 'text-sm'
                          }`}
                        >
                          <ChefHat className="h-5 w-5" />
                          Start Cooking
                        </button>
                      )}

                      {['preparing', 'delayed'].includes(ord.status) && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void bumpEta(ord, 5)}
                            disabled={busyId === ord.id}
                            title={`Current ETA ${ord.estimated_prep_minutes}m — add 5 min`}
                            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1 rounded-xl border border-[var(--hm-line)] bg-[var(--hm-surface)] px-3 font-mono text-xs font-bold text-[var(--hm-ink)] transition hover:bg-[var(--hm-surface-2)] disabled:opacity-50"
                          >
                            <Timer className="h-3.5 w-3.5" />
                            +5m
                          </button>
                          <button
                            type="button"
                            onClick={() => void updateOrderStatus(ord.id, 'delayed')}
                            disabled={busyId === ord.id || ord.status === 'delayed'}
                            className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-xl border border-amber-500/45 bg-[var(--hm-warn-soft)] px-3 text-xs font-bold text-[var(--hm-warn-text)] transition hover:brightness-95 disabled:opacity-45"
                          >
                            Delay
                          </button>
                          <button
                            type="button"
                            onClick={() => void updateOrderStatus(ord.id, 'ready')}
                            disabled={busyId === ord.id}
                            className={`flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 font-bold text-white transition hover:bg-emerald-500 disabled:opacity-50 ${
                              bigDisplay ? 'text-base' : 'text-sm'
                            }`}
                          >
                            <CheckCircle2 className="h-5 w-5 shrink-0" />
                            Mark Ready
                          </button>
                        </div>
                      )}

                      {ord.status === 'ready' && (
                        <button
                          type="button"
                          onClick={() => void updateOrderStatus(ord.id, 'collected')}
                          disabled={busyId === ord.id}
                          className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--hm-brand)] font-bold text-white transition hover:brightness-110 disabled:opacity-50 ${
                            bigDisplay ? 'text-base' : 'text-sm'
                          }`}
                        >
                          <ArrowRight className="h-5 w-5" />
                          Bump / Collected
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </main>

        {/* ALL-DAY PREP SUMMARY — Docked on xl+, slide-over drawer on mobile/tablet */}
        {allDayOpen && (
          <>
            <div
              onClick={() => setAllDayOpen(false)}
              className="fixed inset-0 z-40 bg-black/45 xl:hidden"
            />
            <aside className="fixed inset-y-0 right-0 z-50 flex w-[300px] max-w-[88vw] flex-col border-l border-[var(--hm-line)] bg-[var(--hm-surface)] shadow-2xl xl:static xl:z-auto xl:w-[300px] xl:shadow-none">
              <div className="flex items-center justify-between border-b border-[var(--hm-line)] px-4 py-3.5">
                <div>
                  <h2 className="text-[14px] font-bold text-[var(--hm-ink)]">All-Day Prep</h2>
                  <p className="text-[12px] text-[var(--hm-muted)] tabular-nums">
                    {totalPendingUnits} unit{totalPendingUnits === 1 ? '' : 's'} remaining
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAllDayOpen(false)}
                  aria-label="Close All-Day Prep"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--hm-muted)] hover:bg-[var(--hm-surface-2)] hover:text-[var(--hm-ink)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto overscroll-contain p-3">
                {allDayRows.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[var(--hm-muted)]">
                    Nothing waiting to cook.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {allDayRows.map((row) => (
                      <div
                        key={row.key}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--hm-line-soft)] bg-[var(--hm-surface-2)]/70 px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-semibold text-[var(--hm-ink)]">
                            {row.name}
                          </p>
                          {row.variant && (
                            <p className="truncate text-[11.5px] text-[var(--hm-muted)]">{row.variant}</p>
                          )}
                        </div>
                        <div className="shrink-0 text-right font-mono tabular-nums">
                          <span
                            className={`inline-flex min-w-[34px] justify-center rounded-lg px-2 py-0.5 text-sm font-bold ${
                              row.pendingQty > 0
                                ? 'bg-[var(--hm-ink)] text-[var(--hm-surface)]'
                                : 'bg-[var(--hm-ok-soft)] text-[var(--hm-ok-text)]'
                            }`}
                          >
                            {row.pendingQty}
                          </span>
                          {row.readyQty > 0 && (
                            <p className="mt-0.5 text-[10px] text-[var(--hm-muted)]">
                              /{row.totalQty} tot
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          </>
        )}
      </div>

      <ChangePasswordModal
        open={pwdModalOpen}
        forced={mustChangePassword}
        onClose={() => setPwdModalOpen(false)}
        onChanged={() => {
          setMustChangePassword(false);
          setPwdBannerMsg('Password updated successfully.');
        }}
      />
    </div>
  );
}
