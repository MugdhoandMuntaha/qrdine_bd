'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Download, Printer, Loader2, TrendingUp, AlertCircle } from 'lucide-react';
import { useLiveSync } from '@qrdine/ui/useLiveSync';

function fmt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
}

interface AnalyticsData {
  periodDays: number;
  summary: {
    grossSalesPoisha: number;
    discountsPoisha: number;
    refundsPoisha: number;
    netSalesPoisha: number;
    orderCount: number;
    completedCount: number;
    cancelledCount: number;
    avgOrderValuePoisha: number;
    avgPrepMinutes: number;
    estimatedProfitPoisha: number | null;
    profitIsEstimate: boolean;
  };
  dailyTrend: Array<{ date: string; orders: number; revenue_poisha: number | string }>;
  paymentMix: Array<{ method: string; count: number; total_poisha: number | string }>;
  sourceMix?: Array<{ source: string; orders: number; revenue_poisha: number | string }>;
  hourlyDistribution?: Array<{ hour: number; orders: number; revenue_poisha: number | string }>;
  categoryPerformance?: Array<{ category: string; qty_sold: number; revenue_poisha: number | string }>;
  itemPerformance: Array<{ name: string; qty_sold: number; revenue_poisha: number | string }>;
  insights: Array<{ type: string; title: string; detail: string }>;
}

const PERIOD_OPTIONS = [7, 14, 30, 90] as const;

export function SalesReportTab() {
  const [days, setDays] = useState<number>(14);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const loadAnalytics = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const r = await fetch(`/api/restaurant/analytics?days=${days}`, { cache: 'no-store' });
        if (r.ok) {
          const d = await r.json();
          setData(d);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [days]
  );

  useEffect(() => {
    void loadAnalytics(false);
  }, [loadAnalytics]);

  useLiveSync({
    onSync: () => loadAnalytics(true),
    intervalMs: 12000,
  });

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-[var(--label-2)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-text)]" />
        Loading sales report...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-6 text-sm text-[var(--label-2)]">
        Sales report unavailable for your role.
      </div>
    );
  }

  const s = data.summary;
  const completionRate =
    s.orderCount > 0 ? Math.round((s.completedCount / s.orderCount) * 100) : 0;

  const trendChartData = data.dailyTrend.map((d) => ({
    label: d.date.slice(5),
    revenueBdt: Math.round(Number(d.revenue_poisha) / 100),
    orders: d.orders,
  }));

  const hourlyChartData = Array.from({ length: 24 }, (_, hour) => {
    const match = (data.hourlyDistribution || []).find((h) => Number(h.hour) === hour);
    return {
      label: `${String(hour).padStart(2, '0')}h`,
      orders: match ? Number(match.orders) : 0,
    };
  });

  const paymentTotal = data.paymentMix.reduce((acc, p) => acc + Number(p.total_poisha), 0);
  const sourceMix = data.sourceMix || [];
  const sourceTotal = sourceMix.reduce((acc, src) => acc + Number(src.revenue_poisha), 0);
  const categoryPerf = data.categoryPerformance || [];

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] p-0.5">
          {PERIOD_OPTIONS.map((p) => (
            <button
              key={p}
              onClick={() => setDays(p)}
              className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition ${
                days === p
                  ? 'bg-zinc-900 text-white'
                  : 'text-[var(--label-2)] hover:text-[var(--label)]'
              }`}
            >
              {p}d
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-3 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Report
          </button>
          <a
            href={`/api/restaurant/analytics?days=${days}&export=csv`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-fill)] px-3 text-xs font-semibold text-white hover:brightness-105"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-5">
          <p className="text-xs font-medium text-[var(--label-2)]">Net Sales ({days}d)</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--label)] tabular-nums">
            {fmt(s.netSalesPoisha)}
          </p>
          <p className="mt-1 text-xs text-[var(--label-2)] tabular-nums">
            Gross {fmt(s.grossSalesPoisha)} · Disc {fmt(s.discountsPoisha)}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-5">
          <p className="text-xs font-medium text-[var(--label-2)]">Orders &amp; AOV</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--label)] tabular-nums">
            {s.orderCount}
          </p>
          <p className="mt-1 text-xs text-[var(--label-2)] tabular-nums">
            Avg ticket {fmt(s.avgOrderValuePoisha)}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-5">
          <p className="text-xs font-medium text-[var(--label-2)]">Prep SLA &amp; Completion</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--label)] tabular-nums">
            {s.avgPrepMinutes} min
          </p>
          <p className="mt-1 text-xs text-[var(--label-2)] tabular-nums">
            {completionRate}% completed · {s.cancelledCount} cancelled
          </p>
        </div>

        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-5">
          <p className="text-xs font-medium text-[var(--label-2)]">
            {s.estimatedProfitPoisha !== null ? 'Estimated Profit' : 'Refunds Issued'}
          </p>
          <p className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${s.estimatedProfitPoisha !== null ? 'text-emerald-700' : 'text-[var(--label)]'}`}>
            {s.estimatedProfitPoisha !== null ? fmt(s.estimatedProfitPoisha) : fmt(s.refundsPoisha)}
          </p>
          <p className="mt-1 text-xs text-[var(--label-2)]">
            {s.estimatedProfitPoisha !== null
              ? s.profitIsEstimate
                ? 'Partial cost data tracked'
                : 'Full recipe cost tracked'
              : 'Across selected window'}
          </p>
        </div>
      </div>

      {/* Actionable Insights */}
      {data.insights.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {data.insights.map((ins, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2.5 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-4"
            >
              {ins.type === 'operations' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-text)]" />
              ) : (
                <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-text)]" />
              )}
              <div>
                <p className="text-xs font-semibold text-[var(--label)]">{ins.title}</p>
                <p className="mt-0.5 text-xs text-[var(--label-2)]">{ins.detail}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-5">
          <div className="mb-4 flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-[var(--label)]">Daily Revenue Trend</h3>
            <span className="text-[12px] text-[var(--label-2)]">BDT per day</span>
          </div>
          <div className="h-[240px] w-full">
            {mounted && trendChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#E4E4E7" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#71717A' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#71717A' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E4E4E7',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(value) => [`৳${Number(value).toLocaleString('en-BD')}`, 'Revenue']}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenueBdt"
                    stroke="#0071ec"
                    strokeWidth={2}
                    fill="#FED7AA"
                    fillOpacity={0.35}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[var(--label-3)]">
                No sales trend data in this period.
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-5">
          <div className="mb-4 flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-[var(--label)]">Peak Ordering Hours</h3>
            <span className="text-[12px] text-[var(--label-2)]">Orders by hour</span>
          </div>
          <div className="h-[240px] w-full">
            {mounted && (data.hourlyDistribution || []).length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourlyChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#E4E4E7" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#71717A' }} axisLine={false} tickLine={false} interval={2} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#71717A' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E4E4E7',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="orders" fill="#18181B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[var(--label-3)]">
                No hourly order data yet.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mix Breakdown Bars */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-5">
          <h3 className="text-sm font-semibold text-[var(--label)]">Payment Method Mix</h3>
          <div className="mt-4 space-y-3">
            {data.paymentMix.length === 0 ? (
              <p className="text-xs text-[var(--label-3)]">No ledger collections in this period.</p>
            ) : (
              data.paymentMix.map((p) => {
                const amt = Number(p.total_poisha);
                const pct = paymentTotal > 0 ? Math.round((amt / paymentTotal) * 100) : 0;
                return (
                  <div key={p.method}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium capitalize text-[var(--label)]">{p.method.replace('_', ' ')}</span>
                      <span className="font-mono text-[var(--label-2)] tabular-nums">
                        {p.count} tx · <strong className="text-[var(--label)]">{fmt(amt)}</strong> ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--fill-2)]">
                      <div className="h-full rounded-full bg-[var(--accent-fill)]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-5">
          <h3 className="text-sm font-semibold text-[var(--label)]">Order Source Mix</h3>
          <div className="mt-4 space-y-3">
            {sourceMix.length === 0 ? (
              <p className="text-xs text-[var(--label-3)]">No order source data in this period.</p>
            ) : (
              sourceMix.map((src) => {
                const amt = Number(src.revenue_poisha);
                const pct = sourceTotal > 0 ? Math.round((amt / sourceTotal) * 100) : 0;
                return (
                  <div key={src.source}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium capitalize text-[var(--label)]">{src.source.replace(/_/g, ' ')}</span>
                      <span className="font-mono text-[var(--label-2)] tabular-nums">
                        {src.orders} orders · <strong className="text-[var(--label)]">{fmt(amt)}</strong> ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--fill-2)]">
                      <div className="h-full rounded-full bg-zinc-900" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Tables */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="overflow-hidden rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)]">
          <div className="border-b border-[var(--separator)] px-5 py-3.5">
            <h3 className="text-sm font-semibold text-[var(--label)]">Category Performance</h3>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--separator)] bg-[var(--fill-2)]/55 text-[12px] font-semibold uppercase tracking-wide text-[var(--label-2)]">
              <tr>
                <th className="px-5 py-2.5">Category</th>
                <th className="px-5 py-2.5 text-right">Units</th>
                <th className="px-5 py-2.5 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--separator)]">
              {categoryPerf.map((c) => (
                <tr key={c.category}>
                  <td className="px-5 py-2.5 font-medium text-[var(--label)]">{c.category}</td>
                  <td className="px-5 py-2.5 text-right font-mono text-[var(--label-2)] tabular-nums">{c.qty_sold}</td>
                  <td className="px-5 py-2.5 text-right font-mono font-semibold text-[var(--label)] tabular-nums">{fmt(c.revenue_poisha)}</td>
                </tr>
              ))}
              {categoryPerf.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-5 py-6 text-center text-[var(--label-3)]">
                    No category sales yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="overflow-hidden rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)]">
          <div className="border-b border-[var(--separator)] px-5 py-3.5">
            <h3 className="text-sm font-semibold text-[var(--label)]">Top Selling Items</h3>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--separator)] bg-[var(--fill-2)]/55 text-[12px] font-semibold uppercase tracking-wide text-[var(--label-2)]">
              <tr>
                <th className="px-5 py-2.5">Item</th>
                <th className="px-5 py-2.5 text-right">Sold</th>
                <th className="px-5 py-2.5 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--separator)]">
              {data.itemPerformance.map((it) => (
                <tr key={it.name}>
                  <td className="px-5 py-2.5 font-medium text-[var(--label)]">{it.name}</td>
                  <td className="px-5 py-2.5 text-right font-mono text-[var(--label-2)] tabular-nums">{it.qty_sold}</td>
                  <td className="px-5 py-2.5 text-right font-mono font-semibold text-[var(--label)] tabular-nums">{fmt(it.revenue_poisha)}</td>
                </tr>
              ))}
              {data.itemPerformance.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-5 py-6 text-center text-[var(--label-3)]">
                    No item sales yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
