import { describe, it, expect, beforeAll, vi } from 'vitest';
import { NextRequest } from 'next/server';

// Isolate embedded PGlite directory from any running dev server BEFORE static imports run
vi.hoisted(() => {
  process.env.PGLITE_DATA_DIR = require('path').join(
    require('os').tmpdir(),
    `qrdine-floor-test-${require('crypto').randomBytes(4).toString('hex')}`
  );
});

const mockAuthState = {
  restaurantId: '',
  userId: '',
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
      restaurantSlug: 'demo-bistro',
      restaurantName: 'Dhaka Spice House (DEMO)',
      onboardingStatus: 'approved',
      roleCode: 'owner',
      permissions: new Set(['tables.manage', 'staff.manage']),
    })),
  };
});

import { ensureBootstrapped, rawQuery, withTenantContext } from '@/lib/db';
import { GET as getTables, POST as postTables, PATCH as patchTables } from '@/app/api/restaurant/tables/route';

describe('Visual Floor Plan & Layout Editor API + RLS', () => {
  let aromaId = '';
  let tableId = '';
  let waiterUserId = '';
  let fixtureId = '';

  beforeAll(async () => {
    await ensureBootstrapped();
    const { rows: rests } = await rawQuery<{ id: string; slug: string }>(
      `SELECT id, slug FROM restaurants WHERE slug IN ('demo-bistro', 'cafe-aroma')`
    );
    mockAuthState.restaurantId = rests.find((r) => r.slug === 'demo-bistro')!.id;
    aromaId = rests.find((r) => r.slug === 'cafe-aroma')!.id;

    const { rows: [owner] } = await rawQuery<{ id: string }>(
      `SELECT id FROM users WHERE email = 'owner@dhakaspice.app' LIMIT 1`
    );
    mockAuthState.userId = owner.id;

    const { rows: [waiter] } = await rawQuery<{ id: string }>(
      `SELECT id FROM users WHERE email = 'waiter@dhakaspice.app' LIMIT 1`
    );
    waiterUserId = waiter.id;

    await withTenantContext(mockAuthState.restaurantId, async (db) => {
      const { rows: [tbl] } = await db.query<{ id: string }>(
        `SELECT id FROM restaurant_tables WHERE restaurant_id = $1 ORDER BY table_number ASC LIMIT 1`,
        [mockAuthState.restaurantId]
      );
      tableId = tbl.id;
    });
  });

  it('creates an architectural floor fixture and enforces cross-tenant RLS', async () => {
    const createReq = new NextRequest('http://localhost:4000/api/restaurant/tables', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_fixture',
        kind: 'kitchen',
        label: 'Main Kitchen Pass',
        posX: 160,
        posY: 32,
        width: 240,
        height: 56,
        rotationDeg: 0,
      }),
    });
    const res = await postTables(createReq);
    expect(res.status).toBe(201);
    const body = await res.json();
    fixtureId = body.created.id;
    expect(fixtureId).toBeTruthy();

    // Cross-tenant isolation check: Cafe Aroma must NOT see Dhaka Spice's fixture
    await withTenantContext(aromaId, async (db) => {
      const { rows } = await db.query(`SELECT id FROM floor_fixtures WHERE id = $1`, [fixtureId]);
      expect(rows.length).toBe(0);
    });
  });

  it('assigns waiter, updates seats/shape, batch saves layout, and returns enriched GET payload', async () => {
    const detailReq = new NextRequest('http://localhost:4000/api/restaurant/tables', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_table_details',
        tableId,
        seatsCount: 6,
        shape: 'rectangle',
        assignedWaiterUserId: waiterUserId,
        width: 144,
        height: 88,
        rotationDeg: 45,
      }),
    });
    const detailRes = await patchTables(detailReq);
    expect(detailRes.status).toBe(200);

    const saveReq = new NextRequest('http://localhost:4000/api/restaurant/tables', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'save_floor_layout',
        tables: [{ tableId, posX: 256, posY: 192, width: 160, height: 96, rotationDeg: 90 }],
        fixtures: [{ fixtureId, posX: 320, posY: 48, width: 224, height: 64, rotationDeg: 0 }],
      }),
    });
    const saveRes = await patchTables(saveReq);
    expect(saveRes.status).toBe(200);

    const getRes = await getTables();
    expect(getRes.status).toBe(200);
    const data = await getRes.json();

    expect(Array.isArray(data.fixtures)).toBe(true);
    expect(Array.isArray(data.staffMembers)).toBe(true);
    expect(data.staffMembers.length).toBeGreaterThan(0);

    const updatedTable = data.tables.find((t: { id: string }) => t.id === tableId);
    expect(updatedTable.seats_count).toBe(6);
    expect(updatedTable.shape).toBe('rectangle');
    expect(updatedTable.assigned_waiter_user_id).toBe(waiterUserId);
    expect(updatedTable.waiter_email).toBe('waiter@dhakaspice.app');
    expect(updatedTable.pos_x).toBe(256);
    expect(updatedTable.pos_y).toBe(192);
    expect(updatedTable.width).toBe(160);
    expect(updatedTable.height).toBe(96);
    expect(updatedTable.rotation_deg).toBe(90);

    const updatedFixture = data.fixtures.find((f: { id: string }) => f.id === fixtureId);
    expect(updatedFixture.pos_x).toBe(320);
    expect(updatedFixture.pos_y).toBe(48);
    expect(updatedFixture.width).toBe(224);
  });

  it('supports full CRUD for tables, zones, and counter QRs', async () => {
    // 1. Zone CRUD: create -> rename -> delete
    const zCreate = await postTables(
      new NextRequest('http://localhost:4000/api/restaurant/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create_zone', name: 'Rooftop Terrace' }),
      })
    );
    expect(zCreate.status).toBe(201);
    const zoneId = (await zCreate.json()).created.id;

    const zUpdate = await patchTables(
      new NextRequest('http://localhost:4000/api/restaurant/tables', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update_zone', zoneId, name: 'Sky Lounge' }),
      })
    );
    expect(zUpdate.status).toBe(200);

    // 2. Table CRUD: create -> update -> delete
    const tCreate = await postTables(
      new NextRequest('http://localhost:4000/api/restaurant/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_table',
          tableNumber: 'T99',
          displayName: 'VIP Corner',
          zoneId,
          seatsCount: 4,
          shape: 'round',
        }),
      })
    );
    expect(tCreate.status).toBe(201);
    const newTableId = (await tCreate.json()).created.id;

    const tDelete = await patchTables(
      new NextRequest('http://localhost:4000/api/restaurant/tables', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_table', tableId: newTableId }),
      })
    );
    expect(tDelete.status).toBe(200);

    // 3. Delete zone (succeeds cleanly)
    const zDelete = await patchTables(
      new NextRequest('http://localhost:4000/api/restaurant/tables', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_zone', zoneId }),
      })
    );
    expect(zDelete.status).toBe(200);

    // 4. Counter QR CRUD: create -> delete (revoke)
    const cqCreate = await postTables(
      new NextRequest('http://localhost:4000/api/restaurant/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create_counter_qr', label: 'Patio Counter', qrType: 'counter' }),
      })
    );
    expect(cqCreate.status).toBe(201);
    const qrId = (await cqCreate.json()).created.id;

    const cqDelete = await patchTables(
      new NextRequest('http://localhost:4000/api/restaurant/tables', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_counter_qr', qrId }),
      })
    );
    expect(cqDelete.status).toBe(200);

    // Confirm deleted table & revoked counter QR are absent from GET
    const getRes = await getTables();
    const after = await getRes.json();
    expect(after.tables.some((t: { id: string }) => t.id === newTableId)).toBe(false);
    expect(after.zones.some((z: { id: string }) => z.id === zoneId)).toBe(false);
    expect(after.counterQrs.some((q: { id: string }) => q.id === qrId)).toBe(false);
  });
});
