import { z } from 'zod';
import { DbExecutor, withTenantContext } from '@/lib/db';
import { DomainError } from '@/lib/api-helpers';
import { generateOpaqueToken, getBusinessDate, hmacSha256 } from '@/lib/utils';
import { env } from '@/lib/env';
import { writeAuditLog } from '@/lib/audit';
import { realtimeBus } from '@/lib/realtime/bus';
import { assertPlanActive, assertMonthlyOrderLimit } from '@/lib/entitlements';
import { sendOrderStatusEmail } from '@/lib/email/mailer';
import { ensureTenantCustomerProfile } from '@/lib/customers/identity';
import crypto from 'crypto';

export const PlaceOrderSchema = z.object({
  restaurantId: z.string().uuid(),
  tableId: z.string().uuid().nullable().optional(),
  guestSessionId: z.string().uuid().nullable().optional(),
  customerUserId: z.string().uuid().nullable().optional(),
  createdByUserId: z.string().uuid().nullable().optional(),
  orderSource: z.enum(['table_qr', 'counter_qr', 'staff_pos', 'takeaway']),
  paymentMethod: z.enum(['cash', 'online', 'pay_after_meal']),
  customerName: z.string().max(120).optional(),
  customerPhone: z.string().max(30).optional(),
  notes: z.string().max(500).optional(),
  couponCode: z.string().max(40).optional(),
  manualDiscountPoisha: z.number().int().min(0).optional(),
  idempotencyKey: z.string().min(8).max(128),
  items: z
    .array(
      z.object({
        menuItemId: z.string().uuid(),
        variantId: z.string().uuid().nullable().optional(),
        addonIds: z.array(z.string().uuid()).optional().default([]),
        quantity: z.number().int().min(1).max(50),
        specialInstructions: z.string().max(240).optional(),
      })
    )
    .min(1, 'Cart cannot be empty'),
});

export type PlaceOrderInput = z.input<typeof PlaceOrderSchema>;

export const ALLOWED_ORDER_TRANSITIONS: Record<string, string[]> = {
  submitted: ['awaiting_verification', 'accepted', 'preparing', 'rejected', 'cancelled'],
  awaiting_verification: ['accepted', 'preparing', 'rejected', 'cancelled'],
  accepted: ['preparing', 'delayed', 'ready', 'cancelled'],
  preparing: ['delayed', 'ready', 'cancelled'],
  delayed: ['preparing', 'ready', 'cancelled'],
  ready: ['collected', 'completed', 'cancelled'],
  collected: ['completed'],
  completed: [],
  rejected: [],
  cancelled: [],
};

export interface PlacedOrderResult {
  orderId: string;
  tokenNumber: string;
  orderAccessToken: string;
  status: string;
  paymentStatus: string;
  subtotalPoisha: number;
  discountPoisha: number;
  taxPoisha: number;
  serviceChargePoisha: number;
  totalPoisha: number;
  estimatedPrepMinutes: number;
  estimatedReadyAt: string;
  deduplicated: boolean;
}

export async function placeOrderInTenant(
  input: PlaceOrderInput,
  options: { allowManualDiscount?: boolean; actorRole?: string } = {}
): Promise<PlacedOrderResult> {
  return withTenantContext(input.restaurantId, async (db) => {
    // 1. Idempotency check
    const { rows: existingOrder } = await db.query<{
      id: string;
      token_number: string;
      status: string;
      payment_status: string;
      subtotal_poisha: string;
      discount_poisha: string;
      tax_poisha: string;
      service_charge_poisha: string;
      total_poisha: string;
      estimated_prep_minutes: number;
      estimated_ready_at: string;
    }>(
      `SELECT id, token_number, status, payment_status, subtotal_poisha, discount_poisha,
              tax_poisha, service_charge_poisha, total_poisha, estimated_prep_minutes, estimated_ready_at
       FROM orders
       WHERE restaurant_id = $1 AND idempotency_key = $2
       LIMIT 1`,
      [input.restaurantId, input.idempotencyKey]
    );

    if (existingOrder.length > 0) {
      const eo = existingOrder[0];
      const rawToken = generateOpaqueToken(24);
      const tokenHash = hmacSha256(env.orderTokenSecret, rawToken);
      await db.query(
        `INSERT INTO order_access_tokens (restaurant_id, order_id, token_hash) VALUES ($1, $2, $3)`,
        [input.restaurantId, eo.id, tokenHash]
      );
      return {
        orderId: eo.id,
        tokenNumber: eo.token_number,
        orderAccessToken: rawToken,
        status: eo.status,
        paymentStatus: eo.payment_status,
        subtotalPoisha: Number(eo.subtotal_poisha),
        discountPoisha: Number(eo.discount_poisha),
        taxPoisha: Number(eo.tax_poisha),
        serviceChargePoisha: Number(eo.service_charge_poisha),
        totalPoisha: Number(eo.total_poisha),
        estimatedPrepMinutes: eo.estimated_prep_minutes,
        estimatedReadyAt: eo.estimated_ready_at,
        deduplicated: true,
      };
    }

    // 2. Validate restaurant status & settings
    const { rows: restRows } = await db.query<{
      id: string;
      onboarding_status: string;
      operational_status: string;
      pause_reason: string | null;
      pause_resume_at: string | null;
      busy_extra_prep_minutes: number;
      busy_max_active_orders: number | null;
      manual_approval_mode: boolean;
      timezone: string;
    }>(
      `SELECT id, onboarding_status, operational_status, pause_reason, pause_resume_at,
              busy_extra_prep_minutes, busy_max_active_orders, manual_approval_mode, timezone
       FROM restaurants WHERE id = $1 LIMIT 1`,
      [input.restaurantId]
    );
    if (restRows.length === 0) throw new DomainError('Restaurant not found', 404, 'NOT_FOUND');
    const rest = restRows[0];

    if (rest.onboarding_status !== 'approved') {
      throw new DomainError('Restaurant is currently unavailable for ordering', 403, 'RESTAURANT_UNAVAILABLE');
    }

    await assertPlanActive(db, input.restaurantId);
    await assertMonthlyOrderLimit(db, input.restaurantId);

    if (rest.operational_status === 'paused' || rest.operational_status === 'closed') {
      throw new DomainError(
        rest.pause_reason || `Ordering is currently ${rest.operational_status}.`,
        409,
        'ORDERING_PAUSED',
        { operationalStatus: rest.operational_status, resumeAt: rest.pause_resume_at }
      );
    }

    if (rest.operational_status === 'busy' && rest.busy_max_active_orders) {
      const { rows: activeCnt } = await db.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM orders
         WHERE restaurant_id = $1 AND status IN ('submitted', 'awaiting_verification', 'accepted', 'preparing', 'delayed')`,
        [input.restaurantId]
      );
      if (Number(activeCnt[0].cnt) >= rest.busy_max_active_orders) {
        throw new DomainError(
          'Kitchen is currently at peak capacity. Please try again in a few minutes.',
          429,
          'KITCHEN_QUEUE_FULL'
        );
      }
    }

    const { rows: settingsRows } = await db.query<{
      default_serving_mode: string;
      tax_rate_bps: number;
      tax_inclusive: boolean;
      service_charge_bps: number;
      allow_cash_payment: boolean;
      allow_online_payment: boolean;
      allow_pay_after_meal: boolean;
      cash_auto_accept: boolean;
      default_prep_minutes: number;
      batching_buffer_minutes: number;
      business_day_cutoff_hour: number;
      token_prefix: string;
    }>(`SELECT * FROM restaurant_settings WHERE restaurant_id = $1`, [input.restaurantId]);

    const settings = settingsRows[0];
    if (input.paymentMethod === 'cash' && !settings.allow_cash_payment && input.orderSource !== 'staff_pos') {
      throw new DomainError('Cash payment is not enabled for QR orders', 400, 'PAYMENT_METHOD_DISABLED');
    }
    if (input.paymentMethod === 'online' && !settings.allow_online_payment) {
      throw new DomainError('Online payment is not enabled at this restaurant', 400, 'PAYMENT_METHOD_DISABLED');
    }
    if (input.paymentMethod === 'pay_after_meal' && !settings.allow_pay_after_meal && input.orderSource !== 'staff_pos') {
      throw new DomainError('Pay-after-meal is not enabled', 400, 'PAYMENT_METHOD_DISABLED');
    }

    // 3. Validate Table & open/reuse Table Session if dine-in table
    let tableSessionId: string | null = null;
    if (input.tableId) {
      const { rows: tblRows } = await db.query<{ id: string; is_active: boolean; status: string }>(
        `SELECT id, is_active, status FROM restaurant_tables WHERE restaurant_id = $1 AND id = $2 LIMIT 1`,
        [input.restaurantId, input.tableId]
      );
      if (tblRows.length === 0 || !tblRows[0].is_active || tblRows[0].status === 'closed') {
        throw new DomainError('Table is inactive or closed', 400, 'INVALID_TABLE');
      }
      const { rows: openSess } = await db.query<{ id: string }>(
        `SELECT id FROM table_sessions WHERE restaurant_id = $1 AND table_id = $2 AND status = 'open' ORDER BY opened_at DESC LIMIT 1`,
        [input.restaurantId, input.tableId]
      );
      if (openSess.length > 0) {
        tableSessionId = openSess[0].id;
      } else {
        const { rows: [newSess] } = await db.query<{ id: string }>(
          `INSERT INTO table_sessions (restaurant_id, table_id, opened_by_user_id) VALUES ($1, $2, $3) RETURNING id`,
          [input.restaurantId, input.tableId, input.createdByUserId ?? input.customerUserId ?? null]
        );
        tableSessionId = newSess.id;
      }
      await db.query(
        `UPDATE restaurant_tables SET status = 'ordering', updated_at = NOW() WHERE restaurant_id = $1 AND id = $2`,
        [input.restaurantId, input.tableId]
      );
    }

    // 4. Revalidate menu items, prices, availability & stock server-side (batched to eliminate N+1)
    let subtotalPoisha = 0;
    let maxItemPrep = settings.default_prep_minutes;
    const preparedLines: Array<{
      menuItemId: string;
      itemName: string;
      variantName: string | null;
      unitPrice: number;
      unitCost: number | null;
      quantity: number;
      modifiersTotal: number;
      lineTotal: number;
      stationCode: string;
      specialInstructions: string | null;
      addons: Array<{ id: string; name: string; price: number }>;
    }> = [];

    const unavailableItems: string[] = [];

    const uniqueMenuItemIds = Array.from(new Set(input.items.map((l) => l.menuItemId)));
    const uniqueVariantIds = Array.from(
      new Set(input.items.map((l) => l.variantId).filter((v): v is string => Boolean(v)))
    );
    const uniqueAddonIds = Array.from(
      new Set(input.items.flatMap((l) => l.addonIds ?? []))
    );

    const [
      { rows: allMenuItems },
      { rows: allInventoryRows },
      { rows: allVariantRows },
      { rows: allAddonRows },
    ] = await Promise.all([
      db.query<{
        id: string;
        name: string;
        price_poisha: string;
        cost_poisha: string | null;
        availability_status: string;
        preparation_minutes: number;
        station_code: string;
        is_published: boolean;
        deleted_at: string | null;
      }>(
        `SELECT id, name, price_poisha, cost_poisha, availability_status, preparation_minutes, station_code, is_published, deleted_at
         FROM menu_items WHERE restaurant_id = $1 AND id = ANY($2::uuid[])`,
        [input.restaurantId, uniqueMenuItemIds]
      ),
      db.query<{
        id: string;
        linked_menu_item_id: string;
        current_stock: string;
        min_threshold: string;
        oversell_policy: string;
      }>(
        `SELECT id, linked_menu_item_id, current_stock, min_threshold, oversell_policy
         FROM inventory_items
         WHERE restaurant_id = $1 AND linked_menu_item_id = ANY($2::uuid[])
         FOR UPDATE`,
        [input.restaurantId, uniqueMenuItemIds]
      ),
      uniqueVariantIds.length > 0
        ? db.query<{
            id: string;
            menu_item_id: string;
            name: string;
            price_delta_poisha: string;
            is_available: boolean;
          }>(
            `SELECT id, menu_item_id, name, price_delta_poisha, is_available
             FROM item_variants
             WHERE restaurant_id = $1 AND id = ANY($2::uuid[])`,
            [input.restaurantId, uniqueVariantIds]
          )
        : Promise.resolve({ rows: [] }),
      uniqueAddonIds.length > 0
        ? db.query<{
            id: string;
            menu_item_id: string;
            name: string;
            price_poisha: string;
            is_available: boolean;
          }>(
            `SELECT id, menu_item_id, name, price_poisha, is_available
             FROM item_addons
             WHERE restaurant_id = $1 AND id = ANY($2::uuid[])`,
            [input.restaurantId, uniqueAddonIds]
          )
        : Promise.resolve({ rows: [] }),
    ]);

    const menuItemMap = new Map(allMenuItems.map((m) => [m.id, m]));
    const inventoryMap = new Map(allInventoryRows.map((i) => [i.linked_menu_item_id, i]));
    const variantMap = new Map(allVariantRows.map((v) => [`${v.menu_item_id}:${v.id}`, v]));
    const addonMap = new Map(allAddonRows.map((a) => [`${a.menu_item_id}:${a.id}`, a]));

    const inventoryUpdates: Array<{ id: string; nextStock: number }> = [];
    const soldOutItemIds: string[] = [];
    const lowStockItemIds: string[] = [];

    for (const line of input.items) {
      const mi = menuItemMap.get(line.menuItemId);
      if (!mi || mi.deleted_at || !mi.is_published) {
        throw new DomainError('One or more selected menu items are no longer available', 409, 'ITEM_UNAVAILABLE');
      }

      if (mi.availability_status === 'sold_out' || mi.availability_status === 'temporarily_unavailable') {
        unavailableItems.push(mi.name);
        continue;
      }

      const inv = inventoryMap.get(mi.id);
      if (inv) {
        const currentStock = Number(inv.current_stock);
        if (inv.oversell_policy === 'block' && currentStock < line.quantity) {
          unavailableItems.push(`${mi.name} (only ${Math.max(0, Math.floor(currentStock))} left)`);
          continue;
        }
        const nextStock = currentStock - line.quantity;
        inv.current_stock = String(nextStock);
        inventoryUpdates.push({ id: inv.id, nextStock });
        if (nextStock <= 0 && inv.oversell_policy === 'block') {
          soldOutItemIds.push(mi.id);
        } else if (nextStock <= Number(inv.min_threshold)) {
          lowStockItemIds.push(mi.id);
        }
      }

      let unitPrice = Number(mi.price_poisha);
      let variantName: string | null = null;

      if (line.variantId) {
        const variant = variantMap.get(`${mi.id}:${line.variantId}`);
        if (!variant || !variant.is_available) {
          throw new DomainError(`Selected option for ${mi.name} is unavailable`, 409, 'VARIANT_UNAVAILABLE');
        }
        variantName = variant.name;
        unitPrice += Number(variant.price_delta_poisha);
      }

      let addonsPerUnit = 0;
      const resolvedAddons: Array<{ id: string; name: string; price: number }> = [];
      for (const addonId of line.addonIds ?? []) {
        const ad = addonMap.get(`${mi.id}:${addonId}`);
        if (ad && ad.is_available) {
          const ap = Number(ad.price_poisha);
          addonsPerUnit += ap;
          resolvedAddons.push({ id: ad.id, name: ad.name, price: ap });
        }
      }

      const lineTotal = (unitPrice + addonsPerUnit) * line.quantity;
      subtotalPoisha += lineTotal;
      if (mi.preparation_minutes > maxItemPrep) maxItemPrep = mi.preparation_minutes;

      preparedLines.push({
        menuItemId: mi.id,
        itemName: mi.name,
        variantName,
        unitPrice,
        unitCost: mi.cost_poisha !== null ? Number(mi.cost_poisha) : null,
        quantity: line.quantity,
        modifiersTotal: addonsPerUnit * line.quantity,
        lineTotal,
        stationCode: mi.station_code,
        specialInstructions: line.specialInstructions ?? null,
        addons: resolvedAddons,
      });
    }

    if (unavailableItems.length === 0) {
      if (inventoryUpdates.length > 0) {
        await db.query(
          `UPDATE inventory_items AS inv
           SET current_stock = u.next_stock, updated_at = NOW()
           FROM UNNEST($2::uuid[], $3::numeric[]) AS u(id, next_stock)
           WHERE inv.restaurant_id = $1 AND inv.id = u.id`,
          [
            input.restaurantId,
            inventoryUpdates.map((u) => u.id),
            inventoryUpdates.map((u) => u.nextStock),
          ]
        );
      }
      if (soldOutItemIds.length > 0) {
        await db.query(
          `UPDATE menu_items SET availability_status = 'sold_out', updated_at = NOW()
           WHERE restaurant_id = $1 AND id = ANY($2::uuid[])`,
          [input.restaurantId, Array.from(new Set(soldOutItemIds))]
        );
      }
      if (lowStockItemIds.length > 0) {
        await db.query(
          `UPDATE menu_items SET availability_status = 'low_stock', updated_at = NOW()
           WHERE restaurant_id = $1 AND id = ANY($2::uuid[]) AND availability_status = 'in_stock'`,
          [input.restaurantId, Array.from(new Set(lowStockItemIds))]
        );
      }
    }

    if (unavailableItems.length > 0) {
      throw new DomainError(
        `Unavailable items in cart: ${unavailableItems.join(', ')}`,
        409,
        'ITEMS_SOLD_OUT',
        { unavailableItems }
      );
    }

    // 5. Coupon & discount validation
    let discountPoisha = 0;
    let appliedCouponId: string | null = null;
    if (input.couponCode && input.couponCode.trim()) {
      const code = input.couponCode.trim().toUpperCase();
      const { rows: cRows } = await db.query<{
        id: string;
        discount_type: 'percentage' | 'fixed_poisha';
        discount_value: number;
        max_discount_poisha: string | null;
        min_order_poisha: string;
        usage_limit: number | null;
        redemption_count: number;
        valid_from: string;
        valid_until: string | null;
        is_active: boolean;
      }>(
        `SELECT * FROM restaurant_coupons WHERE restaurant_id = $1 AND UPPER(code) = $2 FOR UPDATE`,
        [input.restaurantId, code]
      );
      if (cRows.length === 0 || !cRows[0].is_active) {
        throw new DomainError(`Invalid or inactive coupon code: ${code}`, 400, 'INVALID_COUPON');
      }
      const c = cRows[0];
      const now = new Date();
      if (new Date(c.valid_from) > now || (c.valid_until && new Date(c.valid_until) < now)) {
        throw new DomainError(`Coupon ${code} has expired`, 400, 'COUPON_EXPIRED');
      }
      if (c.usage_limit !== null && c.redemption_count >= c.usage_limit) {
        throw new DomainError(`Coupon ${code} usage limit reached`, 400, 'COUPON_LIMIT_REACHED');
      }
      if (subtotalPoisha < Number(c.min_order_poisha)) {
        throw new DomainError(`Minimum order for ${code} is ৳${Number(c.min_order_poisha) / 100}`, 400, 'COUPON_MIN_ORDER');
      }
      if (c.discount_type === 'percentage') {
        discountPoisha = Math.round((subtotalPoisha * c.discount_value) / 100);
        if (c.max_discount_poisha !== null) {
          discountPoisha = Math.min(discountPoisha, Number(c.max_discount_poisha));
        }
      } else {
        discountPoisha = Math.min(subtotalPoisha, c.discount_value);
      }
      appliedCouponId = c.id;
    }

    if (options.allowManualDiscount && input.manualDiscountPoisha) {
      discountPoisha = Math.min(subtotalPoisha, discountPoisha + input.manualDiscountPoisha);
    }

    const discountedSubtotal = Math.max(0, subtotalPoisha - discountPoisha);
    const serviceChargePoisha = Math.round((discountedSubtotal * settings.service_charge_bps) / 10000);
    const taxBase = discountedSubtotal + serviceChargePoisha;
    const taxPoisha = settings.tax_inclusive
      ? 0
      : Math.round((taxBase * settings.tax_rate_bps) / 10000);
    const totalPoisha = Math.max(0, discountedSubtotal + serviceChargePoisha + taxPoisha);

    // 6. Queue load & ETA calculation
    const { rows: queueRows } = await db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM orders
       WHERE restaurant_id = $1 AND status IN ('accepted', 'preparing', 'delayed')`,
      [input.restaurantId]
    );
    const queueCount = Number(queueRows[0].cnt);
    const queueLoadExtra = Math.min(20, Math.floor(queueCount / 3) * 3);
    const busyExtra = rest.operational_status === 'busy' ? rest.busy_extra_prep_minutes : 0;
    const estimatedPrepMinutes = maxItemPrep + settings.batching_buffer_minutes + busyExtra + queueLoadExtra;
    const estimatedReadyAt = new Date(Date.now() + estimatedPrepMinutes * 60 * 1000);

    // 7. Sequential restaurant/day order token
    const businessDate = getBusinessDate(rest.timezone, settings.business_day_cutoff_hour);
    await db.query(
      `INSERT INTO order_sequences (restaurant_id, business_date, last_seq)
       VALUES ($1, $2, 100)
       ON CONFLICT (restaurant_id, business_date) DO NOTHING`,
      [input.restaurantId, businessDate]
    );
    const { rows: [seqRow] } = await db.query<{ last_seq: number }>(
      `UPDATE order_sequences SET last_seq = last_seq + 1
       WHERE restaurant_id = $1 AND business_date = $2
       RETURNING last_seq`,
      [input.restaurantId, businessDate]
    );
    const tokenNumber = `${settings.token_prefix}${seqRow.last_seq}`;

    // 8. Initial Order Status & Payment Status
    let initialStatus = 'submitted';
    if (input.orderSource === 'staff_pos') {
      initialStatus = 'accepted';
    } else if (input.paymentMethod === 'online') {
      initialStatus = 'awaiting_verification';
    } else if (input.paymentMethod === 'cash') {
      initialStatus = settings.cash_auto_accept && !rest.manual_approval_mode ? 'accepted' : 'awaiting_verification';
    } else if (rest.manual_approval_mode) {
      initialStatus = 'submitted';
    } else {
      initialStatus = 'accepted';
    }

    const initialPaymentStatus = input.paymentMethod === 'online' ? 'initiated' : 'pending';

    const { rows: [order] } = await db.query<{ id: string }>(
      `INSERT INTO orders (
         restaurant_id, table_id, table_session_id, guest_session_id, customer_user_id, created_by_user_id,
         order_source, token_number, business_date, status, payment_status, payment_method, serving_mode,
         customer_name, customer_phone, notes, coupon_code, subtotal_poisha, discount_poisha,
         tax_poisha, service_charge_poisha, total_poisha, estimated_prep_minutes, estimated_ready_at,
         accepted_at, idempotency_key
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, $8, $9, $10, $11, $12, $13,
         $14, $15, $16, $17, $18, $19,
         $20, $21, $22, $23, $24,
         $25, $26
       ) RETURNING id`,
      [
        input.restaurantId,
        input.tableId ?? null,
        tableSessionId,
        input.guestSessionId ?? null,
        input.customerUserId ?? null,
        input.createdByUserId ?? null,
        input.orderSource,
        tokenNumber,
        businessDate,
        initialStatus,
        initialPaymentStatus,
        input.paymentMethod,
        settings.default_serving_mode,
        input.customerName ?? null,
        input.customerPhone ?? null,
        input.notes ?? null,
        input.couponCode ? input.couponCode.trim().toUpperCase() : null,
        subtotalPoisha,
        discountPoisha,
        taxPoisha,
        serviceChargePoisha,
        totalPoisha,
        estimatedPrepMinutes,
        estimatedReadyAt,
        initialStatus === 'accepted' ? new Date() : null,
        input.idempotencyKey,
      ]
    );

    if (input.customerUserId) {
      const { customerId } = await ensureTenantCustomerProfile(db, {
        restaurantId: input.restaurantId,
        userId: input.customerUserId,
        displayName: input.customerName ?? null,
        phone: input.customerPhone ?? null,
      });
      await db.query(
        `INSERT INTO customer_order_links (restaurant_id, customer_id, order_id)
         VALUES ($1, $2, $3) ON CONFLICT (order_id) DO NOTHING`,
        [input.restaurantId, customerId, order.id]
      );
      await db.query(
        `UPDATE customers
         SET total_orders = total_orders + 1,
             total_spent_poisha = total_spent_poisha + $1,
             last_order_at = NOW(),
             updated_at = NOW()
         WHERE restaurant_id = $2 AND id = $3`,
        [totalPoisha, input.restaurantId, customerId]
      );
    }

    // 9. Batch-insert immutable order items, modifiers, station items, and stock movements
    if (preparedLines.length > 0) {
      const { rows: insertedItems } = await db.query<{ id: string; station_code: string }>(
        `INSERT INTO order_items (
           restaurant_id, order_id, menu_item_id, item_name_snapshot, variant_name_snapshot,
           unit_price_poisha, unit_cost_poisha, quantity, modifiers_total_poisha, line_total_poisha,
           station_code, special_instructions
         )
         SELECT $1, $2, u.menu_item_id, u.item_name, u.variant_name,
                u.unit_price, u.unit_cost, u.quantity, u.modifiers_total, u.line_total,
                u.station_code, u.special_instructions
         FROM UNNEST(
           $3::uuid[], $4::text[], $5::text[],
           $6::bigint[], $7::bigint[], $8::int[], $9::bigint[], $10::bigint[],
           $11::text[], $12::text[]
         ) AS u(menu_item_id, item_name, variant_name, unit_price, unit_cost, quantity, modifiers_total, line_total, station_code, special_instructions)
         RETURNING id, station_code`,
        [
          input.restaurantId,
          order.id,
          preparedLines.map((p) => p.menuItemId),
          preparedLines.map((p) => p.itemName),
          preparedLines.map((p) => p.variantName),
          preparedLines.map((p) => p.unitPrice),
          preparedLines.map((p) => p.unitCost),
          preparedLines.map((p) => p.quantity),
          preparedLines.map((p) => p.modifiersTotal),
          preparedLines.map((p) => p.lineTotal),
          preparedLines.map((p) => p.stationCode),
          preparedLines.map((p) => p.specialInstructions),
        ]
      );

      const modOrderItemIds: string[] = [];
      const modAddonIds: string[] = [];
      const modNames: string[] = [];
      const modPrices: number[] = [];

      for (let i = 0; i < preparedLines.length; i++) {
        const oi = insertedItems[i];
        for (const ad of preparedLines[i].addons) {
          modOrderItemIds.push(oi.id);
          modAddonIds.push(ad.id);
          modNames.push(ad.name);
          modPrices.push(ad.price);
        }
      }

      if (modOrderItemIds.length > 0) {
        await db.query(
          `INSERT INTO order_item_modifiers (restaurant_id, order_item_id, addon_id, modifier_name_snapshot, unit_price_poisha)
           SELECT $1, u.order_item_id, u.addon_id, u.name, u.price
           FROM UNNEST($2::uuid[], $3::uuid[], $4::text[], $5::bigint[]) AS u(order_item_id, addon_id, name, price)`,
          [input.restaurantId, modOrderItemIds, modAddonIds, modNames, modPrices]
        );
      }

      await db.query(
        `INSERT INTO order_station_items (restaurant_id, order_id, order_item_id, station_code, status)
         SELECT $1, $2, u.order_item_id, u.station_code, 'pending'
         FROM UNNEST($3::uuid[], $4::text[]) AS u(order_item_id, station_code)`,
        [
          input.restaurantId,
          order.id,
          insertedItems.map((oi) => oi.id),
          insertedItems.map((oi) => oi.station_code),
        ]
      );

      await db.query(
        `INSERT INTO stock_movements (restaurant_id, inventory_item_id, movement_type, quantity_delta, reason, order_id, actor_user_id)
         SELECT $1, inv.id, 'sale_deduct', -u.qty, $3, $4, $5
         FROM UNNEST($2::uuid[], $6::numeric[]) AS u(menu_item_id, qty)
         JOIN inventory_items inv ON inv.restaurant_id = $1 AND inv.linked_menu_item_id = u.menu_item_id`,
        [
          input.restaurantId,
          preparedLines.map((p) => p.menuItemId),
          `Order #${tokenNumber}`,
          order.id,
          input.createdByUserId ?? null,
          preparedLines.map((p) => p.quantity),
        ]
      );
    }

    // 10. Coupon redemption record
    if (appliedCouponId) {
      await db.query(
        `UPDATE restaurant_coupons SET redemption_count = redemption_count + 1 WHERE restaurant_id = $1 AND id = $2`,
        [input.restaurantId, appliedCouponId]
      );
      await db.query(
        `INSERT INTO coupon_redemptions (coupon_id, coupon_scope, restaurant_id, order_id, user_id, discount_applied_poisha)
         VALUES ($1, 'restaurant', $2, $3, $4, $5)`,
        [appliedCouponId, input.restaurantId, order.id, input.customerUserId ?? null, discountPoisha]
      );
    }

    // 11. Initial Payment record (separate from order state!)
    await db.query(
      `INSERT INTO payments (restaurant_id, order_id, amount_poisha, method, provider, status, idempotency_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        input.restaurantId,
        order.id,
        totalPoisha,
        input.paymentMethod === 'online' ? 'online' : 'cash',
        input.paymentMethod === 'online' ? 'sslcommerz' : 'counter',
        initialPaymentStatus,
        `pay-${input.idempotencyKey}`,
      ]
    );

    // 12. Order Access Token (high-entropy secret) & Status History & Kitchen Event
    const rawAccessToken = generateOpaqueToken(24);
    const accessTokenHash = hmacSha256(env.orderTokenSecret, rawAccessToken);
    await db.query(
      `INSERT INTO order_access_tokens (restaurant_id, order_id, token_hash) VALUES ($1, $2, $3)`,
      [input.restaurantId, order.id, accessTokenHash]
    );

    await db.query(
      `INSERT INTO order_status_history (restaurant_id, order_id, previous_status, new_status, changed_by_user_id, changed_by_role, eta_after)
       VALUES ($1, $2, NULL, $3, $4, $5, $6)`,
      [input.restaurantId, order.id, initialStatus, input.createdByUserId ?? input.customerUserId ?? null, options.actorRole ?? 'customer', estimatedReadyAt]
    );

    await db.query(
      `INSERT INTO kitchen_events (restaurant_id, order_id, event_type, payload, actor_user_id)
       VALUES ($1, $2, 'OrderCreated', $3::jsonb, $4)`,
      [
        input.restaurantId,
        order.id,
        JSON.stringify({ tokenNumber, status: initialStatus, orderSource: input.orderSource }),
        input.createdByUserId ?? null,
      ]
    );

    if (options.allowManualDiscount && input.manualDiscountPoisha) {
      await writeAuditLog(db, {
        restaurantId: input.restaurantId,
        actorUserId: input.createdByUserId ?? null,
        actorRole: options.actorRole ?? 'staff',
        action: 'order.manual_discount',
        entityType: 'order',
        entityId: order.id,
        reason: 'Staff POS manual discount applied',
        afterData: { manualDiscountPoisha: input.manualDiscountPoisha },
      });
    }

    realtimeBus.publish({
      eventId: crypto.randomUUID(),
      restaurantId: input.restaurantId,
      type: 'OrderCreated',
      orderId: order.id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: { tokenNumber, status: initialStatus, orderSource: input.orderSource },
    });

    return {
      orderId: order.id,
      tokenNumber,
      orderAccessToken: rawAccessToken,
      status: initialStatus,
      paymentStatus: initialPaymentStatus,
      subtotalPoisha,
      discountPoisha,
      taxPoisha,
      serviceChargePoisha,
      totalPoisha,
      estimatedPrepMinutes,
      estimatedReadyAt: estimatedReadyAt.toISOString(),
      deduplicated: false,
    };
  });
}

export async function transitionOrderStatus(
  db: DbExecutor,
  params: {
    restaurantId: string;
    orderId: string;
    nextStatus: string;
    actorUserId?: string | null;
    actorRole: string;
    reason?: string | null;
    cancellationSource?: 'customer' | 'staff' | 'system';
    etaMinutesAdjustment?: number;
  }
) {
  const { rows } = await db.query<{
    id: string;
    token_number: string;
    status: string;
    table_id: string | null;
    guest_session_id: string | null;
    customer_user_id: string | null;
    estimated_ready_at: string | null;
  }>(
    `SELECT id, token_number, status, table_id, guest_session_id, customer_user_id, estimated_ready_at
     FROM orders WHERE restaurant_id = $1 AND id = $2 FOR UPDATE`,
    [params.restaurantId, params.orderId]
  );

  if (rows.length === 0) throw new DomainError('Order not found', 404, 'ORDER_NOT_FOUND');
  const order = rows[0];
  const allowed = ALLOWED_ORDER_TRANSITIONS[order.status] ?? [];
  if (!allowed.includes(params.nextStatus)) {
    throw new DomainError(
      `Invalid status transition from ${order.status} to ${params.nextStatus}`,
      409,
      'INVALID_STATE_TRANSITION'
    );
  }

  if ((params.nextStatus === 'cancelled' || params.nextStatus === 'rejected') && !params.reason?.trim()) {
    throw new DomainError('A reason is required for cancellation or rejection', 400, 'REASON_REQUIRED');
  }

  let newEta = order.estimated_ready_at ? new Date(order.estimated_ready_at) : new Date();
  if (params.etaMinutesAdjustment) {
    newEta = new Date(Date.now() + params.etaMinutesAdjustment * 60 * 1000);
  }

  const tsColMap: Record<string, string> = {
    accepted: 'accepted_at',
    preparing: 'preparing_at',
    ready: 'ready_at',
    collected: 'collected_at',
    cancelled: 'cancelled_at',
  };
  const tsCol = tsColMap[params.nextStatus];
  const tsUpdate = tsCol ? `, ${tsCol} = NOW()` : '';

  await db.query(
    `UPDATE orders SET
       status = $1,
       estimated_ready_at = $2,
       cancellation_reason = COALESCE($3, cancellation_reason),
       cancellation_source = COALESCE($4, cancellation_source),
       updated_at = NOW()
       ${tsUpdate}
     WHERE restaurant_id = $5 AND id = $6`,
    [
      params.nextStatus,
      newEta,
      params.nextStatus === 'cancelled' || params.nextStatus === 'rejected' ? params.reason ?? null : null,
      params.nextStatus === 'cancelled' ? params.cancellationSource ?? 'staff' : null,
      params.restaurantId,
      params.orderId,
    ]
  );

  await db.query(
    `INSERT INTO order_status_history (
       restaurant_id, order_id, previous_status, new_status, changed_by_user_id, changed_by_role, reason, eta_before, eta_after
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      params.restaurantId,
      params.orderId,
      order.status,
      params.nextStatus,
      params.actorUserId ?? null,
      params.actorRole,
      params.reason ?? null,
      order.estimated_ready_at,
      newEta,
    ]
  );

  // Idempotent stock restoration on cancel/reject
  if (params.nextStatus === 'cancelled' || params.nextStatus === 'rejected') {
    const { rows: alreadyRestored } = await db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM stock_movements
       WHERE restaurant_id = $1 AND order_id = $2 AND movement_type = 'cancel_restore'`,
      [params.restaurantId, params.orderId]
    );
    if (Number(alreadyRestored[0].cnt) === 0) {
      const { rows: oItems } = await db.query<{ menu_item_id: string | null; quantity: number }>(
        `SELECT menu_item_id, quantity FROM order_items WHERE restaurant_id = $1 AND order_id = $2`,
        [params.restaurantId, params.orderId]
      );
      for (const oi of oItems) {
        if (!oi.menu_item_id) continue;
        const { rows: inv } = await db.query<{ id: string }>(
          `UPDATE inventory_items SET current_stock = current_stock + $1, updated_at = NOW()
           WHERE restaurant_id = $2 AND linked_menu_item_id = $3 RETURNING id`,
          [oi.quantity, params.restaurantId, oi.menu_item_id]
        );
        if (inv.length > 0) {
          await db.query(
            `INSERT INTO stock_movements (restaurant_id, inventory_item_id, movement_type, quantity_delta, reason, order_id, actor_user_id)
             VALUES ($1, $2, 'cancel_restore', $3, $4, $5, $6)`,
            [params.restaurantId, inv[0].id, oi.quantity, `Order #${order.token_number} ${params.nextStatus}`, params.orderId, params.actorUserId ?? null]
          );
        }
      }
    }
  }

  // Notification for customer when ready / delayed / accepted / cancelled
  if (['accepted', 'delayed', 'ready', 'cancelled'].includes(params.nextStatus)) {
    const titleMap: Record<string, string> = {
      accepted: `Order #${order.token_number} Accepted`,
      delayed: `Order #${order.token_number} Delayed`,
      ready: `Order #${order.token_number} is Ready!`,
      cancelled: `Order #${order.token_number} Cancelled`,
    };
    const bodyMap: Record<string, string> = {
      accepted: 'The kitchen has accepted your order and will begin preparing it shortly.',
      delayed: 'Preparation is taking slightly longer than expected. Thank you for your patience.',
      ready: 'Your food is ready for collection/serving!',
      cancelled: params.reason ? `Reason: ${params.reason}` : 'Your order was cancelled.',
    };
    await db.query(
      `INSERT INTO notifications (restaurant_id, user_id, guest_session_id, order_id, channel, event_type, title, body)
       VALUES ($1, $2, $3, $4, 'in_app', $5, $6, $7)`,
      [
        params.restaurantId,
        order.customer_user_id,
        order.guest_session_id,
        params.orderId,
        `Order${params.nextStatus}`,
        titleMap[params.nextStatus],
        bodyMap[params.nextStatus],
      ]
    );

    if (params.nextStatus === 'ready' && order.customer_user_id) {
      try {
        const { rows: emailRows } = await db.query<{ email: string | null; rest_name: string }>(
          `SELECT u.email, r.name AS rest_name
           FROM users u, restaurants r
           WHERE u.id = $1 AND r.id = $2 LIMIT 1`,
          [order.customer_user_id, params.restaurantId]
        );
        const custEmail = emailRows[0]?.email;
        if (custEmail) {
          await sendOrderStatusEmail({
            restaurantId: params.restaurantId,
            to: custEmail,
            restaurantName: emailRows[0].rest_name,
            tokenNumber: order.token_number,
            status: 'ready for pickup',
            trackingUrl: `${env.appUrl || 'http://localhost:3000'}/customer/orders`,
            db,
          });
        }
      } catch {
        // Email delivery failure must never break kitchen order status transition
      }
    }
  }

  await db.query(
    `INSERT INTO kitchen_events (restaurant_id, order_id, event_type, payload, actor_user_id)
     VALUES ($1, $2, 'OrderStatusChanged', $3::jsonb, $4)`,
    [
      params.restaurantId,
      params.orderId,
      JSON.stringify({ from: order.status, to: params.nextStatus, tokenNumber: order.token_number }),
      params.actorUserId ?? null,
    ]
  );

  if (params.nextStatus === 'cancelled' || params.nextStatus === 'rejected') {
    await writeAuditLog(db, {
      restaurantId: params.restaurantId,
      actorUserId: params.actorUserId ?? null,
      actorRole: params.actorRole,
      action: `order.${params.nextStatus}`,
      entityType: 'order',
      entityId: params.orderId,
      reason: params.reason,
      beforeData: { status: order.status },
      afterData: { status: params.nextStatus },
    });
  }

  realtimeBus.publish({
    eventId: crypto.randomUUID(),
    restaurantId: params.restaurantId,
    type: 'OrderStatusChanged',
    orderId: params.orderId,
    version: 1,
    timestamp: new Date().toISOString(),
    data: { tokenNumber: order.token_number, previousStatus: order.status, newStatus: params.nextStatus },
  });

  return { orderId: params.orderId, previousStatus: order.status, newStatus: params.nextStatus };
}
