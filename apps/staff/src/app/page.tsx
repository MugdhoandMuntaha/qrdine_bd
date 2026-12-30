'use client';

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  ShoppingBag,
  QrCode,
  CreditCard,
  Store,
  ChefHat,
  RefreshCw,
  LogOut,
  Loader2,
  ExternalLink,
  CheckCircle2,
  Clock,
  PauseCircle,
  PlayCircle,
  Bell,
  Volume2,
  VolumeX,
  UtensilsCrossed,
  Droplets,
  Receipt,
  Sparkles,
  PanelLeft,
  ChevronsUpDown,
  Search,
  Plus,
  ArrowUpRight,
  Menu as MenuIcon,
  X,
  TrendingUp,
  Send,
  XCircle,
  MoreHorizontal,
  ArrowLeft,
  KeyRound,
} from 'lucide-react';
import { PosOrderPanel } from '@qrdine/ui/restaurant/PosMenuTab';
import { TablesQrPanel, PaymentsClosingPanel } from '@qrdine/ui/restaurant/TablesPaymentsTab';
import { APP_URLS } from '@qrdine/ui/urls';
import { HelmoraThemeToggle } from '@qrdine/ui/ThemeSwitcher';
import { ChangePasswordModal } from '@qrdine/ui/ChangePasswordModal';
import { useLiveSync } from '@qrdine/ui/useLiveSync';

function fmt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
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

function formatElapsed(iso: string, nowMs: number): string {
  const diffMin = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  const rem = diffMin % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

function playAlertChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(660, now);
    gain1.gain.setValueAtTime(0.001, now);
    gain1.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.24);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880, now + 0.14);
    gain2.gain.setValueAtTime(0.001, now + 0.14);
    gain2.gain.exponentialRampToValueAtTime(0.14, now + 0.16);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.14);
    osc2.stop(now + 0.44);

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore autoplay/audio restriction failures
  }
}

function pillClasses(status: string): { cls: string; dot: string } {
  const s = status.toLowerCase();
  if (['ready', 'paid', 'completed', 'collected', 'open', 'approved'].includes(s)) {
    return { cls: 'hm-pill hm-pill-ok', dot: 'var(--hm-ok-dot)' };
  }
  if (['preparing', 'accepted', 'submitted'].includes(s)) {
    return { cls: 'hm-pill hm-pill-info', dot: 'var(--hm-info-dot)' };
  }
  if (['pending', 'awaiting_verification', 'busy', 'delayed'].includes(s)) {
    return { cls: 'hm-pill hm-pill-warn', dot: 'var(--hm-warn-dot)' };
  }
  if (['cancelled', 'rejected', 'failed', 'paused'].includes(s)) {
    return { cls: 'hm-pill hm-pill-danger', dot: 'var(--hm-danger-dot)' };
  }
  return { cls: 'hm-pill', dot: 'var(--hm-muted)' };
}

const AVATAR_TONES = [
  'bg-[#ecfabd] text-[#485616]',
  'bg-[#fcebd4] text-[#79572a]',
  'bg-[#eaefe5] text-[#32580f]',
  'bg-[#e4f2f7] text-[#1b6582]',
];

type StaffTab = 'orders' | 'pos' | 'tables' | 'payments' | 'more';
type ScopeFilter = 'all' | 'mine';
type StatusFilter = 'all' | 'ready' | 'new' | 'preparing' | 'unpaid_served';

interface OrderItemSummary {
  id: string;
  order_id: string;
  item_name_snapshot: string;
  variant_name_snapshot: string | null;
  quantity: number;
  item_status: string;
  special_instructions: string | null;
}

interface ActiveOrder {
  id: string;
  token_number: string;
  order_source: string;
  status: string;
  payment_status: string;
  payment_method: string;
  total_poisha: number | string;
  notes: string | null;
  table_id: string | null;
  table_number: string | null;
  table_name: string | null;
  assigned_waiter_user_id: string | null;
  has_active_ping: boolean;
  created_at: string;
  items?: OrderItemSummary[];
}

interface ServiceRequestItem {
  id: string;
  table_id: string | null;
  request_type: string;
  note: string | null;
  status: string;
  created_at: string;
  table_number: string | null;
  table_name: string | null;
  assigned_waiter_user_id: string | null;
}

interface OverviewData {
  restaurant: {
    id: string;
    slug: string;
    name: string;
    onboarding_status: string;
    operational_status: string;
  };
  businessDate: string;
  userId?: string;
  roleCode: string;
  permissions?: string[];
  kpi: {
    todayOrders: number;
    activeOrders: number;
    todayGrossPoisha: number;
    todayPaidPoisha: number;
    pendingCashCount: number;
    openServiceRequests: number;
  };
  activeOrders: ActiveOrder[];
  openServiceRequestsList?: ServiceRequestItem[];
}

const REQUEST_LABELS: Record<string, string> = {
  call_waiter: 'Call Waiter',
  water: 'Water',
  bill: 'Bill Please',
  cutlery: 'Cutlery',
  other: 'Assistance',
};

const TAB_DESCRIPTIONS: Record<StaffTab, string> = {
  orders: 'Real-time guest calls, kitchen-ready dishes, and table checklists',
  pos: 'Take manual dine-in or takeaway orders directly from the floor',
  tables: 'Table assignments, live status, and printable QR tent codes',
  payments: 'Verify pending counter cash payments and close out the shift',
  more: 'Tables & QR, cash closing, floor overview metrics, and quick portals',
};

function requestIcon(type: string) {
  switch (type) {
    case 'water':
      return <Droplets className="h-3.5 w-3.5" strokeWidth={1.9} />;
    case 'bill':
      return <Receipt className="h-3.5 w-3.5" strokeWidth={1.9} />;
    case 'cutlery':
      return <UtensilsCrossed className="h-3.5 w-3.5" strokeWidth={1.9} />;
    default:
      return <Bell className="h-3.5 w-3.5" strokeWidth={1.9} />;
  }
}

export default function StaffPortalPage() {
  const router = useRouter();
  const [tab, setTab] = useState<StaffTab>('orders');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [scope, setScope] = useState<ScopeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [pwdBannerMsg, setPwdBannerMsg] = useState('');

  const tabInitializedRef = useRef(false);
  const pwdPromptedRef = useRef(false);
  const seenReadyIdsRef = useRef<Set<string> | null>(null);
  const seenRequestIdsRef = useRef<Set<string> | null>(null);
  const soundOnRef = useRef(true);
  soundOnRef.current = soundOn;
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('qrdine-staff-sound');
      if (saved === 'off') setSoundOn(false);
    } catch {
      // ignore storage errors
    }
  }, []);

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

  const toggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('qrdine-staff-sound', next ? 'on' : 'off');
      } catch {
        // ignore storage errors
      }
      if (next) playAlertChime();
      return next;
    });
  };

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
      const d: OverviewData & { error?: string } = await res.json();
      if (!res.ok) {
        setError(d.error || 'Could not load staff workspace');
        return;
      }
      setData(d);
      setError('');
      const readyIds = new Set(
        (d.activeOrders ?? []).filter((o) => o.status === 'ready').map((o) => o.id)
      );
      const reqIds = new Set((d.openServiceRequestsList ?? []).map((sr) => sr.id));
      if (seenReadyIdsRef.current !== null && seenRequestIdsRef.current !== null) {
        let hasNewAlert = false;
        for (const id of readyIds) {
          if (!seenReadyIdsRef.current.has(id)) {
            hasNewAlert = true;
            break;
          }
        }
        if (!hasNewAlert) {
          for (const id of reqIds) {
            if (!seenRequestIdsRef.current.has(id)) {
              hasNewAlert = true;
              break;
            }
          }
        }
        if (hasNewAlert && soundOnRef.current) {
          playAlertChime();
        }
      }
      seenReadyIdsRef.current = readyIds;
      seenRequestIdsRef.current = reqIds;
      if (!tabInitializedRef.current) {
        tabInitializedRef.current = true;
        setTab(d.roleCode === 'waiter' ? 'orders' : 'pos');
      }
      if (!pwdPromptedRef.current) {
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
      }
    } catch {
      setError('Network error loading staff portal');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const initId = setTimeout(() => {
      void loadOverview();
    }, 0);

    const clockInterval = setInterval(() => {
      setNowMs(Date.now());
    }, 30000);

    return () => {
      clearTimeout(initId);
      clearInterval(clockInterval);
    };
  }, [loadOverview]);

  useLiveSync({
    onSync: () => {
      setNowMs(Date.now());
      return loadOverview();
    },
    intervalMs: 3000,
    sseUrl: '/api/realtime/staff',
    sseEvent: 'staff_event',
    onSseStatusChange: setLiveConnected,
  });

  async function updateOrderStatus(orderId: string, nextStatus: string) {
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/restaurant/orders/${orderId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'transition', nextStatus }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'Could not update order');
      }
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  }

  async function acknowledgePing(orderId: string) {
    setBusyId(`ping-${orderId}`);
    try {
      const res = await fetch(`/api/restaurant/orders/${orderId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ack_ping' }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'Could not acknowledge customer ping');
      }
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  }

  async function resolveServiceRequest(serviceRequestId: string) {
    setBusyId(`sr-${serviceRequestId}`);
    try {
      const res = await fetch('/api/restaurant/tables', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resolve_service_request', serviceRequestId }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'Could not resolve service request');
      }
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  }

  async function approveOrderToKds(orderId: string) {
    setBusyId(`kds-${orderId}`);
    try {
      const res = await fetch(`/api/restaurant/orders/${orderId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve_to_kds',
          reason: 'Approved and passed to KDS',
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'Could not approve order to KDS');
      }
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  }

  async function rejectOrder(orderId: string, tokenNumber: string) {
    const reason = window.prompt(`Reason for rejecting order #${tokenNumber}:`, 'Rejected by manager');
    if (!reason) return;
    setBusyId(`rej-${orderId}`);
    try {
      const res = await fetch(`/api/restaurant/orders/${orderId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'transition', nextStatus: 'rejected', reason }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'Could not reject order');
      }
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  }

  async function setOrderPaymentStatus(orderId: string, paymentStatus: 'paid' | 'pending') {
    setBusyId(`pay-${orderId}`);
    try {
      const res = await fetch(`/api/restaurant/orders/${orderId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set_payment_status',
          paymentStatus,
          reason:
            paymentStatus === 'paid'
              ? 'Marked paid from Staff portal'
              : 'Marked unpaid from Staff portal',
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'Could not update payment status');
      }
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    router.push('/login');
  }

  const permissions = data?.permissions ?? [];
  const roleCode = data?.roleCode ?? '';
  const canCash = permissions.includes('payments.cash_verify') || permissions.includes('closing.manage');
  const canKds = permissions.includes('kds.operate');
  const canAdmin = roleCode === 'owner' || roleCode === 'manager';
  const canApproveToKds =
    roleCode === 'owner' ||
    roleCode === 'manager' ||
    permissions.includes('payments.cash_verify');
  const canMarkUnpaid = roleCode === 'owner' || roleCode === 'manager';
  const currentUserId = data?.userId ?? '';

  const visibleTabs = useMemo(() => {
    return [
      { id: 'orders' as StaffTab, label: 'Live Service', shortLabel: 'Live', icon: Bell },
      { id: 'pos' as StaffTab, label: 'Staff POS', shortLabel: 'POS', icon: ShoppingBag },
      { id: 'more' as StaffTab, label: 'More Tools', shortLabel: 'More', icon: MoreHorizontal },
    ];
  }, []);

  const isMoreSection = tab === 'more' || tab === 'tables' || tab === 'payments';

  const allOrders = useMemo(
    () =>
      [...(data?.activeOrders ?? [])].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ),
    [data?.activeOrders]
  );
  const allRequests = data?.openServiceRequestsList ?? [];

  const myOrdersCount = useMemo(
    () => allOrders.filter((o) => currentUserId && o.assigned_waiter_user_id === currentUserId).length,
    [allOrders, currentUserId]
  );

  const scopedOrders = useMemo(
    () =>
      scope === 'mine' && currentUserId
        ? allOrders.filter((o) => o.assigned_waiter_user_id === currentUserId)
        : allOrders,
    [allOrders, scope, currentUserId]
  );

  const scopedRequests = useMemo(
    () =>
      scope === 'mine' && currentUserId
        ? allRequests.filter((sr) => sr.assigned_waiter_user_id === currentUserId)
        : allRequests,
    [allRequests, scope, currentUserId]
  );

  const readyCount = useMemo(
    () => scopedOrders.filter((o) => o.status === 'ready').length,
    [scopedOrders]
  );

  const newCount = useMemo(
    () => scopedOrders.filter((o) => o.status === 'submitted' || o.status === 'awaiting_verification').length,
    [scopedOrders]
  );

  const preparingCount = useMemo(
    () =>
      scopedOrders.filter(
        (o) => o.status === 'accepted' || o.status === 'preparing' || o.status === 'delayed'
      ).length,
    [scopedOrders]
  );

  const unpaidServedCount = useMemo(
    () =>
      scopedOrders.filter(
        (o) => (o.status === 'collected' || o.status === 'completed') && o.payment_status !== 'paid'
      ).length,
    [scopedOrders]
  );

  const filteredOrders = useMemo(() => {
    const base = (() => {
      switch (statusFilter) {
        case 'ready':
          return scopedOrders.filter((o) => o.status === 'ready');
        case 'new':
          return scopedOrders.filter(
            (o) => o.status === 'submitted' || o.status === 'awaiting_verification'
          );
        case 'preparing':
          return scopedOrders.filter(
            (o) => o.status === 'accepted' || o.status === 'preparing' || o.status === 'delayed'
          );
        case 'unpaid_served':
          return scopedOrders.filter(
            (o) =>
              (o.status === 'collected' || o.status === 'completed') && o.payment_status !== 'paid'
          );
        default:
          return scopedOrders;
      }
    })();

    const q = orderSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter((o) => {
      const dishMatch = (o.items ?? []).some((it) =>
        it.item_name_snapshot.toLowerCase().includes(q)
      );
      return (
        o.token_number.toLowerCase().includes(q) ||
        (o.table_number ?? '').toLowerCase().includes(q) ||
        (o.table_name ?? '').toLowerCase().includes(q) ||
        o.payment_method.toLowerCase().includes(q) ||
        o.status.toLowerCase().includes(q) ||
        dishMatch
      );
    });
  }, [scopedOrders, statusFilter, orderSearch]);

  const urgentBadgeCount =
    allOrders.filter((o) => o.status === 'ready').length + allRequests.length;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--hm-bg)]">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--hm-brand)]" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--hm-bg)] px-4">
        <div className="hm-card w-full max-w-md p-7 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--hm-danger-soft)] text-[var(--hm-danger-text)]">
            <Bell className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-[19px] font-semibold tracking-[-0.02em] text-[var(--hm-ink)]">
            Staff Portal Unavailable
          </h1>
          <p className="mt-2 text-[13.5px] text-[var(--hm-muted)]">
            {error || 'Please sign in with an active waiter or staff account.'}
          </p>
          <button
            type="button"
            onClick={() => router.push('/login')}
            className="hm-btn-brand mt-5 w-full"
          >
            Go to Staff Login
          </button>
        </div>
      </div>
    );
  }

  const rest = data.restaurant;
  const isWaiter = roleCode === 'waiter';
  const activeTabMeta =
    tab === 'tables'
      ? { id: 'tables' as StaffTab, label: 'Tables & QR', shortLabel: 'Tables', icon: QrCode }
      : tab === 'payments'
        ? { id: 'payments' as StaffTab, label: 'Cash & Closing', shortLabel: 'Cash', icon: CreditCard }
        : visibleTabs.find((t) => t.id === tab) ?? visibleTabs[0];
  const restInitials = getInitials(rest.name);
  const roleInitials = (roleCode || 'ST').slice(0, 2).toUpperCase();
  const totalReady = allOrders.filter((o) => o.status === 'ready').length;
  const readinessPct =
    data.kpi.activeOrders > 0
      ? Math.min(100, Math.round((totalReady / data.kpi.activeOrders) * 100))
      : 100;
  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const opPill = pillClasses(rest.operational_status);

  // Hero 5-bar floor strip
  const floorBars = [
    { label: 'New', count: newCount, current: false },
    { label: 'Prep', count: preparingCount, current: false },
    { label: 'Ready', count: readyCount, current: false },
    { label: 'Calls', count: scopedRequests.length, current: false },
    { label: 'Today', count: data.kpi.todayOrders, current: true },
  ];
  const maxFloorBar = Math.max(...floorBars.map((b) => b.count), 1);

  return (
    <div className="min-h-screen bg-[var(--hm-bg)] text-[var(--hm-text)]">
      {/* Desktop Floating Rounded Dark Obsidian Sidebar */}
      <aside
        aria-label="Staff Workspace Navigation"
        className={`hm-sidebar fixed bottom-3 left-3 top-3 z-40 hidden flex-col justify-between overflow-hidden transition-[width] duration-200 lg:flex ${
          sidebarCollapsed ? 'w-[84px]' : 'w-[264px]'
        }`}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Brand Header */}
          <div className={`flex items-center gap-2.5 px-4 pb-4 pt-5 ${sidebarCollapsed ? 'justify-center' : ''}`}>
            <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] bg-[#c8f03c] text-[#16181d]">
              {isWaiter ? (
                <Bell className="h-[18px] w-[18px]" strokeWidth={2.4} />
              ) : (
                <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={2.4} />
              )}
            </div>
            {!sidebarCollapsed && (
              <div className="flex min-w-0 items-center gap-2">
                <span className="text-[20px] font-bold tracking-[-0.04em] text-white">qrdine</span>
                <span className="rounded-[6px] bg-[#c8f03c] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.04em] text-[#16181d]">
                  {isWaiter ? 'Waiter' : 'Staff'}
                </span>
              </div>
            )}
          </div>

          {/* Restaurant Workspace Card */}
          {!sidebarCollapsed && (
            <div className="px-3.5 pb-4">
              <div className="hm-ws flex w-full items-center gap-2.5 px-2.5 py-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#f2a33a] text-[12px] font-bold text-[#16181d]">
                  {restInitials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-white">{rest.name}</p>
                  <p className="flex items-center gap-1.5 truncate text-[11px] capitalize text-[#98999c]">
                    <span
                      className={`inline-block h-1.5 w-1.5 rounded-full ${
                        liveConnected ? 'bg-[#22c55e]' : 'bg-[#f2a33a]'
                      }`}
                    />
                    <span>
                      {roleCode} · {liveConnected ? 'Live' : 'Polling'}
                    </span>
                  </p>
                </div>
                <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#98999c]" />
              </div>
            </div>
          )}

          {/* Minimal Floor Navigation (Live Service, Staff POS, More Tools) */}
          <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
            <div className="space-y-0.5">
              {!sidebarCollapsed && (
                <p className="mb-1.5 px-3 text-[10.2px] font-semibold uppercase tracking-[0.16em] text-[#98999c]">
                  Floor
                </p>
              )}
              {visibleTabs.map((item) => {
                const Icon = item.icon;
                const active = item.id === 'more' ? isMoreSection : tab === item.id;
                const showUrgent = item.id === 'orders' && urgentBadgeCount > 0;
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
                      (showUrgent ? (
                        <span className="rounded-full bg-[#c8f03c] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#16181d]">
                          {urgentBadgeCount > 99 ? '99+' : urgentBadgeCount}
                        </span>
                      ) : active ? (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#c8f03c]" />
                      ) : null)}
                  </button>
                );
              })}
            </div>
          </nav>
        </div>

        {/* Pinned Dark Footer Readiness Card */}
        {!sidebarCollapsed && (
          <div className="p-3.5">
            <div className="hm-side-card p-3.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-[#c2c3c4]">Ready queue</span>
                <span className="font-semibold tabular-nums text-white">
                  {totalReady} of {data.kpi.activeOrders}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-[#c8f03c] transition-all"
                  style={{ width: `${Math.max(8, readinessPct)}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] leading-snug text-[#98999c]">
                {allRequests.length > 0
                  ? `${allRequests.length} guest call${allRequests.length === 1 ? '' : 's'} waiting on the floor.`
                  : 'All table service calls are cleared.'}
              </p>
              <button
                type="button"
                onClick={() => setTab('pos')}
                className="mt-3 flex h-8 w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#c8f03c] text-[12px] font-semibold text-[#16181d] transition hover:brightness-95"
              >
                New POS Order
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
        {/* Sticky Translucent 68px Topbar */}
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
                value={orderSearch}
                onChange={(e) => {
                  setOrderSearch(e.target.value);
                  if (tab !== 'orders' && e.target.value.trim()) setTab('orders');
                }}
                placeholder="Search token #, table, dish…"
                className="h-[42px] w-full rounded-[12px] border border-[var(--hm-field-line)] bg-[var(--hm-surface)] pl-10 pr-16 text-[13px] text-[var(--hm-ink)] placeholder:text-[var(--hm-muted)] focus:border-[var(--hm-brand)] focus:outline-none focus:ring-2 focus:ring-[var(--hm-accent-soft)]"
              />
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-[6px] border border-[var(--hm-line)] bg-[var(--hm-surface-2)] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[var(--hm-muted)] sm:inline-block">
                Ctrl K
              </kbd>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('pos')}
              className="hm-btn-brand"
            >
              <Plus className="h-4 w-4" strokeWidth={2.2} />
              <span className="hidden sm:inline">New Order</span>
            </button>

            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundOn ? 'Mute alert chimes' : 'Enable alert chimes'}
              title={soundOn ? 'Alert chimes on' : 'Alert chimes muted'}
              className="hm-icon-btn"
            >
              {soundOn ? (
                <Volume2 className="h-[16px] w-[16px] text-[var(--hm-brand)]" strokeWidth={1.85} />
              ) : (
                <VolumeX className="h-[16px] w-[16px] text-[var(--hm-muted)]" strokeWidth={1.85} />
              )}
            </button>

            <HelmoraThemeToggle />

            <button
              type="button"
              onClick={() => void loadOverview()}
              aria-label="Refresh"
              title="Refresh floor queue"
              className="hm-icon-btn"
            >
              <RefreshCw className="h-[16px] w-[16px]" strokeWidth={1.8} />
            </button>

            <div className="flex h-[42px] items-center gap-2.5 rounded-[12px] border border-[var(--hm-line)] bg-[var(--hm-surface)] pl-2 pr-2">
              <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--hm-accent-soft)] text-[11px] font-bold text-[var(--hm-accent-text)]">
                {roleInitials}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--hm-surface)] ${
                    liveConnected ? 'bg-[#16a34a]' : 'bg-[#f2a33a]'
                  }`}
                />
              </div>
              <div className="hidden min-w-0 leading-tight sm:block">
                <p className="truncate text-[12.5px] font-semibold text-[var(--hm-ink)]">
                  {isWaiter ? 'Waiter Mode' : 'Staff POS'}
                </p>
                <p className="truncate text-[11px] capitalize text-[var(--hm-muted)]">
                  {roleCode} · {liveConnected ? 'Live' : 'Polling'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPwdBannerMsg('');
                  setPwdModalOpen(true);
                }}
                title="Change Password"
                aria-label="Change Password"
                className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-[8px] text-[var(--hm-muted)] transition hover:bg-[var(--hm-surface-2)] hover:text-[var(--hm-ink)]"
              >
                <KeyRound className="h-3.5 w-3.5" strokeWidth={1.9} />
              </button>
              <button
                type="button"
                onClick={logout}
                title="Sign Out"
                aria-label="Sign Out"
                className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[var(--hm-muted)] transition hover:bg-[var(--hm-danger-soft)] hover:text-[var(--hm-danger-text)]"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.9} />
              </button>
            </div>
          </div>
        </header>

        {/* Main Content Canvas */}
        <main className="min-w-0 flex-1 px-4 pb-28 pt-3 sm:px-7 lg:pb-10">
          <div className="mx-auto max-w-[1400px] space-y-5">
            {/* Editorial Page Header */}
            <header className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[12.5px] text-[var(--hm-muted)]">
                  Home <span className="mx-1 opacity-60">›</span> Floor Service{' '}
                  <span className="mx-1 opacity-60">›</span>{' '}
                  <span className="text-[var(--hm-text)]">{activeTabMeta.label}</span>
                </p>
                <h1 className="mt-1 text-[28px] font-semibold leading-[1.2] tracking-[-0.04em] text-[var(--hm-ink)] sm:text-[32px]">
                  {tab === 'orders' ? (
                    <>
                      Live floor, <mark className="hm-hl">{rest.name}</mark>
                    </>
                  ) : (
                    activeTabMeta.label
                  )}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-[var(--hm-muted)]">
                  <span>
                    {tab === 'orders'
                      ? `${formattedDate} · ${data.kpi.activeOrders} active orders, ${allRequests.length} guest calls.`
                      : TAB_DESCRIPTIONS[tab]}
                  </span>
                  <span className={opPill.cls}>
                    <span className="hm-pill-dot" style={{ background: opPill.dot }} />
                    <span className="capitalize">{rest.operational_status}</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {tab === 'orders' && (
                  <div role="group" aria-label="Table assignment filter" className="hm-seg">
                    <button
                      type="button"
                      aria-pressed={scope === 'all'}
                      onClick={() => setScope('all')}
                      className="hm-seg-btn"
                    >
                      All Tables ({allOrders.length})
                    </button>
                    <button
                      type="button"
                      aria-pressed={scope === 'mine'}
                      onClick={() => setScope('mine')}
                      className="hm-seg-btn"
                    >
                      My Tables ({myOrdersCount})
                    </button>
                  </div>
                )}

                {(tab === 'tables' || tab === 'payments') && (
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
                  onClick={() => void loadOverview()}
                  className="hm-btn-ghost"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>

                {canKds ? (
                  <a href={APP_URLS.kitchen} className="hm-btn-lime-soft">
                    <ChefHat className="h-4 w-4" />
                    Kitchen KDS
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setTab('pos')}
                    className="hm-btn-lime-soft"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    Staff POS
                  </button>
                )}
              </div>
            </header>

            {mustChangePassword && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-amber-500/35 bg-amber-500/12 px-4 py-3 text-[13px] text-amber-800 dark:text-amber-200">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 shrink-0" />
                  <span>You&apos;re signed in with a temporary password set by your restaurant admin.</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPwdBannerMsg('');
                    setPwdModalOpen(true);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[9px] bg-amber-600 px-3 text-[12px] font-semibold text-white transition hover:bg-amber-700"
                >
                  Change Password
                </button>
              </div>
            )}

            {pwdBannerMsg && (
              <div className="flex items-center gap-2 rounded-[14px] border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-[13px] font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{pwdBannerMsg}</span>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 rounded-[14px] border border-[var(--hm-danger-text)]/25 bg-[var(--hm-danger-soft)] px-4 py-3 text-[13px] font-medium text-[var(--hm-danger-text)]">
                <Bell className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            {/* LIVE SERVICE TAB (Minimal Summary Strip + Guest Calls + Orders) */}
            {tab === 'orders' && (
              <div className="space-y-4">
                {/* Unified 4-Column Helmora Summary Strip */}
                <section className="hm-card grid grid-cols-2 divide-y divide-[var(--hm-line-soft)] overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-y-0">
                  <div className="flex items-center gap-3.5 p-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-[#c8f03c] text-[#16181d]">
                      <CheckCircle2 className="h-5 w-5" strokeWidth={2.1} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-[var(--hm-muted)]">Ready to serve</p>
                      <p className="text-[22px] font-semibold leading-tight tracking-[-0.03em] tabular-nums text-[var(--hm-ink)]">
                        {totalReady}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3.5 p-4">
                    <div className="hm-icon-amber !h-10 !w-10 !rounded-[11px] shrink-0">
                      <Bell className="h-5 w-5" strokeWidth={1.9} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-[var(--hm-muted)]">Guest calls</p>
                      <p className="text-[22px] font-semibold leading-tight tracking-[-0.03em] tabular-nums text-[var(--hm-ink)]">
                        {allRequests.length}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3.5 p-4">
                    <div className="hm-icon-olive !h-10 !w-10 !rounded-[11px] shrink-0">
                      <Clock className="h-5 w-5" strokeWidth={1.9} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-[var(--hm-muted)]">Active orders</p>
                      <p className="text-[22px] font-semibold leading-tight tracking-[-0.03em] tabular-nums text-[var(--hm-ink)]">
                        {data.kpi.activeOrders}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3.5 p-4">
                    <div className="hm-icon-lime !h-10 !w-10 !rounded-[11px] shrink-0">
                      <CreditCard className="h-5 w-5" strokeWidth={1.9} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-[var(--hm-muted)]">
                        {canCash ? "Today's paid" : 'Pending cash'}
                      </p>
                      <p className="truncate text-[20px] font-semibold leading-tight tracking-[-0.03em] tabular-nums text-[var(--hm-ink)]">
                        {canCash ? fmt(data.kpi.todayPaidPoisha) : data.kpi.pendingCashCount}
                      </p>
                    </div>
                  </div>
                </section>

                {/* Incoming Guest Service Requests */}
                {scopedRequests.length > 0 && (
                  <section className="hm-card overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hm-line-soft)] px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="hm-icon-amber !h-8 !w-8 shrink-0">
                          <Bell className="h-4 w-4 animate-pulse" strokeWidth={2} />
                        </div>
                        <div>
                          <h2 className="text-[15px] font-semibold text-[var(--hm-ink)]">
                            Incoming guest calls
                          </h2>
                          <p className="text-[12px] text-[var(--hm-muted)]">Tap Resolve once served</p>
                        </div>
                      </div>
                      <span className="hm-pill hm-pill-warn">
                        <span className="hm-pill-dot" style={{ background: 'var(--hm-warn-dot)' }} />
                        {scopedRequests.length} waiting
                      </span>
                    </div>
                    <div className="divide-y divide-[var(--hm-line-soft)]">
                      {scopedRequests.map((sr, idx) => (
                        <div
                          key={sr.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                                AVATAR_TONES[idx % AVATAR_TONES.length]
                              }`}
                            >
                              {sr.table_number ? `T${sr.table_number}` : 'QR'}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[14.5px] font-semibold text-[var(--hm-ink)]">
                                  {sr.table_number ? `Table ${sr.table_number}` : 'Guest Table'}
                                </span>
                                <span className="hm-pill hm-pill-warn">
                                  {requestIcon(sr.request_type)}
                                  {REQUEST_LABELS[sr.request_type] || sr.request_type}
                                </span>
                                <span className="text-[12px] text-[var(--hm-muted)]">
                                  {formatElapsed(sr.created_at, nowMs)}
                                </span>
                              </div>
                              {sr.note && (
                                <p className="mt-0.5 text-[12.5px] text-[var(--hm-muted)]">
                                  &ldquo;{sr.note}&rdquo;
                                </p>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busyId === `sr-${sr.id}`}
                            onClick={() => void resolveServiceRequest(sr.id)}
                            className="hm-btn-lime-soft !h-9 shrink-0 !px-3.5"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {busyId === `sr-${sr.id}` ? 'Resolving…' : 'Resolve'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Active Orders Section (Helmora Card Header + Underlined Tabs + 3-Col Cards) */}
                <section className="hm-card overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
                    <div>
                      <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--hm-ink)]">
                        Active orders
                      </h2>
                      <p className="text-[12.5px] text-[var(--hm-muted)]">
                        Live dish checklists &amp; table delivery actions
                      </p>
                    </div>
                    <span className="hm-pill">{filteredOrders.length} shown</span>
                  </div>

                  {/* Underlined Helmora status filter tabs */}
                  <div className="mt-4 flex gap-5 overflow-x-auto border-b border-[var(--hm-line-soft)] px-5">
                    {(
                      [
                        { id: 'all', label: 'All', count: scopedOrders.length },
                        { id: 'ready', label: 'Ready', count: readyCount },
                        { id: 'new', label: 'New', count: newCount },
                        { id: 'preparing', label: 'Preparing', count: preparingCount },
                        ...(unpaidServedCount > 0
                          ? [{ id: 'unpaid_served' as const, label: 'Unpaid After Meal', count: unpaidServedCount }]
                          : []),
                      ] as const
                    ).map((f) => {
                      const active = statusFilter === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setStatusFilter(f.id)}
                          className={`flex shrink-0 items-center gap-1.5 border-b-2 pb-2.5 text-[13px] transition ${
                            active
                              ? 'border-[var(--hm-ink)] font-semibold text-[var(--hm-ink)]'
                              : 'border-transparent font-medium text-[var(--hm-muted)] hover:text-[var(--hm-ink)]'
                          }`}
                        >
                          <span>{f.label}</span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                              active
                                ? 'bg-[#c8f03c] text-[#16181d]'
                                : 'bg-[var(--hm-surface-2)] text-[var(--hm-muted)]'
                            }`}
                          >
                            {f.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="p-4 sm:p-5">
                    {filteredOrders.length === 0 ? (
                      <div className="px-6 py-12 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--hm-accent-soft)] text-[var(--hm-accent-text)]">
                          <Sparkles className="h-5 w-5" strokeWidth={1.75} />
                        </div>
                        <p className="mt-3 text-[15px] font-semibold text-[var(--hm-ink)]">
                          {scope === 'mine' ? 'No active orders on your tables' : 'All caught up'}
                        </p>
                        <p className="mt-1 text-[13px] text-[var(--hm-muted)]">
                          {scope === 'mine'
                            ? 'Switch to All Tables or assign tables to your account from Tables & QR.'
                            : 'New customer QR orders and Staff POS orders will appear here live.'}
                        </p>
                      </div>
                    ) : (
                      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {filteredOrders.map((ord, idx) => {
                          const isReady = ord.status === 'ready';
                          const isBusy = busyId === ord.id;
                          const items = ord.items ?? [];
                          const st = pillClasses(ord.status);
                          const pm = pillClasses(ord.payment_status);

                          return (
                            <article
                              key={ord.id}
                              className={`flex flex-col justify-between rounded-[16px] border p-4 transition ${
                                isReady
                                  ? 'border-[#3d6b12] bg-[var(--hm-surface)] ring-2 ring-[#c8f03c]/45'
                                  : 'border-[var(--hm-line)] bg-[var(--hm-surface)]'
                              }`}
                            >
                              <div>
                                {/* Header */}
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex min-w-0 items-center gap-2.5">
                                    <span
                                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                                        AVATAR_TONES[idx % AVATAR_TONES.length]
                                      }`}
                                    >
                                      {ord.table_number ? `T${ord.table_number}` : 'POS'}
                                    </span>
                                    <div className="min-w-0 leading-tight">
                                      <div className="flex items-center gap-2">
                                        <span className="font-mono text-[17px] font-semibold tracking-[-0.02em] text-[var(--hm-ink)]">
                                          #{ord.token_number}
                                        </span>
                                        <span className="text-[11.5px] text-[var(--hm-muted)]">
                                          {formatElapsed(ord.created_at, nowMs)}
                                        </span>
                                      </div>
                                      <p className="mt-0.5 truncate text-[12px] text-[var(--hm-muted)]">
                                        {ord.table_number
                                          ? `Table ${ord.table_number}`
                                          : ord.order_source.replace(/_/g, ' ')}
                                        {' · '}
                                        <span className="capitalize">{ord.payment_method}</span>
                                      </p>
                                    </div>
                                  </div>
                                  <span className={st.cls}>
                                    <span className="hm-pill-dot" style={{ background: st.dot }} />
                                    <span className="capitalize">{ord.status.replace(/_/g, ' ')}</span>
                                  </span>
                                </div>

                                {/* Active Customer Ping Alert */}
                                {ord.has_active_ping && (
                                  <div className="mt-3 flex items-center justify-between gap-2 rounded-[12px] bg-[var(--hm-warn-soft)] px-3 py-2">
                                    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--hm-warn-text)]">
                                      <Bell className="h-3.5 w-3.5 animate-pulse" />
                                      Customer pinged for update
                                    </span>
                                    <button
                                      type="button"
                                      disabled={busyId === `ping-${ord.id}`}
                                      onClick={() => void acknowledgePing(ord.id)}
                                      className="rounded-[8px] bg-[#f2a33a] px-2.5 py-1 text-[11px] font-semibold text-[#16181d] transition hover:brightness-95 disabled:opacity-50"
                                    >
                                      {busyId === `ping-${ord.id}` ? '…' : 'Acknowledge'}
                                    </button>
                                  </div>
                                )}

                                {/* Dish Checklist */}
                                {items.length > 0 && (
                                  <ul className="hm-subtile mt-3 divide-y divide-[var(--hm-line-soft)] overflow-hidden">
                                    {items.map((it) => {
                                      const ip = pillClasses(it.item_status);
                                      return (
                                        <li
                                          key={it.id}
                                          className="flex items-start justify-between gap-2 px-3 py-2 text-[12.5px]"
                                        >
                                          <div className="min-w-0">
                                            <p className="font-medium text-[var(--hm-ink)]">
                                              <span className="font-mono font-semibold tabular-nums text-[var(--hm-brand-text)]">
                                                {it.quantity}×
                                              </span>{' '}
                                              {it.item_name_snapshot}
                                              {it.variant_name_snapshot && (
                                                <span className="text-[var(--hm-muted)]">
                                                  {' '}
                                                  ({it.variant_name_snapshot})
                                                </span>
                                              )}
                                            </p>
                                            {it.special_instructions && (
                                              <p className="mt-0.5 text-[11.5px] italic text-[var(--hm-muted)]">
                                                {it.special_instructions}
                                              </p>
                                            )}
                                          </div>
                                          <span className={`${ip.cls} !text-[10.5px] capitalize`}>
                                            {it.item_status}
                                          </span>
                                        </li>
                                      );
                                    })}
                                  </ul>
                                )}

                                {ord.notes && (
                                  <p className="hm-subtile mt-2.5 px-3 py-1.5 text-[12px] text-[var(--hm-muted)]">
                                    Note: {ord.notes}
                                  </p>
                                )}
                              </div>

                              <div className="mt-3.5 space-y-3 border-t border-[var(--hm-line-soft)] pt-3">
                                <div className="flex items-center justify-between text-[14px]">
                                  <span className="font-mono font-semibold tabular-nums text-[var(--hm-ink)]">
                                    {fmt(ord.total_poisha)}
                                  </span>
                                  <span className={pm.cls}>
                                    <span className="hm-pill-dot" style={{ background: pm.dot }} />
                                    <span className="capitalize">{ord.payment_status}</span>
                                  </span>
                                </div>

                                <div className="flex flex-wrap gap-2">
                                  {(ord.status === 'submitted' || ord.status === 'awaiting_verification') &&
                                    (canApproveToKds ? (
                                      <>
                                        <button
                                          type="button"
                                          disabled={isBusy || busyId === `kds-${ord.id}`}
                                          onClick={() => void approveOrderToKds(ord.id)}
                                          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-[#c8f03c] px-3 text-[12.5px] font-semibold text-[#16181d] transition hover:brightness-95 disabled:opacity-50"
                                        >
                                          <Send className="h-3.5 w-3.5" />
                                          {busyId === `kds-${ord.id}` ? 'Sending…' : 'Approve → KDS'}
                                        </button>
                                        {ord.status === 'awaiting_verification' && canCash && (
                                          <button
                                            type="button"
                                            onClick={() => setTab('payments')}
                                            className="inline-flex h-9 items-center justify-center gap-1 rounded-[12px] bg-[#f2a33a] px-2.5 text-[12px] font-semibold text-[#16181d] transition hover:brightness-95"
                                          >
                                            <PauseCircle className="h-3.5 w-3.5" />
                                            Cash
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          disabled={busyId === `rej-${ord.id}`}
                                          onClick={() => void rejectOrder(ord.id, ord.token_number)}
                                          aria-label="Reject order"
                                          className="inline-flex h-9 w-9 items-center justify-center rounded-[12px] border border-[var(--hm-danger-text)]/25 bg-[var(--hm-danger-soft)] text-[var(--hm-danger-text)] transition hover:opacity-90 disabled:opacity-50"
                                        >
                                          <XCircle className="h-4 w-4" />
                                        </button>
                                      </>
                                    ) : ord.status === 'submitted' ? (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void updateOrderStatus(ord.id, 'accepted')}
                                        className="hm-btn-brand !h-9 flex-1"
                                      >
                                        <PlayCircle className="h-4 w-4" />
                                        Accept
                                      </button>
                                    ) : (
                                      <span className="hm-subtile inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 px-3 text-[12px] font-medium text-[var(--hm-muted)]">
                                        <PauseCircle className="h-3.5 w-3.5" />
                                        Manager Approval Pending
                                      </span>
                                    ))}
                                  {(ord.status === 'accepted' ||
                                    ord.status === 'preparing' ||
                                    ord.status === 'delayed') && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void updateOrderStatus(ord.id, 'ready')}
                                      className="hm-btn-brand !h-9 flex-1"
                                    >
                                      <Clock className="h-4 w-4" />
                                      Mark Ready
                                    </button>
                                  )}
                                  {ord.status === 'ready' && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void updateOrderStatus(ord.id, 'collected')}
                                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-[#c8f03c] px-3 text-[13px] font-semibold text-[#16181d] transition hover:brightness-95 disabled:opacity-50"
                                    >
                                      <CheckCircle2 className="h-4 w-4" />
                                      Serve / Collected
                                    </button>
                                  )}
                                  {ord.status !== 'cancelled' && ord.status !== 'rejected' && canCash && ord.payment_status !== 'paid' && (
                                    <button
                                      type="button"
                                      disabled={busyId === `pay-${ord.id}`}
                                      onClick={() => void setOrderPaymentStatus(ord.id, 'paid')}
                                      className="inline-flex h-9 items-center justify-center gap-1 rounded-[12px] border border-emerald-500/40 bg-emerald-500/12 px-2.5 text-[11.5px] font-semibold text-emerald-700 transition hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
                                    >
                                      {busyId === `pay-${ord.id}` ? '…' : 'Mark Paid'}
                                    </button>
                                  )}
                                  {ord.status !== 'cancelled' && ord.status !== 'rejected' && canMarkUnpaid && ord.payment_status === 'paid' && (
                                    <button
                                      type="button"
                                      disabled={busyId === `pay-${ord.id}`}
                                      onClick={() => void setOrderPaymentStatus(ord.id, 'pending')}
                                      className="inline-flex h-9 items-center justify-center gap-1 rounded-[12px] border border-[#f2a33a]/40 bg-[var(--hm-warn-soft)] px-2.5 text-[11.5px] font-semibold text-[var(--hm-warn-text)] transition hover:opacity-90 disabled:opacity-50"
                                    >
                                      {busyId === `pay-${ord.id}` ? '…' : 'Mark Unpaid'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}

            {tab === 'more' && (
              <div className="space-y-5">
                {/* Tools Grid */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setTab('tables')}
                    className="hm-card group flex flex-col justify-between p-5 text-left transition hover:border-[var(--hm-brand)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="hm-icon-lime !h-10 !w-10">
                        <QrCode className="h-5 w-5" />
                      </div>
                      <ArrowUpRight className="h-4 w-4 text-[var(--hm-muted)]" />
                    </div>
                    <h3 className="mt-4 text-[15px] font-semibold text-[var(--hm-ink)]">Tables &amp; QR</h3>
                    <p className="mt-1 text-[12.5px] text-[var(--hm-muted)]">
                      Table assignments, live status, and printable QR tent codes.
                    </p>
                  </button>

                  {canCash && (
                    <button
                      type="button"
                      onClick={() => setTab('payments')}
                      className="hm-card group flex flex-col justify-between p-5 text-left transition hover:border-[var(--hm-brand)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="hm-icon-amber !h-10 !w-10">
                          <CreditCard className="h-5 w-5" />
                        </div>
                        {data.kpi.pendingCashCount > 0 ? (
                          <span className="hm-pill hm-pill-warn">{data.kpi.pendingCashCount} cash due</span>
                        ) : (
                          <ArrowUpRight className="h-4 w-4 text-[var(--hm-muted)]" />
                        )}
                      </div>
                      <h3 className="mt-4 text-[15px] font-semibold text-[var(--hm-ink)]">Cash &amp; Closing</h3>
                      <p className="mt-1 text-[12.5px] text-[var(--hm-muted)]">
                        Verify counter cash payments and complete daily shift closing.
                      </p>
                    </button>
                  )}

                  {canKds && (
                    <a
                      href={APP_URLS.kitchen}
                      className="hm-card group flex flex-col justify-between p-5 text-left transition hover:border-[var(--hm-brand)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="hm-icon-olive !h-10 !w-10">
                          <ChefHat className="h-5 w-5" />
                        </div>
                        <ArrowUpRight className="h-4 w-4 text-[var(--hm-muted)]" />
                      </div>
                      <h3 className="mt-4 text-[15px] font-semibold text-[var(--hm-ink)]">Kitchen KDS</h3>
                      <p className="mt-1 text-[12.5px] text-[var(--hm-muted)]">
                        Open live station ticket display for the kitchen team.
                      </p>
                    </a>
                  )}

                  {canAdmin && (
                    <a
                      href={APP_URLS.admin}
                      className="hm-card group flex flex-col justify-between p-5 text-left transition hover:border-[var(--hm-brand)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="hm-icon-lime !h-10 !w-10">
                          <Store className="h-5 w-5" />
                        </div>
                        <ArrowUpRight className="h-4 w-4 text-[var(--hm-muted)]" />
                      </div>
                      <h3 className="mt-4 text-[15px] font-semibold text-[var(--hm-ink)]">Restaurant Admin</h3>
                      <p className="mt-1 text-[12.5px] text-[var(--hm-muted)]">
                        Manage menu, staff, approvals, reports, and venue settings.
                      </p>
                    </a>
                  )}

                  <a
                    href={`${APP_URLS.customer}/r/${rest.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="hm-card group flex flex-col justify-between p-5 text-left transition hover:border-[var(--hm-brand)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="hm-icon-olive !h-10 !w-10">
                        <ExternalLink className="h-5 w-5" />
                      </div>
                      <ArrowUpRight className="h-4 w-4 text-[var(--hm-muted)]" />
                    </div>
                    <h3 className="mt-4 text-[15px] font-semibold text-[var(--hm-ink)]">Live Guest Menu</h3>
                    <p className="mt-1 text-[12.5px] text-[var(--hm-muted)]">
                      Preview what diners see when scanning a table QR code.
                    </p>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      setPwdBannerMsg('');
                      setPwdModalOpen(true);
                    }}
                    className="hm-card group flex flex-col justify-between p-5 text-left transition hover:border-[var(--hm-brand)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="hm-icon-amber !h-10 !w-10">
                        <KeyRound className="h-5 w-5" />
                      </div>
                      {mustChangePassword ? (
                        <span className="hm-pill hm-pill-warn">Action needed</span>
                      ) : (
                        <ArrowUpRight className="h-4 w-4 text-[var(--hm-muted)]" />
                      )}
                    </div>
                    <h3 className="mt-4 text-[15px] font-semibold text-[var(--hm-ink)]">Change Password</h3>
                    <p className="mt-1 text-[12.5px] text-[var(--hm-muted)]">
                      Replace the temporary password issued by your restaurant admin.
                    </p>
                  </button>
                </div>

                {/* Floor Analytics Hero Card (moved out of Live Service to keep it fast & minimal) */}
                <div className="hm-hero-rev flex flex-col justify-between p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[13px] font-medium text-[#c2c3c4]">
                        Floor overview · <span className="text-[#98999c]">Day {data.businessDate}</span>
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        <p className="text-[36px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-white">
                          {data.kpi.todayOrders} orders today
                        </p>
                        <span className="hm-pill hm-pill-lime">{readinessPct}% ready</span>
                      </div>
                    </div>
                    <span className="text-[13px] text-[#c2c3c4] tabular-nums">
                      Gross: {fmt(data.kpi.todayGrossPoisha)}
                    </span>
                  </div>

                  <div className="mt-6 grid grid-cols-5 items-end gap-3">
                    {floorBars.map((bar) => {
                      const heightPct =
                        bar.count === 0
                          ? 16
                          : Math.max(22, Math.round((bar.count / maxFloorBar) * 100));
                      return (
                        <div key={bar.label} className="flex flex-col items-start gap-1.5">
                          <div className="flex h-[72px] w-full items-end">
                            <div
                              className={`w-full rounded-[8px] transition-all ${
                                bar.current ? 'hm-hatched-lime' : 'bg-white/15'
                              }`}
                              style={{ height: `${heightPct}%` }}
                            />
                          </div>
                          <div className="leading-tight">
                            <p className={`text-[12px] font-semibold tabular-nums ${bar.current ? 'text-[#c8f03c]' : 'text-white'}`}>
                              {bar.count}
                            </p>
                            <p className="text-[10.5px] text-[#98999c]">{bar.label}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {tab === 'pos' && <PosOrderPanel onCreated={loadOverview} />}
            {tab === 'tables' && <TablesQrPanel />}
            {tab === 'payments' && canCash && <PaymentsClosingPanel />}
          </div>
        </main>
      </div>

      {/* Mobile Dark Obsidian Slide-Over Drawer */}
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
                  {isWaiter ? (
                    <Bell className="h-4 w-4" strokeWidth={2.3} />
                  ) : (
                    <ShoppingBag className="h-4 w-4" strokeWidth={2.3} />
                  )}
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
                  Floor Service
                </p>
                {visibleTabs.map((item) => {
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
                  Portals
                </p>
                {canKds && (
                  <a
                    href={APP_URLS.kitchen}
                    className="flex min-h-[42px] w-full items-center gap-2.5 rounded-[10px] px-3 text-[13.5px] text-[#c2c3c4]"
                  >
                    <ChefHat className="h-4 w-4 text-[#98999c]" />
                    <span>Kitchen KDS</span>
                  </a>
                )}
                {canAdmin && (
                  <a
                    href={APP_URLS.admin}
                    className="flex min-h-[42px] w-full items-center gap-2.5 rounded-[10px] px-3 text-[13.5px] text-[#c2c3c4]"
                  >
                    <Store className="h-4 w-4 text-[#98999c]" />
                    <span>Restaurant Admin</span>
                  </a>
                )}
                <a
                  href={`${APP_URLS.customer}/r/${rest.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-[42px] w-full items-center gap-2.5 rounded-[10px] px-3 text-[13.5px] text-[#c2c3c4]"
                >
                  <ExternalLink className="h-4 w-4 text-[#98999c]" />
                  <span>Live Menu</span>
                </a>
              </div>
            </nav>
          </aside>
        </div>
      )}

      {/* Mobile Floating Dark Obsidian Bottom Dock */}
      <nav
        aria-label="Staff Navigation"
        className="fixed inset-x-0 bottom-[calc(10px+env(safe-area-inset-bottom))] z-30 mx-auto flex min-h-[60px] w-[min(92vw,390px)] items-center justify-around rounded-[24px] border border-[#2b2d31] bg-[#16181d] px-2 shadow-2xl lg:hidden"
      >
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const active = t.id === 'more' ? isMoreSection : tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`relative flex min-h-[44px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[14px] px-3 text-[11px] transition ${
                active ? 'font-semibold text-[#c8f03c]' : 'font-medium text-[#98999c] hover:text-white'
              }`}
            >
              <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.1 : 1.75} />
              <span>{t.shortLabel}</span>
              {t.id === 'orders' && urgentBadgeCount > 0 && (
                <span className="absolute right-2 top-1 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[#c8f03c] px-1 text-[10px] font-bold leading-[16px] text-[#16181d] tabular-nums">
                  {urgentBadgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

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
