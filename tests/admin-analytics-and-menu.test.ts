import { describe, it, expect, beforeAll, vi } from 'vitest';
import { NextRequest } from 'next/server';

// Isolate embedded PGlite directory from any running dev server BEFORE static imports run
vi.hoisted(() => {
  process.env.PGLITE_DATA_DIR = require('path').join(
    require('os').tmpdir(),
    `qrdine-admin-test-${require('crypto').randomBytes(4).toString('hex')}`
  );
});

const mockAuthState = {
  restaurantId: '',
  restaurantSlug: 'demo-bistro',
  restaurantName: 'Dhaka Spice House (DEMO)',
  userId: '',
  roleCode: 'owner',
};

vi.mock('@/lib/auth/session', async () => {
  const actual = await vi.importActual<typeof import('@/lib/auth/session')>('@/lib/auth/session');
  return {
    ...actual,
    requireTenantAuth: vi.fn(async () => ({
      userId: mockAuthState.userId,
      email: 'owner@dhakaspice.app',
      fullName: 'Tariq Rahman',
      isSuperAdmin: false,
      sessionId: 'test-session',
      tokenJti: 'test-jti',
      activeRestaurantId: mockAuthState.restaurantId,
      totpEnabled: false,
      twoFaVerified: true,
      stepUpVerifiedAt: null,
      memberships: [],
      restaurantId: mockAuthState.restaurantId,
      restaurantSlug: mockAuthState.restaurantSlug,
      restaurantName: mockAuthState.restaurantName,
      onboardingStatus: 'approved',
      roleCode: mockAuthState.roleCode,
      permissions: new Set(['reports.read', 'reports.export', 'reports.cost_view', 'menu.manage', 'settings.manage']),
    })),
  };
});

import { ensureBootstrapped, rawQuery, withTenantContext } from '@/lib/db';
import { GET as getAnalytics } from '@/app/api/restaurant/analytics/route';
import { GET as getMenu, POST as postMenu, PATCH as patchMenu } from '@/app/api/restaurant/menu/route';

describe('Restaurant Admin Analytics & Menu CRUD', () => {
  let menuItemId = '';

  beforeAll(async () => {
    await ensureBootstrapped();
    const { rows: [rest] } = await rawQuery<{ id: string }>(
      `SELECT id FROM restaurants WHERE slug = 'demo-bistro' LIMIT 1`
    );
    const { rows: [owner] } = await rawQuery<{ id: string }>(
      `SELECT id FROM users WHERE email = 'owner@dhakaspice.app' LIMIT 1`
    );
    mockAuthState.restaurantId = rest.id;
    mockAuthState.userId = owner.id;

    await withTenantContext(rest.id, async (db) => {
      const { rows: [item] } = await db.query<{ id: string }>(
        `SELECT id FROM menu_items WHERE restaurant_id = $1 AND deleted_at IS NULL LIMIT 1`,
        [rest.id]
      );
      menuItemId = item.id;
    });
  });

  it('returns sourceMix, hourlyDistribution, and categoryPerformance from analytics API', async () => {
    const req = new NextRequest('http://localhost:4000/api/restaurant/analytics?days=30');
    const res = await getAnalytics(req);
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(Array.isArray(body.sourceMix)).toBe(true);
    expect(Array.isArray(body.hourlyDistribution)).toBe(true);
    expect(Array.isArray(body.categoryPerformance)).toBe(true);
    expect(Array.isArray(body.dailyTrend)).toBe(true);
    expect(Array.isArray(body.paymentMix)).toBe(true);
    expect(body.periodDays).toBe(30);
  });

  it('exports sectioned CSV including Summary, Daily Trend, Payment Mix, Order Sources, and Top Items', async () => {
    const req = new NextRequest('http://localhost:4000/api/restaurant/analytics?days=14&export=csv');
    const res = await getAnalytics(req);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/csv');

    const csv = await res.text();
    expect(csv).toContain('Summary');
    expect(csv).toContain('Daily Trend');
    expect(csv).toContain('Payment Mix');
    expect(csv).toContain('Order Sources');
    expect(csv).toContain('Top Items');
  });

  it('updates menu item name, description, price, and prep time via PATCH /api/restaurant/menu', async () => {
    const updatedName = 'Royal Kacchi Special';
    const updatedDesc = 'Slow-cooked saffron basmati with tender mutton.';
    const req = new NextRequest('http://localhost:4000/api/restaurant/menu', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: menuItemId,
        name: updatedName,
        description: updatedDesc,
        pricePoisha: 42500,
        preparationMinutes: 28,
      }),
    });

    const res = await patchMenu(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);

    await withTenantContext(mockAuthState.restaurantId, async (db) => {
      const { rows: [row] } = await db.query<{
        name: string;
        description: string;
        price_poisha: number;
        preparation_minutes: number;
      }>(
        `SELECT name, description, price_poisha, preparation_minutes FROM menu_items WHERE id = $1`,
        [menuItemId]
      );
      expect(row.name).toBe(updatedName);
      expect(row.description).toBe(updatedDesc);
      expect(Number(row.price_poisha)).toBe(42500);
      expect(Number(row.preparation_minutes)).toBe(28);
    });
  });

  it('returns restaurant & settings on GET menu, updates variants/addons/spice/dietary, and supports category CRUD', async () => {
    // 1. Category create -> rename -> verify -> delete
    const catCreate = await postMenu(
      new NextRequest('http://localhost:4000/api/restaurant/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity: 'category', name: 'Chef Seasonal' }),
      })
    );
    expect(catCreate.status).toBe(201);
    const catId = (await catCreate.json()).created.id;

    const catRename = await patchMenu(
      new NextRequest('http://localhost:4000/api/restaurant/menu', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity: 'category', action: 'update', id: catId, name: 'Weekend Specials' }),
      })
    );
    expect(catRename.status).toBe(200);

    // 2. Full item update including variants, addons, spicyLevel, stationCode, costPoisha, dietaryLabels
    const itemPatch = await patchMenu(
      new NextRequest('http://localhost:4000/api/restaurant/menu', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entity: 'item',
          id: menuItemId,
          costPoisha: 19000,
          stationCode: 'grill',
          spicyLevel: 2,
          dietaryLabels: ['Halal', 'Chef Special'],
          variants: [
            { name: 'Regular', priceDeltaPoisha: 0 },
            { name: 'Large', priceDeltaPoisha: 12000 },
          ],
          addons: [{ name: 'Extra Borhani', pricePoisha: 8000 }],
        }),
      })
    );
    expect(itemPatch.status).toBe(200);

    const getRes = await getMenu(new NextRequest('http://localhost:4000/api/restaurant/menu'));
    expect(getRes.status).toBe(200);
    const data = await getRes.json();
    expect(data.restaurant).toBeTruthy();
    expect(data.settings).toBeTruthy();
    expect(data.categories.some((c: { id: string; name: string }) => c.id === catId && c.name === 'Weekend Specials')).toBe(true);

    const updatedItem = data.items.find((i: { id: string }) => i.id === menuItemId);
    expect(updatedItem.station_code).toBe('grill');
    expect(updatedItem.spicy_level).toBe(2);
    expect(Number(updatedItem.cost_poisha)).toBe(19000);
    expect(updatedItem.dietary_labels).toEqual(['Halal', 'Chef Special']);
    expect(data.variants.filter((v: { menu_item_id: string }) => v.menu_item_id === menuItemId).length).toBe(2);
    expect(data.addons.filter((a: { menu_item_id: string }) => a.menu_item_id === menuItemId).length).toBe(1);

    // 3. Delete empty category
    const catDelete = await patchMenu(
      new NextRequest('http://localhost:4000/api/restaurant/menu', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity: 'category', action: 'delete', id: catId }),
      })
    );
    expect(catDelete.status).toBe(200);
  });
});
