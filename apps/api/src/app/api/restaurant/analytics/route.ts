import { NextRequest, NextResponse } from 'next/server';
import { requireTenantAuth } from '@/lib/auth/session';
import { withTenantContext } from '@/lib/db';
import { handleApiError } from '@/lib/api-helpers';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantAuth(['reports.read']);
    const days = Math.min(90, Math.max(1, Number(req.nextUrl.searchParams.get('days') ?? 14) || 14));
    const itemLimit = Math.min(50, Math.max(5, Number(req.nextUrl.searchParams.get('itemLimit') ?? 15) || 15));
    const exportCsv = req.nextUrl.searchParams.get('export') === 'csv';

    if (exportCsv && !ctx.permissions.has('reports.export')) {
      return NextResponse.json({ error: 'Missing reports.export permission' }, { status: 403 });
    }

    const canSeeCost = ctx.permissions.has('reports.cost_view') || ctx.roleCode === 'owner' || ctx.roleCode === 'manager';

    const data = await withTenantContext(ctx.restaurantId, async (db) => {
      const [
        { rows: [summary] },
        { rows: dailyTrend },
        { rows: paymentMix },
        { rows: itemPerformance },
        { rows: [expAgg] },
        { rows: sourceMix },
        { rows: hourlyDistribution },
        { rows: categoryPerformance },
      ] = await Promise.all([
        db.query<{
          gross_sales_poisha: string;
          discounts_poisha: string;
          refunds_poisha: string;
          order_count: string;
          completed_count: string;
          cancelled_count: string;
          avg_prep_minutes: string;
        }>(
          `SELECT
             COALESCE(SUM(CASE WHEN status NOT IN ('cancelled','rejected') THEN total_poisha ELSE 0 END), 0)::text AS gross_sales_poisha,
             COALESCE(SUM(CASE WHEN status NOT IN ('cancelled','rejected') THEN discount_poisha ELSE 0 END), 0)::text AS discounts_poisha,
             COALESCE((SELECT SUM(ABS(amount_poisha)) FROM payment_ledger_entries WHERE restaurant_id = $1 AND entry_type IN ('refund_cash','refund_online') AND created_at >= NOW() - make_interval(days => $2::int)), 0)::text AS refunds_poisha,
             COUNT(*)::text AS order_count,
             COUNT(*) FILTER (WHERE status IN ('collected','completed'))::text AS completed_count,
             COUNT(*) FILTER (WHERE status IN ('cancelled','rejected'))::text AS cancelled_count,
             COALESCE(AVG(estimated_prep_minutes), 0)::text AS avg_prep_minutes
           FROM orders
           WHERE restaurant_id = $1 AND created_at >= NOW() - make_interval(days => $2::int)`,
          [ctx.restaurantId, days]
        ),
        db.query(
          `SELECT business_date::text AS date,
                  COUNT(*)::int AS orders,
                  COALESCE(SUM(CASE WHEN status NOT IN ('cancelled','rejected') THEN total_poisha ELSE 0 END), 0)::bigint AS revenue_poisha
           FROM orders
           WHERE restaurant_id = $1 AND created_at >= NOW() - make_interval(days => $2::int)
           GROUP BY business_date
           ORDER BY business_date ASC`,
          [ctx.restaurantId, days]
        ),
        db.query(
          `SELECT method, COUNT(*)::int AS count, COALESCE(SUM(amount_poisha), 0)::bigint AS total_poisha
           FROM payment_ledger_entries
           WHERE restaurant_id = $1 AND entry_type IN ('sale_cash','sale_online')
             AND created_at >= NOW() - make_interval(days => $2::int)
           GROUP BY method`,
          [ctx.restaurantId, days]
        ),
        db.query(
          `SELECT oi.item_name_snapshot AS name,
                  SUM(oi.quantity)::int AS qty_sold,
                  SUM(oi.line_total_poisha)::bigint AS revenue_poisha,
                  ${canSeeCost ? 'COALESCE(SUM(oi.unit_cost_poisha * oi.quantity), 0)::bigint' : 'NULL::bigint'} AS food_cost_poisha,
                  COUNT(*) FILTER (WHERE oi.unit_cost_poisha IS NULL)::int AS missing_cost_count
           FROM order_items oi
           JOIN orders o ON o.id = oi.order_id
           WHERE oi.restaurant_id = $1 AND o.status NOT IN ('cancelled','rejected')
             AND o.created_at >= NOW() - make_interval(days => $2::int)
           GROUP BY oi.item_name_snapshot
           ORDER BY qty_sold DESC LIMIT $3`,
          [ctx.restaurantId, days, itemLimit]
        ),
        db.query<{ total_expenses_poisha: string }>(
          `SELECT COALESCE(SUM(amount_poisha), 0)::text AS total_expenses_poisha
           FROM expenses WHERE restaurant_id = $1 AND expense_date >= CURRENT_DATE - $2::int`,
          [ctx.restaurantId, days]
        ),
        db.query(
          `SELECT order_source AS source,
                  COUNT(*)::int AS orders,
                  COALESCE(SUM(CASE WHEN status NOT IN ('cancelled','rejected') THEN total_poisha ELSE 0 END), 0)::bigint AS revenue_poisha
           FROM orders
           WHERE restaurant_id = $1 AND created_at >= NOW() - make_interval(days => $2::int)
           GROUP BY order_source
           ORDER BY revenue_poisha DESC`,
          [ctx.restaurantId, days]
        ),
        db.query(
          `SELECT EXTRACT(HOUR FROM created_at)::int AS hour,
                  COUNT(*)::int AS orders,
                  COALESCE(SUM(CASE WHEN status NOT IN ('cancelled','rejected') THEN total_poisha ELSE 0 END), 0)::bigint AS revenue_poisha
           FROM orders
           WHERE restaurant_id = $1 AND created_at >= NOW() - make_interval(days => $2::int)
           GROUP BY 1
           ORDER BY 1 ASC`,
          [ctx.restaurantId, days]
        ),
        db.query(
          `SELECT COALESCE(mc.name, 'Uncategorized') AS category,
                  SUM(oi.quantity)::int AS qty_sold,
                  COALESCE(SUM(oi.line_total_poisha), 0)::bigint AS revenue_poisha
           FROM order_items oi
           JOIN orders o ON o.id = oi.order_id
           LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
           LEFT JOIN menu_categories mc ON mc.id = mi.category_id
           WHERE oi.restaurant_id = $1 AND o.status NOT IN ('cancelled','rejected')
             AND o.created_at >= NOW() - make_interval(days => $2::int)
           GROUP BY 1
           ORDER BY revenue_poisha DESC`,
          [ctx.restaurantId, days]
        ),
      ]);

      const grossSales = Number(summary.gross_sales_poisha);
      const refunds = Number(summary.refunds_poisha);
      const netSales = grossSales - refunds;
      const totalFoodCost = canSeeCost
        ? itemPerformance.reduce((acc, r) => acc + Number(r.food_cost_poisha ?? 0), 0)
        : null;
      const totalExpenses = canSeeCost ? Number(expAgg.total_expenses_poisha) : null;
      const hasIncompleteCost = itemPerformance.some((r) => Number(r.missing_cost_count) > 0);

      // Rules-based actionable insights (with explicit data basis!)
      const insights: Array<{ type: string; title: string; detail: string }> = [];
      if (itemPerformance.length >= 2) {
        const top = itemPerformance[0];
        const low = itemPerformance[itemPerformance.length - 1];
        insights.push({
          type: 'menu',
          title: `Top Seller: ${top.name}`,
          detail: `Sold ${top.qty_sold} units over the last ${days} days (${Number(top.revenue_poisha) / 100} BDT).`,
        });
        if (Number(low.qty_sold) <= 2) {
          insights.push({
            type: 'optimization',
            title: `Low Mover: ${low.name}`,
            detail: `Only ${low.qty_sold} unit(s) sold in ${days} days. Consider featuring in a combo or revising pricing.`,
          });
        }
      }
      if (Number(summary.cancelled_count) > 0 && Number(summary.order_count) > 0) {
        const cancelPct = Math.round((Number(summary.cancelled_count) / Number(summary.order_count)) * 100);
        if (cancelPct >= 15) {
          insights.push({
            type: 'operations',
            title: `Elevated Cancellation Rate (${cancelPct}%)`,
            detail: `${summary.cancelled_count} of ${summary.order_count} orders were cancelled/rejected in the selected period.`,
          });
        }
      }

      return {
        periodDays: days,
        summary: {
          grossSalesPoisha: grossSales,
          discountsPoisha: Number(summary.discounts_poisha),
          refundsPoisha: refunds,
          netSalesPoisha: netSales,
          orderCount: Number(summary.order_count),
          completedCount: Number(summary.completed_count),
          cancelledCount: Number(summary.cancelled_count),
          avgOrderValuePoisha: Number(summary.order_count) > 0 ? Math.round(grossSales / Number(summary.order_count)) : 0,
          avgPrepMinutes: Math.round(Number(summary.avg_prep_minutes)),
          foodCostPoisha: totalFoodCost,
          operatingExpensesPoisha: totalExpenses,
          estimatedProfitPoisha:
            canSeeCost && totalFoodCost !== null && totalExpenses !== null
              ? netSales - totalFoodCost - totalExpenses
              : null,
          profitIsEstimate: hasIncompleteCost || totalExpenses === 0,
        },
        dailyTrend,
        paymentMix,
        sourceMix,
        hourlyDistribution,
        categoryPerformance,
        itemPerformance,
        insights,
      };
    });

    if (exportCsv) {
      const csvCell = (val: unknown) => {
        const s = String(val ?? '');
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const lines = [
        'Summary',
        'Metric,Value',
        `Period Days,${days}`,
        `Gross Sales (BDT),${(data.summary.grossSalesPoisha / 100).toFixed(2)}`,
        `Discounts (BDT),${(data.summary.discountsPoisha / 100).toFixed(2)}`,
        `Refunds (BDT),${(data.summary.refundsPoisha / 100).toFixed(2)}`,
        `Net Sales (BDT),${(data.summary.netSalesPoisha / 100).toFixed(2)}`,
        `Total Orders,${data.summary.orderCount}`,
        `Completed Orders,${data.summary.completedCount}`,
        `Cancelled Orders,${data.summary.cancelledCount}`,
        `Avg Order Value (BDT),${(data.summary.avgOrderValuePoisha / 100).toFixed(2)}`,
        `Avg Prep Minutes,${data.summary.avgPrepMinutes}`,
        '',
        'Daily Trend',
        'Date,Orders,Revenue(BDT)',
        ...data.dailyTrend.map((d) => `${csvCell(d.date)},${d.orders},${(Number(d.revenue_poisha) / 100).toFixed(2)}`),
        '',
        'Payment Mix',
        'Method,Count,Total(BDT)',
        ...data.paymentMix.map((p) => `${csvCell(p.method)},${p.count},${(Number(p.total_poisha) / 100).toFixed(2)}`),
        '',
        'Order Sources',
        'Source,Orders,Revenue(BDT)',
        ...data.sourceMix.map((s) => `${csvCell(s.source)},${s.orders},${(Number(s.revenue_poisha) / 100).toFixed(2)}`),
        '',
        'Top Items',
        'Item,Qty Sold,Revenue(BDT)',
        ...data.itemPerformance.map((it) => `${csvCell(it.name)},${it.qty_sold},${(Number(it.revenue_poisha) / 100).toFixed(2)}`),
      ];
      return new NextResponse(lines.join('\n'), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="qrdine-sales-${days}d.csv"`,
        },
      });
    }

    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
