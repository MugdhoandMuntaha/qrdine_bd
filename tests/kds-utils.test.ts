import { describe, it, expect } from 'vitest';
import {
  computeAllDaySummary,
  filterKdsOrders,
  formatElapsedClock,
  getOrderUrgency,
  getTicketProgress,
  type KdsOrder,
} from '../apps/kitchen/src/lib/kdsUtils';

function makeOrder(overrides: Partial<KdsOrder> = {}): KdsOrder {
  return {
    id: overrides.id ?? 'ord-1',
    token_number: overrides.token_number ?? '101',
    order_source: overrides.order_source ?? 'table_qr',
    status: overrides.status ?? 'preparing',
    payment_status: overrides.payment_status ?? 'paid',
    payment_method: overrides.payment_method ?? 'online',
    priority: overrides.priority ?? 0,
    notes: overrides.notes ?? null,
    estimated_prep_minutes: overrides.estimated_prep_minutes ?? 15,
    estimated_ready_at: overrides.estimated_ready_at ?? null,
    created_at: overrides.created_at ?? '2026-12-30T12:00:00.000Z',
    table_number: overrides.table_number ?? 'T1',
    table_name: overrides.table_name ?? 'Window',
    has_active_ping: overrides.has_active_ping ?? false,
    items: overrides.items ?? [],
  };
}

describe('KDS utils', () => {
  const baseMs = new Date('2026-12-30T12:00:00.000Z').getTime();

  it('formats elapsed timer as MM:SS or H:MM:SS', () => {
    expect(formatElapsedClock('2026-12-30T12:00:00.000Z', baseMs + 65_000)).toBe('01:05');
    expect(formatElapsedClock('2026-12-30T12:00:00.000Z', baseMs + 754_000)).toBe('12:34');
    expect(formatElapsedClock('2026-12-30T12:00:00.000Z', baseMs + 3_723_000)).toBe('1:02:03');
  });

  it('classifies order urgency accurately', () => {
    expect(getOrderUrgency(makeOrder({ status: 'ready' }), baseMs + 20 * 60_000)).toBe('ready');
    expect(getOrderUrgency(makeOrder({ status: 'delayed' }), baseMs + 2 * 60_000)).toBe('critical');
    expect(getOrderUrgency(makeOrder({ priority: 1 }), baseMs + 2 * 60_000)).toBe('critical');
    expect(getOrderUrgency(makeOrder({ has_active_ping: true }), baseMs + 2 * 60_000)).toBe('critical');
    expect(getOrderUrgency(makeOrder({ status: 'preparing' }), baseMs + 15 * 60_000)).toBe('critical');
    expect(getOrderUrgency(makeOrder({ status: 'preparing' }), baseMs + 11 * 60_000)).toBe('warning');
    expect(getOrderUrgency(makeOrder({ status: 'accepted' }), baseMs + 2 * 60_000)).toBe('new');
    expect(getOrderUrgency(makeOrder({ status: 'preparing' }), baseMs + 4 * 60_000)).toBe('normal');
  });

  it('computes ticket item progress excluding cancelled items', () => {
    const order = makeOrder({
      items: [
        { id: '1', order_id: 'ord-1', item_name_snapshot: 'Burger', variant_name_snapshot: null, quantity: 1, station_code: 'grill', item_status: 'ready', special_instructions: null, modifiers: [] },
        { id: '2', order_id: 'ord-1', item_name_snapshot: 'Fries', variant_name_snapshot: null, quantity: 1, station_code: 'fry', item_status: 'preparing', special_instructions: null, modifiers: [] },
        { id: '3', order_id: 'ord-1', item_name_snapshot: 'Shake', variant_name_snapshot: null, quantity: 1, station_code: 'bar', item_status: 'cancelled', special_instructions: null, modifiers: [] },
      ],
    });
    expect(getTicketProgress(order)).toEqual({ readyCount: 1, totalCount: 2, pct: 50 });
  });

  it('filters orders cleanly by status bucket', () => {
    const orders = [
      makeOrder({ id: '1', status: 'submitted' }),
      makeOrder({ id: '2', status: 'accepted' }),
      makeOrder({ id: '3', status: 'preparing' }),
      makeOrder({ id: '4', status: 'delayed' }),
      makeOrder({ id: '5', status: 'ready' }),
    ];
    expect(filterKdsOrders(orders, 'all').map((o) => o.id)).toEqual(['1', '2', '3', '4', '5']);
    expect(filterKdsOrders(orders, 'new').map((o) => o.id)).toEqual(['1', '2']);
    expect(filterKdsOrders(orders, 'cooking').map((o) => o.id)).toEqual(['3', '4']);
    expect(filterKdsOrders(orders, 'ready').map((o) => o.id)).toEqual(['5']);
  });

  it('aggregates all-day prep counts excluding ready orders and cancelled items', () => {
    const orders = [
      makeOrder({
        id: '1',
        status: 'preparing',
        items: [
          { id: 'a', order_id: '1', item_name_snapshot: 'Chicken Chaap', variant_name_snapshot: 'Full', quantity: 2, station_code: 'grill', item_status: 'pending', special_instructions: null, modifiers: [] },
          { id: 'b', order_id: '1', item_name_snapshot: 'Naan', variant_name_snapshot: null, quantity: 3, station_code: 'oven', item_status: 'ready', special_instructions: null, modifiers: [] },
        ],
      }),
      makeOrder({
        id: '2',
        status: 'accepted',
        items: [
          { id: 'c', order_id: '2', item_name_snapshot: 'Chicken Chaap', variant_name_snapshot: 'Full', quantity: 1, station_code: 'grill', item_status: 'pending', special_instructions: null, modifiers: [] },
          { id: 'd', order_id: '2', item_name_snapshot: 'Coke', variant_name_snapshot: null, quantity: 1, station_code: 'bar', item_status: 'cancelled', special_instructions: null, modifiers: [] },
        ],
      }),
      makeOrder({
        id: '3',
        status: 'ready',
        items: [
          { id: 'e', order_id: '3', item_name_snapshot: 'Chicken Chaap', variant_name_snapshot: 'Full', quantity: 5, station_code: 'grill', item_status: 'ready', special_instructions: null, modifiers: [] },
        ],
      }),
    ];
    const summary = computeAllDaySummary(orders);
    expect(summary).toHaveLength(2);
    expect(summary[0]).toMatchObject({ name: 'Chicken Chaap', variant: 'Full', totalQty: 3, pendingQty: 3, readyQty: 0 });
    expect(summary[1]).toMatchObject({ name: 'Naan', variant: null, totalQty: 3, pendingQty: 0, readyQty: 3 });
  });
});
