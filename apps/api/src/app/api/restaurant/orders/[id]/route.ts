import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireTenantAuth } from '@/lib/auth/session';
import { withTenantContext } from '@/lib/db';
import { handleApiError, DomainError } from '@/lib/api-helpers';
import { transitionOrderStatus } from '@/lib/orders/engine';
import { setOrderPaymentStatusByAdmin } from '@/lib/payments/adapter';
import { writeAuditLog } from '@/lib/audit';
import { realtimeBus } from '@/lib/realtime/bus';
import crypto from 'crypto';

const PatchOrderSchema = z.object({
  action: z.enum(['transition', 'approve_to_kds', 'set_payment_status', 'adjust_eta', 'set_priority', 'ack_ping']),
  nextStatus: z
    .enum([
      'accepted',
      'preparing',
      'delayed',
      'ready',
      'collected',
      'completed',
      'rejected',
      'cancelled',
    ])
    .optional(),
  paymentStatus: z.enum(['paid', 'pending']).optional(),
  startPreparing: z.boolean().optional(),
  reason: z.string().max(300).optional(),
  etaMinutes: z.number().int().min(1).max(180).optional(),
  priority: z.number().int().min(0).max(2).optional(),
  pingId: z.string().uuid().optional(),
});

const OrderIdSchema = z.string().uuid();

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireTenantAuth(['orders.read']);
    const { id: orderId } = await context.params;
    if (!OrderIdSchema.safeParse(orderId).success) {
      throw new DomainError('Invalid order ID', 400, 'INVALID_ORDER_ID');
    }

    const data = await withTenantContext(ctx.restaurantId, async (db) => {
      const { rows: orderRows } = await db.query(
        `SELECT o.*, t.table_number, t.display_name AS table_name
         FROM orders o
         LEFT JOIN restaurant_tables t ON t.id = o.table_id
         WHERE o.restaurant_id = $1 AND o.id = $2
         LIMIT 1`,
        [ctx.restaurantId, orderId]
      );
      if (orderRows.length === 0) {
        throw new DomainError('Order not found', 404, 'ORDER_NOT_FOUND');
      }

      const [itemsRes, paymentRes, cashRes, historyRes] = await Promise.all([
        db.query(
          `SELECT oi.*, COALESCE(
             (SELECT json_agg(json_build_object(
               'name', m.modifier_name_snapshot,
               'price', m.unit_price_poisha,
               'quantity', m.quantity
             ))
             FROM order_item_modifiers m WHERE m.order_item_id = oi.id), '[]'::json
           ) AS modifiers
           FROM order_items oi
           WHERE oi.restaurant_id = $1 AND oi.order_id = $2
           ORDER BY oi.created_at ASC`,
          [ctx.restaurantId, orderId]
        ),
        db.query(
          `SELECT id, amount_poisha, currency, method, provider, status, refunded_amount_poisha, paid_at, created_at
           FROM payments
           WHERE restaurant_id = $1 AND order_id = $2
           ORDER BY created_at DESC
           LIMIT 1`,
          [ctx.restaurantId, orderId]
        ),
        db.query(
          `SELECT cv.id, cv.received_amount_poisha, cv.change_given_poisha, cv.notes, cv.verified_at,
                  u.email AS verified_by_email, up.full_name AS verified_by_name
           FROM cash_verifications cv
           LEFT JOIN users u ON u.id = cv.verified_by_user_id
           LEFT JOIN user_profiles up ON up.user_id = cv.verified_by_user_id
           WHERE cv.restaurant_id = $1 AND cv.order_id = $2
           ORDER BY cv.verified_at DESC
           LIMIT 1`,
          [ctx.restaurantId, orderId]
        ),
        db.query(
          `SELECT h.id, h.previous_status, h.new_status, h.changed_by_role, h.reason,
                  h.eta_before, h.eta_after, h.created_at,
                  u.email AS changed_by_email, up.full_name AS changed_by_name
           FROM order_status_history h
           LEFT JOIN users u ON u.id = h.changed_by_user_id
           LEFT JOIN user_profiles up ON up.user_id = h.changed_by_user_id
           WHERE h.restaurant_id = $1 AND h.order_id = $2
           ORDER BY h.created_at ASC`,
          [ctx.restaurantId, orderId]
        ),
      ]);

      return {
        order: orderRows[0],
        items: itemsRes.rows,
        payment: paymentRes.rows[0] ?? null,
        cashVerification: cashRes.rows[0] ?? null,
        history: historyRes.rows,
      };
    });

    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: orderId } = await context.params;
    const body = PatchOrderSchema.parse(await req.json());

    const requiredPerm =
      body.action === 'set_priority'
        ? 'orders.priority'
        : body.action === 'ack_ping'
          ? 'orders.ping_ack'
          : body.action === 'set_payment_status'
            ? 'payments.cash_verify'
            : body.nextStatus === 'cancelled' || body.nextStatus === 'rejected'
              ? 'orders.cancel'
              : 'orders.status';

    const ctx = await requireTenantAuth([requiredPerm]);

    if (body.action === 'set_payment_status') {
      if (!body.paymentStatus) {
        throw new DomainError('paymentStatus (paid or pending) is required', 400, 'MISSING_PAYMENT_STATUS');
      }
      if (
        body.paymentStatus === 'pending' &&
        ctx.roleCode !== 'owner' &&
        ctx.roleCode !== 'manager' &&
        !ctx.permissions.has('payments.refund_approve')
      ) {
        throw new DomainError(
          'Only restaurant owners or managers can mark an order as unpaid.',
          403,
          'FORBIDDEN'
        );
      }
      const payResult = await setOrderPaymentStatusByAdmin({
        restaurantId: ctx.restaurantId,
        orderId,
        actorUserId: ctx.userId,
        actorRole: ctx.roleCode,
        targetPaymentStatus: body.paymentStatus,
        reason: body.reason,
      });
      return NextResponse.json(payResult);
    }

    const result = await withTenantContext(ctx.restaurantId, async (db) => {
      if (body.action === 'approve_to_kds') {
        const canApprove =
          ctx.roleCode === 'owner' ||
          ctx.roleCode === 'manager' ||
          ctx.permissions.has('payments.cash_verify') ||
          ctx.permissions.has('kds.operate');
        if (!canApprove) {
          throw new DomainError(
            'Only managers, owners, or authorized staff can approve orders to KDS.',
            403,
            'FORBIDDEN'
          );
        }

        const { rows } = await db.query<{
          id: string;
          token_number: string;
          status: string;
          payment_method: string;
          payment_status: string;
        }>(
          `SELECT id, token_number, status, payment_method, payment_status
           FROM orders WHERE restaurant_id = $1 AND id = $2 FOR UPDATE`,
          [ctx.restaurantId, orderId]
        );
        if (rows.length === 0) {
          throw new DomainError('Order not found', 404, 'ORDER_NOT_FOUND');
        }
        const ord = rows[0];

        if (['accepted', 'preparing', 'delayed', 'ready', 'collected', 'completed'].includes(ord.status)) {
          return {
            ok: true,
            alreadyApproved: true,
            orderId: ord.id,
            status: ord.status,
            paymentMethod: ord.payment_method,
            paymentStatus: ord.payment_status,
          };
        }

        if (!['submitted', 'awaiting_verification'].includes(ord.status)) {
          throw new DomainError(
            `Cannot approve order from status ${ord.status} to KDS`,
            409,
            'INVALID_STATE_TRANSITION'
          );
        }

        const nextStatus = body.startPreparing ? 'preparing' : 'accepted';
        const moved = await transitionOrderStatus(db, {
          restaurantId: ctx.restaurantId,
          orderId,
          nextStatus,
          actorUserId: ctx.userId,
          actorRole: ctx.roleCode,
          reason: body.reason || 'Approved and dispatched to KDS',
        });

        await writeAuditLog(db, {
          restaurantId: ctx.restaurantId,
          actorUserId: ctx.userId,
          actorRole: ctx.roleCode,
          action: 'order.approved_to_kds',
          entityType: 'order',
          entityId: orderId,
          reason: body.reason || 'Approved and dispatched to KDS',
          beforeData: { status: ord.status, paymentMethod: ord.payment_method, paymentStatus: ord.payment_status },
          afterData: { status: nextStatus, paymentMethod: ord.payment_method, paymentStatus: ord.payment_status },
        });

        return {
          ok: true,
          alreadyApproved: false,
          orderId: moved.orderId,
          previousStatus: moved.previousStatus,
          newStatus: moved.newStatus,
          paymentMethod: ord.payment_method,
          paymentStatus: ord.payment_status,
        };
      }

      if (body.action === 'transition') {
        if (!body.nextStatus) throw new DomainError('nextStatus required', 400, 'MISSING_STATUS');
        return transitionOrderStatus(db, {
          restaurantId: ctx.restaurantId,
          orderId,
          nextStatus: body.nextStatus,
          actorUserId: ctx.userId,
          actorRole: ctx.roleCode,
          reason: body.reason,
          cancellationSource: 'staff',
          etaMinutesAdjustment: body.etaMinutes,
        });
      }

      if (body.action === 'adjust_eta') {
        if (!body.etaMinutes) throw new DomainError('etaMinutes required', 400, 'MISSING_ETA');
        const { rows: [ord] } = await db.query<{
          token_number: string;
          estimated_ready_at: string | null;
          customer_user_id: string | null;
          guest_session_id: string | null;
        }>(
          `SELECT token_number, estimated_ready_at, customer_user_id, guest_session_id FROM orders
           WHERE restaurant_id = $1 AND id = $2 FOR UPDATE`,
          [ctx.restaurantId, orderId]
        );
        if (!ord) throw new DomainError('Order not found', 404, 'ORDER_NOT_FOUND');

        const newEta = new Date(Date.now() + body.etaMinutes * 60 * 1000);
        await db.query(
          `UPDATE orders SET estimated_prep_minutes = $1, estimated_ready_at = $2, updated_at = NOW()
           WHERE restaurant_id = $3 AND id = $4`,
          [body.etaMinutes, newEta, ctx.restaurantId, orderId]
        );
        await db.query(
          `INSERT INTO order_status_history (restaurant_id, order_id, previous_status, new_status, changed_by_user_id, changed_by_role, reason, eta_before, eta_after)
           VALUES ($1, $2, 'eta_update', 'eta_update', $3, $4, $5, $6, $7)`,
          [ctx.restaurantId, orderId, ctx.userId, ctx.roleCode, body.reason || 'Kitchen ETA updated', ord.estimated_ready_at, newEta]
        );
        await db.query(
          `INSERT INTO notifications (restaurant_id, user_id, guest_session_id, order_id, channel, event_type, title, body)
           VALUES ($1, $2, $3, $4, 'in_app', 'OrderEtaUpdated', $5, $6)`,
          [
            ctx.restaurantId,
            ord.customer_user_id,
            ord.guest_session_id,
            orderId,
            `Order #${ord.token_number} ETA Updated`,
            `Updated estimated ready time: ~${body.etaMinutes} minutes.`,
          ]
        );

        realtimeBus.publish({
          eventId: crypto.randomUUID(),
          restaurantId: ctx.restaurantId,
          type: 'OrderEtaUpdated',
          orderId,
          version: 1,
          timestamp: new Date().toISOString(),
          data: { tokenNumber: ord.token_number, estimatedReadyAt: newEta.toISOString(), etaMinutes: body.etaMinutes },
        });
        return { ok: true, estimatedReadyAt: newEta.toISOString() };
      }

      if (body.action === 'set_priority') {
        const prio = body.priority ?? 1;
        await db.query(
          `UPDATE orders SET priority = $1, updated_at = NOW() WHERE restaurant_id = $2 AND id = $3`,
          [prio, ctx.restaurantId, orderId]
        );
        await writeAuditLog(db, {
          restaurantId: ctx.restaurantId,
          actorUserId: ctx.userId,
          actorRole: ctx.roleCode,
          action: 'order.priority_changed',
          entityType: 'order',
          entityId: orderId,
          reason: body.reason || 'Manual priority override',
          afterData: { priority: prio },
        });
        return { ok: true, priority: prio };
      }

      if (body.action === 'ack_ping') {
        await db.query(
          `UPDATE order_pings SET status = 'acknowledged', acknowledged_by = $1, acknowledged_at = NOW()
           WHERE restaurant_id = $2 AND order_id = $3 AND status = 'active'`,
          [ctx.userId, ctx.restaurantId, orderId]
        );
        realtimeBus.publish({
          eventId: crypto.randomUUID(),
          restaurantId: ctx.restaurantId,
          type: 'OrderPingAcknowledged',
          orderId,
          version: 1,
          timestamp: new Date().toISOString(),
          data: { orderId },
        });
        return { ok: true };
      }

      return { ok: true };
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
