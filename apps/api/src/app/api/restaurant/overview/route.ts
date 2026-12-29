import { NextResponse } from 'next/server';
import { requireTenantAuth } from '@/lib/auth/session';
import { withTenantContext } from '@/lib/db';
import { handleApiError } from '@/lib/api-helpers';
import { fetchTenantEntitlements } from '@/lib/entitlements';
import { getBusinessDate } from '@/lib/utils';

interface ActiveOrderRow {
  id: string;
  token_number: string;
  order_source: string;
  status: string;
  payment_status: string;
  payment_method: string;
  total_poisha: number | string;
  notes: string | null;
  table_id: string | null;
  estimated_ready_at: string | null;
  created_at: string;
  table_number: string | null;
  table_name: string | null;
  assigned_waiter_user_id: string | null;
  has_active_ping: boolean;
}

interface OrderItemSummary {
  id: string;
  order_id: string;
  item_name_snapshot: string;
  variant_name_snapshot: string | null;
  quantity: number;
  item_status: string;
  special_instructions: string | null;
}

export async function GET() {
  try {
    const ctx = await requireTenantAuth(['orders.read']);
    const data = await withTenantContext(ctx.restaurantId, async (db) => {
      const { rows: [rest] } = await db.query<{
        id: string;
        slug: string;
        name: string;
        timezone: string;
        onboarding_status: string;
        operational_status: string;
        pause_reason: string | null;
        busy_extra_prep_minutes: number;
        busy_max_active_orders: number | null;
        manual_approval_mode: boolean;
        admin_theme_preset: string | null;
      }>(
        `SELECT r.id, r.slug, r.name, r.timezone, r.onboarding_status, r.operational_status,
                r.pause_reason, r.busy_extra_prep_minutes, r.busy_max_active_orders, r.manual_approval_mode,
                COALESCE(rs.admin_theme_preset, 'helmora') AS admin_theme_preset
         FROM restaurants r
         LEFT JOIN restaurant_settings rs ON rs.restaurant_id = r.id
         WHERE r.id = $1`,
        [ctx.restaurantId]
      );

      const bDate = getBusinessDate(rest.timezone, 4);
      const [
        entitlements,
        { rows: [kpi] },
        { rows: activeOrders },
        { rows: qrList },
        { rows: openServiceRequestsList },
      ] = await Promise.all([
        fetchTenantEntitlements(db, ctx.restaurantId),
        db.query<{
          today_orders: string;
          active_orders: string;
          pending_approval_count: string;
          today_gross_poisha: string;
          today_paid_poisha: string;
          pending_cash_count: string;
          after_meal_unpaid_count: string;
          open_requests: string;
        }>(
          `SELECT
             (SELECT COUNT(*) FROM orders WHERE restaurant_id = $1 AND business_date = $2)::text AS today_orders,
             (SELECT COUNT(*) FROM orders WHERE restaurant_id = $1 AND status IN ('submitted','awaiting_verification','accepted','preparing','delayed','ready'))::text AS active_orders,
             (SELECT COUNT(*) FROM orders WHERE restaurant_id = $1 AND status IN ('submitted','awaiting_verification'))::text AS pending_approval_count,
             (SELECT COALESCE(SUM(total_poisha), 0) FROM orders WHERE restaurant_id = $1 AND business_date = $2 AND status NOT IN ('cancelled','rejected'))::text AS today_gross_poisha,
             (SELECT COALESCE(SUM(amount_poisha), 0) FROM payment_ledger_entries WHERE restaurant_id = $1 AND business_date = $2)::text AS today_paid_poisha,
             (SELECT COUNT(*) FROM orders WHERE restaurant_id = $1 AND payment_method IN ('cash', 'pay_after_meal') AND payment_status = 'pending' AND status NOT IN ('cancelled','rejected'))::text AS pending_cash_count,
             (SELECT COUNT(*) FROM orders WHERE restaurant_id = $1 AND status IN ('collected','completed') AND payment_status != 'paid')::text AS after_meal_unpaid_count,
             (SELECT COUNT(*) FROM service_requests WHERE restaurant_id = $1 AND status != 'resolved')::text AS open_requests`,
          [ctx.restaurantId, bDate]
        ),
        db.query<ActiveOrderRow>(
          `SELECT o.id, o.token_number, o.order_source, o.status, o.payment_status, o.payment_method,
                  o.total_poisha, o.notes, o.table_id, o.estimated_ready_at, o.created_at,
                  t.table_number, t.display_name AS table_name, t.assigned_waiter_user_id,
                  EXISTS (SELECT 1 FROM order_pings p WHERE p.order_id = o.id AND p.status = 'active') AS has_active_ping
           FROM orders o
           LEFT JOIN restaurant_tables t ON t.id = o.table_id
           WHERE o.restaurant_id = $1
             AND (
               o.status IN ('submitted','awaiting_verification','accepted','preparing','delayed','ready')
               OR (o.status IN ('collected','completed') AND o.payment_status != 'paid')
             )
           ORDER BY o.priority DESC, o.created_at ASC
           LIMIT 50`,
          [ctx.restaurantId]
        ),
        db.query(
          `SELECT id, qr_type, opaque_code, label FROM qr_tokens WHERE restaurant_id = $1 AND is_active = TRUE ORDER BY created_at ASC LIMIT 8`,
          [ctx.restaurantId]
        ),
        db.query(
          `SELECT sr.id, sr.table_id, sr.request_type, sr.note, sr.status, sr.created_at,
                  t.table_number, t.display_name AS table_name, t.assigned_waiter_user_id
           FROM service_requests sr
           LEFT JOIN restaurant_tables t ON t.id = sr.table_id
           WHERE sr.restaurant_id = $1 AND sr.status != 'resolved'
           ORDER BY sr.created_at ASC`,
          [ctx.restaurantId]
        ),
      ]);

      const itemsByOrder: Record<string, OrderItemSummary[]> = {};
      if (activeOrders.length > 0) {
        const orderIds = activeOrders.map((o) => o.id);
        const { rows: itemRows } = await db.query<OrderItemSummary>(
          `SELECT id, order_id, item_name_snapshot, variant_name_snapshot,
                  quantity, item_status, special_instructions
           FROM order_items
           WHERE restaurant_id = $1 AND order_id = ANY($2::uuid[])
           ORDER BY created_at ASC`,
          [ctx.restaurantId, orderIds]
        );
        for (const item of itemRows) {
          if (!itemsByOrder[item.order_id]) itemsByOrder[item.order_id] = [];
          itemsByOrder[item.order_id].push(item);
        }
      }

      const enrichedOrders = activeOrders.map((o) => ({
        ...o,
        items: itemsByOrder[o.id] ?? [],
      }));

      return {
        restaurant: rest,
        adminThemePreset:
          rest.admin_theme_preset === 'emerald_bento' || rest.admin_theme_preset === 'apple_glass'
            ? rest.admin_theme_preset
            : 'helmora',
        businessDate: bDate,
        entitlements,
        userId: ctx.userId,
        roleCode: ctx.roleCode,
        permissions: Array.from(ctx.permissions),
        kpi: {
          todayOrders: Number(kpi.today_orders),
          activeOrders: Number(kpi.active_orders),
          pendingApprovalCount: Number(kpi.pending_approval_count),
          todayGrossPoisha: Number(kpi.today_gross_poisha),
          todayPaidPoisha: Number(kpi.today_paid_poisha),
          pendingCashCount: Number(kpi.pending_cash_count),
          afterMealUnpaidCount: Number(kpi.after_meal_unpaid_count),
          openServiceRequests: Number(kpi.open_requests),
        },
        activeOrders: enrichedOrders,
        openServiceRequestsList,
        sampleQrs: qrList,
      };
    });

    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
