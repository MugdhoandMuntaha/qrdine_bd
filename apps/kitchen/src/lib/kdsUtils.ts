export interface KdsItem {
  id: string;
  order_id: string;
  item_name_snapshot: string;
  variant_name_snapshot: string | null;
  quantity: number;
  station_code: string;
  item_status: 'pending' | 'preparing' | 'ready' | 'cancelled';
  special_instructions: string | null;
  modifiers: string[];
}

export interface KdsOrder {
  id: string;
  token_number: string;
  order_source: string;
  status: string;
  payment_status: string;
  payment_method: string;
  priority: number;
  notes: string | null;
  estimated_prep_minutes: number;
  estimated_ready_at: string | null;
  created_at: string;
  table_number: string | null;
  table_name: string | null;
  has_active_ping: boolean;
  items: KdsItem[];
}

export interface KdsStation {
  code: string;
  name: string;
}

export interface ActivePing {
  id: string;
  order_id: string;
  reason: string;
  created_at: string;
  token_number: string;
}

export type KdsStatusFilter = 'all' | 'new' | 'cooking' | 'ready';
export type KdsUrgency = 'ready' | 'critical' | 'warning' | 'new' | 'normal';

export interface AllDaySummaryRow {
  key: string;
  name: string;
  variant: string | null;
  totalQty: number;
  pendingQty: number;
  readyQty: number;
}

export function formatElapsedClock(createdAtIso: string, nowMs: number): string {
  const createdMs = new Date(createdAtIso).getTime();
  const totalSec = Number.isFinite(createdMs) ? Math.max(0, Math.floor((nowMs - createdMs) / 1000)) : 0;
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

export function getOrderElapsedMinutes(createdAtIso: string, nowMs: number): number {
  const createdMs = new Date(createdAtIso).getTime();
  if (!Number.isFinite(createdMs)) return 0;
  return Math.max(0, Math.floor((nowMs - createdMs) / 60000));
}

export function getOrderUrgency(order: KdsOrder, nowMs: number): KdsUrgency {
  if (order.status === 'ready') return 'ready';
  const elapsedMin = getOrderElapsedMinutes(order.created_at, nowMs);
  if (order.status === 'delayed' || order.priority > 0 || order.has_active_ping || elapsedMin >= 15) {
    return 'critical';
  }
  if (elapsedMin >= 10) return 'warning';
  if (order.status === 'submitted' || order.status === 'awaiting_verification' || order.status === 'accepted') {
    return 'new';
  }
  return 'normal';
}

export function getTicketProgress(order: KdsOrder): {
  readyCount: number;
  totalCount: number;
  pct: number;
} {
  const activeItems = (order.items || []).filter((it) => it.item_status !== 'cancelled');
  const totalCount = activeItems.length;
  const readyCount = activeItems.filter((it) => it.item_status === 'ready').length;
  const pct = totalCount > 0 ? Math.round((readyCount / totalCount) * 100) : 0;
  return { readyCount, totalCount, pct };
}

export function filterKdsOrders(orders: KdsOrder[], statusFilter: KdsStatusFilter): KdsOrder[] {
  if (statusFilter === 'all') return orders;
  if (statusFilter === 'new') {
    return orders.filter(
      (o) => o.status === 'submitted' || o.status === 'awaiting_verification' || o.status === 'accepted'
    );
  }
  if (statusFilter === 'cooking') {
    return orders.filter((o) => o.status === 'preparing' || o.status === 'delayed');
  }
  return orders.filter((o) => o.status === 'ready');
}

export function computeAllDaySummary(orders: KdsOrder[]): AllDaySummaryRow[] {
  const map = new Map<string, AllDaySummaryRow>();
  for (const ord of orders) {
    if (ord.status === 'ready') continue;
    for (const it of ord.items || []) {
      if (it.item_status === 'cancelled') continue;
      const variant = it.variant_name_snapshot?.trim() || null;
      const key = `${it.item_name_snapshot.trim().toLowerCase()}::${(variant || '').toLowerCase()}`;
      const existing = map.get(key);
      const qty = Math.max(0, Number(it.quantity) || 0);
      const isReady = it.item_status === 'ready';
      if (existing) {
        existing.totalQty += qty;
        if (isReady) existing.readyQty += qty;
        else existing.pendingQty += qty;
      } else {
        map.set(key, {
          key,
          name: it.item_name_snapshot,
          variant,
          totalQty: qty,
          pendingQty: isReady ? 0 : qty,
          readyQty: isReady ? qty : 0,
        });
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (b.pendingQty !== a.pendingQty) return b.pendingQty - a.pendingQty;
    if (b.totalQty !== a.totalQty) return b.totalQty - a.totalQty;
    return a.name.localeCompare(b.name);
  });
}

export function formatOrderDestination(order: KdsOrder): string {
  if (order.table_number) return `Table ${order.table_number}`;
  return order.order_source.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
