import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireTenantAuth } from '@/lib/auth/session';
import { withTenantContext } from '@/lib/db';
import { handleApiError, DomainError } from '@/lib/api-helpers';
import { assertTableLimit } from '@/lib/entitlements';
import { generateOpaqueToken } from '@/lib/utils';
import { writeAuditLog } from '@/lib/audit';

export async function GET() {
  try {
    const ctx = await requireTenantAuth(['tables.manage']);
    const data = await withTenantContext(ctx.restaurantId, async (db) => {
      const { rows: [bundle] } = await db.query<{ payload: Record<string, unknown> }>(
        `SELECT json_build_object(
           'zones', COALESCE((
             SELECT json_agg(z ORDER BY z.sort_order ASC, z.name ASC)
             FROM table_zones z WHERE z.restaurant_id = $1
           ), '[]'::json),
           'tables', COALESCE((
             SELECT json_agg(row_to_json(tbl) ORDER BY tbl.sort_order ASC, tbl.table_number ASC)
             FROM (
               SELECT t.*, p.pos_x, p.pos_y, p.width, p.height, p.rotation_deg,
                      up.full_name AS waiter_name, u.email AS waiter_email,
                      q.id AS qr_id, q.opaque_code, q.token_version, q.last_scanned_at,
                      ts.id AS open_session_id, ts.opened_at AS session_opened_at
               FROM restaurant_tables t
               LEFT JOIN table_layout_positions p ON p.table_id = t.id
               LEFT JOIN users u ON u.id = t.assigned_waiter_user_id
               LEFT JOIN user_profiles up ON up.user_id = u.id
               LEFT JOIN qr_tokens q ON q.table_id = t.id AND q.is_active = TRUE AND q.qr_type = 'table'
               LEFT JOIN table_sessions ts ON ts.table_id = t.id AND ts.status = 'open'
               WHERE t.restaurant_id = $1
             ) tbl
           ), '[]'::json),
           'fixtures', COALESCE((
             SELECT json_agg(fx ORDER BY fx.created_at ASC)
             FROM floor_fixtures fx WHERE fx.restaurant_id = $1
           ), '[]'::json),
           'staffMembers', COALESCE((
             SELECT json_agg(row_to_json(st) ORDER BY st.role_rank ASC, st.sort_name ASC)
             FROM (
               SELECT m.user_id, m.role_code, up.full_name, u.email,
                      CASE WHEN m.role_code = 'waiter' THEN 0 WHEN m.role_code = 'manager' THEN 1 ELSE 2 END AS role_rank,
                      COALESCE(up.full_name, u.email) AS sort_name
               FROM restaurant_memberships m
               JOIN users u ON u.id = m.user_id
               LEFT JOIN user_profiles up ON up.user_id = u.id
               WHERE m.restaurant_id = $1 AND m.status = 'active'
             ) st
           ), '[]'::json),
           'counterQrs', COALESCE((
             SELECT json_agg(cq ORDER BY cq.created_at ASC)
             FROM qr_tokens cq WHERE cq.restaurant_id = $1 AND cq.table_id IS NULL AND cq.is_active = TRUE
           ), '[]'::json),
           'serviceRequests', COALESCE((
             SELECT json_agg(row_to_json(sr_row) ORDER BY sr_row.created_at DESC)
             FROM (
               SELECT sr.*, t.table_number, t.display_name AS table_name
               FROM service_requests sr
               LEFT JOIN restaurant_tables t ON t.id = sr.table_id
               WHERE sr.restaurant_id = $1 AND sr.status != 'resolved'
             ) sr_row
           ), '[]'::json)
         ) AS payload`,
        [ctx.restaurantId]
      );
      return bundle.payload;
    });

    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

const FixtureKindSchema = z.enum(['wall', 'door', 'kitchen', 'bar', 'cashier', 'restroom', 'pillar']);

const CreateTableSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create_zone'),
    name: z.string().min(2).max(60),
  }),
  z.object({
    action: z.literal('create_table'),
    tableNumber: z.string().min(1).max(20),
    displayName: z.string().min(1).max(60),
    zoneId: z.string().uuid().nullable().optional(),
    seatsCount: z.number().int().min(1).max(30).default(4),
    shape: z.enum(['round', 'square', 'rectangle']).default('square'),
    posX: z.number().int().min(-500).max(2000).optional(),
    posY: z.number().int().min(-500).max(2000).optional(),
    width: z.number().int().min(48).max(400).optional(),
    height: z.number().int().min(48).max(400).optional(),
    rotationDeg: z.number().int().min(-360).max(360).optional(),
    assignedWaiterUserId: z.string().uuid().nullable().optional(),
  }),
  z.object({
    action: z.literal('create_fixture'),
    zoneId: z.string().uuid().nullable().optional(),
    kind: FixtureKindSchema,
    label: z.string().max(60).optional(),
    posX: z.number().int().min(-500).max(2000).default(80),
    posY: z.number().int().min(-500).max(2000).default(80),
    width: z.number().int().min(8).max(960).default(120),
    height: z.number().int().min(8).max(620).default(48),
    rotationDeg: z.number().int().min(-360).max(360).default(0),
  }),
  z.object({
    action: z.literal('create_counter_qr'),
    label: z.string().min(2).max(60),
    qrType: z.enum(['counter', 'menu_only']).default('counter'),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantAuth(['tables.manage']);
    const body = CreateTableSchema.parse(await req.json());

    const result = await withTenantContext(ctx.restaurantId, async (db) => {
      if (body.action === 'create_zone') {
        const { rows: [zRow] } = await db.query(
          `INSERT INTO table_zones (restaurant_id, name) VALUES ($1, $2) RETURNING *`,
          [ctx.restaurantId, body.name.trim()]
        );
        return zRow;
      }

      if (body.action === 'create_counter_qr') {
        const opaqueCode = `qr-${generateOpaqueToken(12)}`;
        const { rows: [qr] } = await db.query(
          `INSERT INTO qr_tokens (restaurant_id, table_id, qr_type, opaque_code, label)
           VALUES ($1, NULL, $2, $3, $4) RETURNING *`,
          [ctx.restaurantId, body.qrType, opaqueCode, body.label.trim()]
        );
        return qr;
      }

      if (body.action === 'create_fixture') {
        const { rows: [fx] } = await db.query(
          `INSERT INTO floor_fixtures (restaurant_id, zone_id, kind, label, pos_x, pos_y, width, height, rotation_deg)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
          [
            ctx.restaurantId,
            body.zoneId ?? null,
            body.kind,
            (body.label ?? '').trim(),
            body.posX,
            body.posY,
            body.width,
            body.height,
            body.rotationDeg,
          ]
        );
        return fx;
      }

      await assertTableLimit(db, ctx.restaurantId);
      if (body.assignedWaiterUserId) {
        const { rows: member } = await db.query(
          `SELECT 1 FROM restaurant_memberships WHERE restaurant_id = $1 AND user_id = $2 AND status = 'active' LIMIT 1`,
          [ctx.restaurantId, body.assignedWaiterUserId]
        );
        if (member.length === 0) {
          throw new DomainError('Assigned waiter is not an active staff member of this restaurant', 400, 'INVALID_WAITER');
        }
      }

      const { rows: [tbl] } = await db.query<{ id: string }>(
        `INSERT INTO restaurant_tables (restaurant_id, zone_id, table_number, display_name, seats_count, shape, assigned_waiter_user_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [
          ctx.restaurantId,
          body.zoneId ?? null,
          body.tableNumber.trim(),
          body.displayName.trim(),
          body.seatsCount,
          body.shape,
          body.assignedWaiterUserId ?? null,
        ]
      );
      const posX = body.posX ?? 60;
      const posY = body.posY ?? 60;
      const width = body.width ?? (body.shape === 'rectangle' ? 148 : 96);
      const height = body.height ?? 96;
      const rotationDeg = body.rotationDeg ?? 0;
      const opaqueCode = `qr-${generateOpaqueToken(12)}`;

      await Promise.all([
        db.query(
          `INSERT INTO table_layout_positions (table_id, restaurant_id, pos_x, pos_y, width, height, rotation_deg)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [tbl.id, ctx.restaurantId, posX, posY, width, height, rotationDeg]
        ),
        db.query(
          `INSERT INTO qr_tokens (restaurant_id, table_id, qr_type, opaque_code, label)
           VALUES ($1, $2, 'table', $3, $4)`,
          [ctx.restaurantId, tbl.id, opaqueCode, `${body.displayName.trim()} QR`]
        ),
      ]);

      return {
        ...tbl,
        pos_x: posX,
        pos_y: posY,
        width,
        height,
        rotation_deg: rotationDeg,
        opaque_code: opaqueCode,
        token_version: 1,
        waiter_name: null,
        waiter_email: null,
      };
    });

    return NextResponse.json({ ok: true, created: result }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

const LayoutTableItemSchema = z.object({
  tableId: z.string().uuid(),
  posX: z.number().int().min(-500).max(2000),
  posY: z.number().int().min(-500).max(2000),
  width: z.number().int().min(48).max(400),
  height: z.number().int().min(48).max(400),
  rotationDeg: z.number().int().min(-360).max(360).default(0),
});

const LayoutFixtureItemSchema = z.object({
  fixtureId: z.string().uuid(),
  posX: z.number().int().min(-500).max(2000),
  posY: z.number().int().min(-500).max(2000),
  width: z.number().int().min(8).max(960),
  height: z.number().int().min(8).max(620),
  rotationDeg: z.number().int().min(-360).max(360).default(0),
});

const PatchTableSchema = z.object({
  action: z.enum([
    'update_status',
    'update_layout',
    'save_floor_layout',
    'update_table_details',
    'delete_table',
    'update_zone',
    'delete_zone',
    'delete_counter_qr',
    'update_fixture',
    'delete_fixture',
    'regenerate_qr',
    'close_session',
    'resolve_service_request',
  ]),
  tableId: z.string().uuid().optional(),
  qrId: z.string().uuid().optional(),
  fixtureId: z.string().uuid().optional(),
  serviceRequestId: z.string().uuid().optional(),
  name: z.string().min(2).max(60).optional(),
  status: z.enum(['available', 'occupied', 'ordering', 'needs_service', 'closed']).optional(),
  posX: z.number().int().min(-500).max(2000).optional(),
  posY: z.number().int().min(-500).max(2000).optional(),
  width: z.number().int().min(8).max(960).optional(),
  height: z.number().int().min(8).max(620).optional(),
  rotationDeg: z.number().int().min(-360).max(360).optional(),
  tableNumber: z.string().min(1).max(20).optional(),
  displayName: z.string().min(1).max(60).optional(),
  zoneId: z.string().uuid().nullable().optional(),
  seatsCount: z.number().int().min(1).max(30).optional(),
  shape: z.enum(['round', 'square', 'rectangle']).optional(),
  assignedWaiterUserId: z.string().uuid().nullable().optional(),
  label: z.string().max(60).optional(),
  kind: FixtureKindSchema.optional(),
  tables: z.array(LayoutTableItemSchema).optional(),
  fixtures: z.array(LayoutFixtureItemSchema).optional(),
  reason: z.string().max(200).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requireTenantAuth(['tables.manage']);
    const body = PatchTableSchema.parse(await req.json());

    await withTenantContext(ctx.restaurantId, async (db) => {
      if (body.action === 'resolve_service_request' && body.serviceRequestId) {
        const { rows: [sr] } = await db.query<{ table_id: string | null }>(
          `UPDATE service_requests SET status = 'resolved', acknowledged_by = $1, resolved_at = NOW()
           WHERE restaurant_id = $2 AND id = $3 RETURNING table_id`,
          [ctx.userId, ctx.restaurantId, body.serviceRequestId]
        );
        if (sr?.table_id) {
          await db.query(
            `UPDATE restaurant_tables SET status = 'occupied', updated_at = NOW()
             WHERE restaurant_id = $1 AND id = $2 AND status = 'needs_service'`,
            [ctx.restaurantId, sr.table_id]
          );
        }
        return;
      }

      if (body.action === 'save_floor_layout') {
        const tblItems = body.tables ?? [];
        const fxItems = body.fixtures ?? [];
        const ops: Array<Promise<unknown>> = [];
        if (tblItems.length > 0) {
          ops.push(
            db.query(
              `INSERT INTO table_layout_positions (table_id, restaurant_id, pos_x, pos_y, width, height, rotation_deg)
               SELECT x."tableId", $1::uuid, x."posX", x."posY", x."width", x."height", x."rotationDeg"
               FROM jsonb_to_recordset($2::jsonb) AS x(
                 "tableId" uuid, "posX" int, "posY" int, "width" int, "height" int, "rotationDeg" int
               )
               ON CONFLICT (table_id) DO UPDATE
                 SET pos_x = EXCLUDED.pos_x,
                     pos_y = EXCLUDED.pos_y,
                     width = EXCLUDED.width,
                     height = EXCLUDED.height,
                     rotation_deg = EXCLUDED.rotation_deg
                 WHERE table_layout_positions.restaurant_id = $1::uuid`,
              [ctx.restaurantId, JSON.stringify(tblItems)]
            )
          );
        }
        if (fxItems.length > 0) {
          ops.push(
            db.query(
              `UPDATE floor_fixtures f
               SET pos_x = x."posX",
                   pos_y = x."posY",
                   width = x."width",
                   height = x."height",
                   rotation_deg = x."rotationDeg",
                   updated_at = NOW()
               FROM jsonb_to_recordset($2::jsonb) AS x(
                 "fixtureId" uuid, "posX" int, "posY" int, "width" int, "height" int, "rotationDeg" int
               )
               WHERE f.restaurant_id = $1::uuid AND f.id = x."fixtureId"`,
              [ctx.restaurantId, JSON.stringify(fxItems)]
            )
          );
        }
        await Promise.all(ops);
        await writeAuditLog(db, {
          restaurantId: ctx.restaurantId,
          actorUserId: ctx.userId,
          actorRole: ctx.roleCode,
          action: 'floor_layout.saved',
          entityType: 'restaurant',
          entityId: ctx.restaurantId,
          reason: `Saved ${tblItems.length} table(s) and ${fxItems.length} fixture(s)`,
        });
        return;
      }

      if (body.action === 'update_fixture') {
        if (!body.fixtureId) throw new DomainError('fixtureId is required', 400, 'MISSING_FIXTURE');
        await db.query(
          `UPDATE floor_fixtures
           SET label = COALESCE($1, label),
               kind = COALESCE($2, kind),
               zone_id = CASE WHEN $3::boolean THEN $4 ELSE zone_id END,
               pos_x = COALESCE($5, pos_x),
               pos_y = COALESCE($6, pos_y),
               width = COALESCE($7, width),
               height = COALESCE($8, height),
               rotation_deg = COALESCE($9, rotation_deg),
               updated_at = NOW()
           WHERE restaurant_id = $10 AND id = $11`,
          [
            body.label !== undefined ? body.label.trim() : null,
            body.kind ?? null,
            body.zoneId !== undefined,
            body.zoneId ?? null,
            body.posX ?? null,
            body.posY ?? null,
            body.width ?? null,
            body.height ?? null,
            body.rotationDeg ?? null,
            ctx.restaurantId,
            body.fixtureId,
          ]
        );
        return;
      }

      if (body.action === 'delete_fixture') {
        if (!body.fixtureId) throw new DomainError('fixtureId is required', 400, 'MISSING_FIXTURE');
        await db.query(
          `DELETE FROM floor_fixtures WHERE restaurant_id = $1 AND id = $2`,
          [ctx.restaurantId, body.fixtureId]
        );
        return;
      }

      if (body.action === 'update_zone') {
        if (!body.zoneId || !body.name) throw new DomainError('zoneId and name are required', 400, 'MISSING_ZONE');
        await db.query(
          `UPDATE table_zones SET name = $1 WHERE restaurant_id = $2 AND id = $3`,
          [body.name.trim(), ctx.restaurantId, body.zoneId]
        );
        return;
      }

      if (body.action === 'delete_zone') {
        if (!body.zoneId) throw new DomainError('zoneId is required', 400, 'MISSING_ZONE');
        await db.query(
          `DELETE FROM table_zones WHERE restaurant_id = $1 AND id = $2`,
          [ctx.restaurantId, body.zoneId]
        );
        return;
      }

      if (body.action === 'delete_counter_qr') {
        if (!body.qrId) throw new DomainError('qrId is required', 400, 'MISSING_QR');
        await db.query(
          `UPDATE qr_tokens
           SET is_active = FALSE, revoked_at = NOW(), revoked_reason = $1
           WHERE restaurant_id = $2 AND id = $3 AND table_id IS NULL`,
          [body.reason || 'Removed by admin', ctx.restaurantId, body.qrId]
        );
        return;
      }

      if (!body.tableId) throw new DomainError('tableId is required', 400, 'MISSING_TABLE');

      if (body.action === 'delete_table') {
        await deleteTableSafely(db, ctx, body.tableId, body.reason);
        return;
      }

      if (body.action === 'update_table_details') {
        if (body.assignedWaiterUserId) {
          const { rows: member } = await db.query(
            `SELECT 1 FROM restaurant_memberships WHERE restaurant_id = $1 AND user_id = $2 AND status = 'active' LIMIT 1`,
            [ctx.restaurantId, body.assignedWaiterUserId]
          );
          if (member.length === 0) {
            throw new DomainError('Assigned waiter is not an active staff member of this restaurant', 400, 'INVALID_WAITER');
          }
        }
        await db.query(
          `UPDATE restaurant_tables
           SET table_number = COALESCE($1, table_number),
               display_name = COALESCE($2, display_name),
               zone_id = CASE WHEN $3::boolean THEN $4 ELSE zone_id END,
               seats_count = COALESCE($5, seats_count),
               shape = COALESCE($6, shape),
               assigned_waiter_user_id = CASE WHEN $7::boolean THEN $8 ELSE assigned_waiter_user_id END,
               updated_at = NOW()
           WHERE restaurant_id = $9 AND id = $10`,
          [
            body.tableNumber ? body.tableNumber.trim() : null,
            body.displayName ? body.displayName.trim() : null,
            body.zoneId !== undefined,
            body.zoneId ?? null,
            body.seatsCount ?? null,
            body.shape ?? null,
            body.assignedWaiterUserId !== undefined,
            body.assignedWaiterUserId ?? null,
            ctx.restaurantId,
            body.tableId,
          ]
        );
        if (body.width !== undefined || body.height !== undefined || body.rotationDeg !== undefined) {
          const { rows: existing } = await db.query<{ table_id: string }>(
            `SELECT table_id FROM table_layout_positions WHERE restaurant_id = $1 AND table_id = $2 LIMIT 1`,
            [ctx.restaurantId, body.tableId]
          );
          if (existing.length > 0) {
            await db.query(
              `UPDATE table_layout_positions
               SET width = COALESCE($1, width),
                   height = COALESCE($2, height),
                   rotation_deg = COALESCE($3, rotation_deg)
               WHERE restaurant_id = $4 AND table_id = $5`,
              [
                body.width ? Math.max(48, Math.min(400, body.width)) : null,
                body.height ? Math.max(48, Math.min(400, body.height)) : null,
                body.rotationDeg ?? null,
                ctx.restaurantId,
                body.tableId,
              ]
            );
          } else {
            await db.query(
              `INSERT INTO table_layout_positions (table_id, restaurant_id, pos_x, pos_y, width, height, rotation_deg)
               VALUES ($1, $2, 60, 60, $3, $4, $5)`,
              [
                body.tableId,
                ctx.restaurantId,
                body.width ? Math.max(48, Math.min(400, body.width)) : 96,
                body.height ? Math.max(48, Math.min(400, body.height)) : 96,
                body.rotationDeg ?? 0,
              ]
            );
          }
        }
        return;
      }

      if (body.action === 'update_status' && body.status) {
        await db.query(
          `UPDATE restaurant_tables SET status = $1, updated_at = NOW() WHERE restaurant_id = $2 AND id = $3`,
          [body.status, ctx.restaurantId, body.tableId]
        );
      } else if (body.action === 'update_layout') {
        await db.query(
          `UPDATE table_layout_positions SET pos_x = COALESCE($1, pos_x), pos_y = COALESCE($2, pos_y)
           WHERE restaurant_id = $3 AND table_id = $4`,
          [body.posX ?? null, body.posY ?? null, ctx.restaurantId, body.tableId]
        );
      } else if (body.action === 'close_session') {
        await db.query(
          `UPDATE table_sessions SET status = 'closed', closed_by_user_id = $1, closed_at = NOW()
           WHERE restaurant_id = $2 AND table_id = $3 AND status = 'open'`,
          [ctx.userId, ctx.restaurantId, body.tableId]
        );
        await db.query(
          `UPDATE restaurant_tables SET status = 'available', updated_at = NOW() WHERE restaurant_id = $1 AND id = $2`,
          [ctx.restaurantId, body.tableId]
        );
      } else if (body.action === 'regenerate_qr') {
        const { rows: oldQrs } = await db.query<{ token_version: number; label: string }>(
          `UPDATE qr_tokens SET is_active = FALSE, revoked_at = NOW(), revoked_reason = $1
           WHERE restaurant_id = $2 AND table_id = $3 AND is_active = TRUE
           RETURNING token_version, label`,
          [body.reason || 'Regenerated by staff', ctx.restaurantId, body.tableId]
        );
        const nextVer = (oldQrs[0]?.token_version ?? 0) + 1;
        const label = oldQrs[0]?.label ?? 'Table QR';
        const opaqueCode = `qr-${generateOpaqueToken(12)}`;
        await db.query(
          `INSERT INTO qr_tokens (restaurant_id, table_id, qr_type, opaque_code, token_version, label)
           VALUES ($1, $2, 'table', $3, $4, $5)`,
          [ctx.restaurantId, body.tableId, opaqueCode, nextVer, label]
        );
        await writeAuditLog(db, {
          restaurantId: ctx.restaurantId,
          actorUserId: ctx.userId,
          actorRole: ctx.roleCode,
          action: 'qr.regenerated',
          entityType: 'restaurant_table',
          entityId: body.tableId,
          reason: body.reason || 'QR regenerated',
        });
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

async function deleteTableSafely(
  db: { query: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: T[]; rowCount: number }> },
  ctx: { restaurantId: string; userId: string; roleCode: string },
  tableId: string,
  reason?: string
) {
  const { rows: activeOrders } = await db.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count
     FROM orders
     WHERE restaurant_id = $1 AND table_id = $2
       AND status IN ('submitted', 'awaiting_verification', 'accepted', 'preparing', 'delayed', 'ready')`,
    [ctx.restaurantId, tableId]
  );
  if (Number(activeOrders[0]?.count ?? 0) > 0) {
    throw new DomainError(
      'Cannot remove table while it has active orders. Complete or cancel them first.',
      409,
      'TABLE_HAS_ACTIVE_ORDERS'
    );
  }

  const { rows: [tbl] } = await db.query<{ id: string; table_number: string; display_name: string }>(
    `DELETE FROM restaurant_tables
     WHERE restaurant_id = $1 AND id = $2
     RETURNING id, table_number, display_name`,
    [ctx.restaurantId, tableId]
  );
  if (!tbl) {
    throw new DomainError('Table not found', 404, 'TABLE_NOT_FOUND');
  }

  await writeAuditLog(db as Parameters<typeof writeAuditLog>[0], {
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    actorRole: ctx.roleCode,
    action: 'table.deleted',
    entityType: 'restaurant_table',
    entityId: tableId,
    reason: reason || `Removed table ${tbl.table_number}`,
    beforeData: { tableNumber: tbl.table_number, displayName: tbl.display_name },
  });
}

export async function DELETE(req: NextRequest) {
  try {
    const ctx = await requireTenantAuth(['tables.manage']);
    const tableId = req.nextUrl.searchParams.get('tableId');
    if (!tableId || !z.string().uuid().safeParse(tableId).success) {
      throw new DomainError('Valid tableId query parameter is required', 400, 'MISSING_TABLE');
    }

    await withTenantContext(ctx.restaurantId, async (db) => {
      await deleteTableSafely(db, ctx, tableId);
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
