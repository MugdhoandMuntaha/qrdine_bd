import { describe, it, expect, beforeAll } from 'vitest';
import crypto from 'crypto';
import { ensureBootstrapped, rawQuery, withTenantContext } from '@/lib/db';
import { placeOrderInTenant, transitionOrderStatus, ALLOWED_ORDER_TRANSITIONS } from '@/lib/orders/engine';
import { verifyCashPaymentByStaff, setOrderPaymentStatusByAdmin } from '@/lib/payments/adapter';

describe('Manager/Admin order approval and unpaid cash KDS dispatch', () => {
  let restaurantId = '';
  let menuItemId = '';
  let managerUserId = '';
  let originalCashAutoAccept = false;
  let originalManualApproval = false;

  beforeAll(async () => {
    await ensureBootstrapped();
    const { rows: [rest] } = await rawQuery<{
      id: string;
      manual_approval_mode: boolean;
    }>(`SELECT id, manual_approval_mode FROM restaurants WHERE slug = 'demo-bistro' LIMIT 1`);
    restaurantId = rest.id;
    originalManualApproval = rest.manual_approval_mode;

    await withTenantContext(restaurantId, async (db) => {
      const { rows: [st] } = await db.query<{ cash_auto_accept: boolean }>(
        `SELECT cash_auto_accept FROM restaurant_settings WHERE restaurant_id = $1`,
        [restaurantId]
      );
      originalCashAutoAccept = st.cash_auto_accept;

      const { rows: [mi] } = await db.query<{ id: string }>(
        `SELECT id FROM menu_items
         WHERE restaurant_id = $1 AND is_published = TRUE AND deleted_at IS NULL AND availability_status = 'in_stock'
         LIMIT 1`,
        [restaurantId]
      );
      menuItemId = mi.id;

      const { rows: [mgr] } = await db.query<{ user_id: string }>(
        `SELECT user_id FROM restaurant_memberships
         WHERE restaurant_id = $1 AND role_code IN ('manager', 'owner') AND status = 'active'
         LIMIT 1`,
        [restaurantId]
      );
      managerUserId = mgr.user_id;
    });
  });

  it('allows submitted and awaiting_verification transitions directly to accepted and preparing', () => {
    expect(ALLOWED_ORDER_TRANSITIONS.submitted).toContain('accepted');
    expect(ALLOWED_ORDER_TRANSITIONS.submitted).toContain('preparing');
    expect(ALLOWED_ORDER_TRANSITIONS.awaiting_verification).toContain('accepted');
    expect(ALLOWED_ORDER_TRANSITIONS.awaiting_verification).toContain('preparing');
  });

  it('dispatches an unpaid cash order to KDS keeping payment pending, then allows cash verification later', async () => {
    let createdOrderId = '';
    try {
      await withTenantContext(restaurantId, async (db) => {
        await db.query(
          `UPDATE restaurant_settings SET cash_auto_accept = FALSE, allow_cash_payment = TRUE WHERE restaurant_id = $1`,
          [restaurantId]
        );
        await db.query(
          `UPDATE restaurants SET operational_status = 'open', manual_approval_mode = TRUE WHERE id = $1`,
          [restaurantId]
        );
      });

      const placed = await placeOrderInTenant(
        {
          restaurantId,
          orderSource: 'table_qr',
          paymentMethod: 'cash',
          customerName: 'KDS Approval Test Guest',
          idempotencyKey: `kds-approve-${crypto.randomUUID()}`,
          items: [{ menuItemId, quantity: 1 }],
        },
        { actorRole: 'customer' }
      );
      createdOrderId = placed.orderId;
      expect(placed.status).toBe('awaiting_verification');
      expect(placed.paymentStatus).toBe('pending');

      // Manager approves and passes unpaid cash order straight to KDS
      await withTenantContext(restaurantId, async (db) => {
        const moved = await transitionOrderStatus(db, {
          restaurantId,
          orderId: createdOrderId,
          nextStatus: 'accepted',
          actorUserId: managerUserId,
          actorRole: 'manager',
          reason: 'Manager passed unpaid cash order to KDS',
        });
        expect(moved.previousStatus).toBe('awaiting_verification');
        expect(moved.newStatus).toBe('accepted');

        const { rows: [ordAfterApprove] } = await db.query<{ status: string; payment_status: string }>(
          `SELECT status, payment_status FROM orders WHERE restaurant_id = $1 AND id = $2`,
          [restaurantId, createdOrderId]
        );
        expect(ordAfterApprove.status).toBe('accepted');
        expect(ordAfterApprove.payment_status).toBe('pending');
      });

      // Later, staff/manager verifies cash without reverting kitchen status
      const paidRes = await verifyCashPaymentByStaff({
        restaurantId,
        orderId: createdOrderId,
        staffUserId: managerUserId,
        staffRole: 'manager',
        receivedAmountPoisha: placed.totalPoisha,
        notes: 'Collected cash after sending to KDS',
      });
      expect(paidRes.orderStatus).toBe('accepted');

      await withTenantContext(restaurantId, async (db) => {
        const { rows: [ordAfterPay] } = await db.query<{ status: string; payment_status: string }>(
          `SELECT status, payment_status FROM orders WHERE restaurant_id = $1 AND id = $2`,
          [restaurantId, createdOrderId]
        );
        expect(ordAfterPay.status).toBe('accepted');
        expect(ordAfterPay.payment_status).toBe('paid');
      });
    } finally {
      await withTenantContext(restaurantId, async (db) => {
        await db.query(
          `UPDATE restaurant_settings SET cash_auto_accept = $1 WHERE restaurant_id = $2`,
          [originalCashAutoAccept, restaurantId]
        );
        await db.query(
          `UPDATE restaurants SET manual_approval_mode = $1 WHERE id = $2`,
          [originalManualApproval, restaurantId]
        );
        if (createdOrderId) {
          await db.query(`DELETE FROM orders WHERE restaurant_id = $1 AND id = $2`, [restaurantId, createdOrderId]);
        }
      });
    }
  });

  it('lets Admin/Manager toggle after-meal order Paid <-> Unpaid with balanced ledger entries', async () => {
    let createdOrderId = '';
    try {
      await withTenantContext(restaurantId, async (db) => {
        await db.query(
          `UPDATE restaurant_settings SET allow_pay_after_meal = TRUE WHERE restaurant_id = $1`,
          [restaurantId]
        );
        await db.query(
          `UPDATE restaurants SET operational_status = 'open', manual_approval_mode = FALSE WHERE id = $1`,
          [restaurantId]
        );
      });

      const placed = await placeOrderInTenant(
        {
          restaurantId,
          orderSource: 'table_qr',
          paymentMethod: 'pay_after_meal',
          customerName: 'After Meal Toggle Guest',
          idempotencyKey: `after-meal-${crypto.randomUUID()}`,
          items: [{ menuItemId, quantity: 1 }],
        },
        { actorRole: 'customer' }
      );
      createdOrderId = placed.orderId;

      // Advance order to after-meal 'collected' state while still pending payment
      await withTenantContext(restaurantId, async (db) => {
        await transitionOrderStatus(db, {
          restaurantId,
          orderId: createdOrderId,
          nextStatus: 'ready',
          actorUserId: managerUserId,
          actorRole: 'manager',
        });
        await transitionOrderStatus(db, {
          restaurantId,
          orderId: createdOrderId,
          nextStatus: 'collected',
          actorUserId: managerUserId,
          actorRole: 'manager',
        });
      });

      // 1. Mark Paid after meal
      const r1 = await setOrderPaymentStatusByAdmin({
        restaurantId,
        orderId: createdOrderId,
        actorUserId: managerUserId,
        actorRole: 'owner',
        targetPaymentStatus: 'paid',
        reason: 'Paid after meal',
      });
      expect(r1.paymentStatus).toBe('paid');
      expect(r1.orderStatus).toBe('collected');

      await withTenantContext(restaurantId, async (db) => {
        const { rows: [sum1] } = await db.query<{ net: string }>(
          `SELECT COALESCE(SUM(amount_poisha), 0)::text AS net FROM payment_ledger_entries WHERE restaurant_id = $1 AND order_id = $2`,
          [restaurantId, createdOrderId]
        );
        expect(Number(sum1.net)).toBe(placed.totalPoisha);
      });

      // 2. Revert to Not Paid (Pending) — adds negative balancing entry
      const r2 = await setOrderPaymentStatusByAdmin({
        restaurantId,
        orderId: createdOrderId,
        actorUserId: managerUserId,
        actorRole: 'owner',
        targetPaymentStatus: 'pending',
        reason: 'Guest did not finish payment',
      });
      expect(r2.paymentStatus).toBe('pending');
      expect(r2.orderStatus).toBe('collected');

      await withTenantContext(restaurantId, async (db) => {
        const { rows: [sum2] } = await db.query<{ net: string }>(
          `SELECT COALESCE(SUM(amount_poisha), 0)::text AS net FROM payment_ledger_entries WHERE restaurant_id = $1 AND order_id = $2`,
          [restaurantId, createdOrderId]
        );
        expect(Number(sum2.net)).toBe(0);
      });

      // 3. Mark Paid again
      const r3 = await setOrderPaymentStatusByAdmin({
        restaurantId,
        orderId: createdOrderId,
        actorUserId: managerUserId,
        actorRole: 'owner',
        targetPaymentStatus: 'paid',
        reason: 'Settled in full',
      });
      expect(r3.paymentStatus).toBe('paid');

      await withTenantContext(restaurantId, async (db) => {
        const { rows: [sum3] } = await db.query<{ net: string }>(
          `SELECT COALESCE(SUM(amount_poisha), 0)::text AS net FROM payment_ledger_entries WHERE restaurant_id = $1 AND order_id = $2`,
          [restaurantId, createdOrderId]
        );
        expect(Number(sum3.net)).toBe(placed.totalPoisha);
      });
    } finally {
      await withTenantContext(restaurantId, async (db) => {
        await db.query(
          `UPDATE restaurant_settings SET cash_auto_accept = $1 WHERE restaurant_id = $2`,
          [originalCashAutoAccept, restaurantId]
        );
        await db.query(
          `UPDATE restaurants SET manual_approval_mode = $1 WHERE id = $2`,
          [originalManualApproval, restaurantId]
        );
        if (createdOrderId) {
          await db.query(`DELETE FROM payment_ledger_entries WHERE restaurant_id = $1 AND order_id = $2`, [restaurantId, createdOrderId]);
          await db.query(`DELETE FROM orders WHERE restaurant_id = $1 AND id = $2`, [restaurantId, createdOrderId]);
        }
      });
    }
  });

  it('loads full order detail joins (items, modifiers, payment, cash verification, status history)', async () => {
    let createdOrderId = '';
    try {
      const placed = await placeOrderInTenant(
        {
          restaurantId,
          orderSource: 'table_qr',
          paymentMethod: 'cash',
          customerName: 'Order Detail Test Guest',
          notes: 'Extra spicy',
          idempotencyKey: `detail-test-${crypto.randomUUID()}`,
          items: [{ menuItemId, quantity: 2, specialInstructions: 'No onions' }],
        },
        { actorRole: 'customer' }
      );
      createdOrderId = placed.orderId;

      await withTenantContext(restaurantId, async (db) => {
        const { rows: orderRows } = await db.query(
          `SELECT o.*, t.table_number, t.display_name AS table_name
           FROM orders o
           LEFT JOIN restaurant_tables t ON t.id = o.table_id
           WHERE o.restaurant_id = $1 AND o.id = $2
           LIMIT 1`,
          [restaurantId, createdOrderId]
        );
        expect(orderRows.length).toBe(1);
        expect(orderRows[0].notes).toBe('Extra spicy');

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
            [restaurantId, createdOrderId]
          ),
          db.query(
            `SELECT id, amount_poisha, currency, method, provider, status, refunded_amount_poisha, paid_at, created_at
             FROM payments
             WHERE restaurant_id = $1 AND order_id = $2
             ORDER BY created_at DESC
             LIMIT 1`,
            [restaurantId, createdOrderId]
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
            [restaurantId, createdOrderId]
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
            [restaurantId, createdOrderId]
          ),
        ]);

        expect(itemsRes.rows.length).toBe(1);
        expect(itemsRes.rows[0].quantity).toBe(2);
        expect(itemsRes.rows[0].special_instructions).toBe('No onions');
        expect(paymentRes.rows.length).toBe(1);
        expect(cashRes.rows.length).toBe(0);
        expect(historyRes.rows.length).toBeGreaterThanOrEqual(1);
      });
    } finally {
      if (createdOrderId) {
        await withTenantContext(restaurantId, async (db) => {
          await db.query(`DELETE FROM payment_ledger_entries WHERE restaurant_id = $1 AND order_id = $2`, [restaurantId, createdOrderId]);
          await db.query(`DELETE FROM orders WHERE restaurant_id = $1 AND id = $2`, [restaurantId, createdOrderId]);
        });
      }
    }
  });
});
