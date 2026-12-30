'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Package,
  AlertTriangle,
  Plus,
  Loader2,
  Receipt,
  History,
  Check,
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';
import { StatusBadge } from '@qrdine/ui/Badge';
import { Modal } from '@qrdine/ui/Modal';
import { useLiveSync } from '@qrdine/ui/useLiveSync';

function fmtBdt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
}

interface InventoryItem {
  id: string;
  name: string;
  unit: string;
  current_stock: number | string;
  min_threshold: number | string;
  unit_cost_poisha: number | string;
  supplier_name: string | null;
  linked_menu_item_name: string | null;
  menu_availability: string | null;
}

interface MovementRow {
  id: string;
  item_name: string;
  movement_type: string;
  quantity_delta: number | string;
  reason: string;
  actor_email: string | null;
  created_at: string;
}

interface ExpenseRow {
  id: string;
  category: string;
  title: string;
  amount_poisha: number | string;
  expense_date: string;
  notes: string | null;
}

const LABEL_CLASS = 'mb-1.5 block text-[12px] font-medium text-[var(--label-2)]';
const EXPENSE_CATEGORIES = ['rent', 'payroll', 'utility', 'supplies', 'delivery', 'other'] as const;
const MOVEMENT_TYPES = ['received', 'damaged', 'wasted', 'correction'] as const;

export function InventoryExpensesTab() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [fb, setFb] = useState<{ ok?: string; err?: string }>({});
  const [busy, setBusy] = useState<string | null>(null);

  const [itemName, setItemName] = useState('');
  const [unit, setUnit] = useState('kg');
  const [currentStock, setCurrentStock] = useState('0');
  const [minThreshold, setMinThreshold] = useState('5');
  const [unitCostBdt, setUnitCostBdt] = useState('0');
  const [supplierName, setSupplierName] = useState('');

  const [adjustItem, setAdjustItem] = useState<InventoryItem | null>(null);
  const [movementType, setMovementType] = useState<(typeof MOVEMENT_TYPES)[number]>('received');
  const [quantityDelta, setQuantityDelta] = useState('1');
  const [adjustReason, setAdjustReason] = useState('');

  const [expCategory, setExpCategory] = useState<(typeof EXPENSE_CATEGORIES)[number]>('supplies');
  const [expTitle, setExpTitle] = useState('');
  const [expAmountBdt, setExpAmountBdt] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expNotes, setExpNotes] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/restaurant/inventory', { cache: 'no-store' });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setLoadErr(d.error || 'Inventory is unavailable for your role.');
        return;
      }
      const d = await res.json();
      setItems(Array.isArray(d.items) ? d.items : []);
      setMovements(Array.isArray(d.movements) ? d.movements : []);
      setExpenses(Array.isArray(d.expenses) ? d.expenses : []);
      setLoadErr('');
    } catch {
      setLoadErr('Could not load inventory. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useLiveSync({
    onSync: load,
    intervalMs: 10000,
  });

  const metrics = useMemo(() => {
    const lowStock = items.filter((i) => Number(i.current_stock) <= Number(i.min_threshold)).length;
    const stockValuePoisha = items.reduce(
      (sum, i) => sum + Number(i.current_stock) * Number(i.unit_cost_poisha),
      0
    );
    const totalExpensesPoisha = expenses.reduce((sum, e) => sum + Number(e.amount_poisha), 0);
    return { totalSkus: items.length, lowStock, stockValuePoisha, totalExpensesPoisha };
  }, [items, expenses]);

  async function createItem(e: React.FormEvent) {
    e.preventDefault();
    setFb({});
    setBusy('create_item');
    try {
      const res = await fetch('/api/restaurant/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_item',
          name: itemName,
          unit: unit.trim() || 'pcs',
          currentStock: Math.max(0, Number(currentStock) || 0),
          minThreshold: Math.max(0, Number(minThreshold) || 0),
          unitCostPoisha: Math.round(Math.max(0, Number(unitCostBdt) || 0) * 100),
          supplierName: supplierName.trim() || undefined,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFb({ err: d.error || 'Could not add inventory item.' });
        return;
      }
      setFb({ ok: `Added ${itemName.trim()} to inventory.` });
      setItemName('');
      setCurrentStock('0');
      setUnitCostBdt('0');
      setSupplierName('');
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function submitAdjustment(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustItem) return;
    setFb({});
    setBusy('adjust_stock');
    try {
      const rawDelta = Number(quantityDelta);
      const signedDelta =
        movementType === 'damaged' || movementType === 'wasted'
          ? -Math.abs(rawDelta)
          : movementType === 'received'
            ? Math.abs(rawDelta)
            : rawDelta;
      const res = await fetch('/api/restaurant/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'adjust_stock',
          inventoryItemId: adjustItem.id,
          movementType,
          quantityDelta: signedDelta,
          reason: adjustReason,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFb({ err: d.error || 'Stock adjustment failed.' });
        return;
      }
      setFb({ ok: `Updated ${adjustItem.name} (${signedDelta > 0 ? '+' : ''}${signedDelta} ${adjustItem.unit}).` });
      setAdjustItem(null);
      setAdjustReason('');
      setQuantityDelta('1');
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function addExpense(e: React.FormEvent) {
    e.preventDefault();
    setFb({});
    const amountPoisha = Math.round(Number(expAmountBdt) * 100);
    if (!Number.isFinite(amountPoisha) || amountPoisha < 1) {
      setFb({ err: 'Enter an expense amount greater than zero.' });
      return;
    }
    setBusy('add_expense');
    try {
      const res = await fetch('/api/restaurant/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_expense',
          category: expCategory,
          title: expTitle,
          amountPoisha,
          expenseDate: expDate,
          notes: expNotes.trim() || undefined,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFb({ err: d.error || 'Could not record expense.' });
        return;
      }
      setFb({ ok: `Recorded expense “${expTitle.trim()}”.` });
      setExpTitle('');
      setExpAmountBdt('');
      setExpNotes('');
      await load();
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-10 text-[14px] text-[var(--label-2)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-text)]" />
        Loading inventory & expenses…
      </div>
    );
  }

  if (loadErr) {
    return <div className="apple-card p-6 text-[14px] text-[var(--label-2)]">{loadErr}</div>;
  }

  return (
    <div className="space-y-6">
      {(fb.ok || fb.err) && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-[14px] border px-4 py-3 text-[13px] font-medium ${
            fb.err
              ? 'border-[var(--red)]/25 bg-[var(--red)]/10 text-[var(--red)]'
              : 'border-[var(--green)]/25 bg-[var(--green)]/10 text-[var(--green)]'
          }`}
        >
          {fb.err ? <AlertCircle className="h-4 w-4 shrink-0" /> : <Check className="h-4 w-4 shrink-0" />}
          {fb.err || fb.ok}
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="apple-card p-4">
          <p className="text-[12px] font-medium text-[var(--label-2)]">Total SKUs</p>
          <p className="mt-2 text-[24px] font-semibold tabular-nums text-[var(--label)]">{metrics.totalSkus}</p>
        </div>
        <div className="apple-card p-4">
          <p className="text-[12px] font-medium text-[var(--label-2)]">Low Stock Alerts</p>
          <p className={`mt-2 text-[24px] font-semibold tabular-nums ${metrics.lowStock > 0 ? 'text-[var(--red)]' : 'text-[var(--green)]'}`}>
            {metrics.lowStock}
          </p>
        </div>
        <div className="apple-card p-4">
          <p className="text-[12px] font-medium text-[var(--label-2)]">Estimated Stock Value</p>
          <p className="mt-2 text-[24px] font-semibold tabular-nums text-[var(--label)]">{fmtBdt(metrics.stockValuePoisha)}</p>
        </div>
        <div className="apple-card p-4">
          <p className="text-[12px] font-medium text-[var(--label-2)]">Recent Expenses</p>
          <p className="mt-2 text-[24px] font-semibold tabular-nums text-[var(--accent-text)]">{fmtBdt(metrics.totalExpensesPoisha)}</p>
        </div>
      </div>

      {/* Inventory Items */}
      <section className="apple-card overflow-hidden">
        <div className="flex items-center gap-2.5 border-b border-[var(--separator)] px-5 py-4">
          <Package className="h-[18px] w-[18px] text-[var(--accent-text)]" strokeWidth={1.75} />
          <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--label)]">
            Inventory Items & Stock Alerts
          </h3>
        </div>

        <form onSubmit={createItem} className="grid grid-cols-1 gap-3.5 border-b border-[var(--separator)] p-5 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <label className={LABEL_CLASS}>Item Name</label>
            <input required minLength={2} value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Basmati Rice" className="apple-field" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Unit</label>
            <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="kg / pcs / L" className="apple-field" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Opening Stock</label>
            <input type="number" step="any" min={0} value={currentStock} onChange={(e) => setCurrentStock(e.target.value)} className="apple-field tabular-nums" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Min Alert</label>
            <input type="number" step="any" min={0} value={minThreshold} onChange={(e) => setMinThreshold(e.target.value)} className="apple-field tabular-nums" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Unit Cost (৳)</label>
            <input type="number" step="any" min={0} value={unitCostBdt} onChange={(e) => setUnitCostBdt(e.target.value)} className="apple-field tabular-nums" />
          </div>
          <div className="lg:col-span-4">
            <label className={LABEL_CLASS}>Supplier (Optional)</label>
            <input value={supplierName} onChange={(e) => setSupplierName(e.target.value)} placeholder="Local Wholesale Foods" className="apple-field" />
          </div>
          <div className="flex items-end lg:col-span-2">
            <button type="submit" disabled={busy === 'create_item'} className="apple-btn-primary h-[40px] w-full">
              {busy === 'create_item' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Add Item
            </button>
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[var(--separator)] text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
              <tr>
                <th className="px-5 py-3">Item</th>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3 text-right">Stock</th>
                <th className="px-4 py-3 text-right">Min Alert</th>
                <th className="px-4 py-3 text-right">Unit Cost</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--separator)]">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center">
                    <p className="text-[14px] font-medium text-[var(--label)]">No Inventory Items</p>
                    <p className="mt-1 text-[13px] text-[var(--label-2)]">
                      Add your first ingredient or supply above to track stock levels.
                    </p>
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const low = Number(item.current_stock) <= Number(item.min_threshold);
                  return (
                    <tr key={item.id} className={low ? 'bg-[var(--red)]/5' : 'transition hover:bg-[var(--fill-2)]/35'}>
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[var(--label)]">{item.name}</p>
                        {item.linked_menu_item_name && (
                          <p className="text-[12px] text-[var(--label-2)]">Linked: {item.linked_menu_item_name}</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-[var(--label-2)]">{item.supplier_name || '—'}</td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-[var(--label)]">
                        {Number(item.current_stock)} {item.unit}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[var(--label-2)]">
                        {Number(item.min_threshold)} {item.unit}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[var(--label)]">
                        {fmtBdt(item.unit_cost_poisha)}
                      </td>
                      <td className="px-4 py-3.5">
                        {low ? (
                          <StatusBadge tone="danger">
                            <AlertTriangle className="h-3 w-3" />
                            Low Stock
                          </StatusBadge>
                        ) : (
                          <StatusBadge tone="success">Healthy</StatusBadge>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustItem(item);
                            setMovementType('received');
                            setQuantityDelta('1');
                            setAdjustReason('');
                          }}
                          className="apple-btn-secondary !min-h-[30px] !px-2.5 !text-[12px]"
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                          Adjust
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Operating Expenses */}
      <section className="apple-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Receipt className="h-[18px] w-[18px] text-[var(--accent-text)]" strokeWidth={1.75} />
            <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--label)]">
              Operating Expenses
            </h3>
          </div>
          <span className="text-[13px] font-semibold tabular-nums text-[var(--label-2)]">
            Total: {fmtBdt(metrics.totalExpensesPoisha)}
          </span>
        </div>

        <form onSubmit={addExpense} className="grid grid-cols-1 gap-3.5 border-b border-[var(--separator)] p-5 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className={LABEL_CLASS}>Category</label>
            <select value={expCategory} onChange={(e) => setExpCategory(e.target.value as (typeof EXPENSE_CATEGORIES)[number])} className="apple-field capitalize">
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c} className="capitalize">{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={LABEL_CLASS}>Title</label>
            <input required minLength={2} value={expTitle} onChange={(e) => setExpTitle(e.target.value)} placeholder="Monthly electricity" className="apple-field" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Amount (৳)</label>
            <input required type="number" step="any" min={1} value={expAmountBdt} onChange={(e) => setExpAmountBdt(e.target.value)} placeholder="12500" className="apple-field tabular-nums" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Expense Date</label>
            <input required type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} className="apple-field" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Notes (Optional)</label>
            <input value={expNotes} onChange={(e) => setExpNotes(e.target.value)} placeholder="Optional detail" className="apple-field" />
          </div>
          <div className="flex justify-end sm:col-span-2 lg:col-span-5">
            <button type="submit" disabled={busy === 'add_expense'} className="apple-btn-secondary h-[38px] !font-semibold">
              {busy === 'add_expense' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Record Expense
            </button>
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[var(--separator)] text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
              <tr>
                <th className="px-5 py-3">Date</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Notes</th>
                <th className="px-5 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--separator)]">
              {expenses.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center">
                    <p className="text-[14px] font-medium text-[var(--label)]">No Expenses Recorded</p>
                    <p className="mt-1 text-[13px] text-[var(--label-2)]">Log rent, payroll, utilities, or supply bills above.</p>
                  </td>
                </tr>
              ) : (
                expenses.map((ex) => (
                  <tr key={ex.id} className="transition hover:bg-[var(--fill-2)]/35">
                    <td className="px-5 py-3.5 font-mono tabular-nums text-[var(--label-2)]">{ex.expense_date.slice(0, 10)}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge tone="neutral"><span className="capitalize">{ex.category}</span></StatusBadge>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-[var(--label)]">{ex.title}</td>
                    <td className="px-4 py-3.5 text-[var(--label-2)]">{ex.notes || '—'}</td>
                    <td className="px-5 py-3.5 text-right font-mono font-semibold tabular-nums text-[var(--label)]">
                      {fmtBdt(ex.amount_poisha)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Stock Movements */}
      <section className="apple-card overflow-hidden">
        <div className="flex items-center gap-2.5 border-b border-[var(--separator)] px-5 py-4">
          <History className="h-[18px] w-[18px] text-[var(--accent-text)]" strokeWidth={1.75} />
          <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--label)]">
            Recent Stock Movements ({movements.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[var(--separator)] text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
              <tr>
                <th className="px-5 py-3">Item</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Delta</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-5 py-3 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--separator)]">
              {movements.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-[var(--label-2)]">
                    No stock movements logged yet.
                  </td>
                </tr>
              ) : (
                movements.map((m) => {
                  const delta = Number(m.quantity_delta);
                  return (
                    <tr key={m.id}>
                      <td className="px-5 py-3 font-semibold text-[var(--label)]">{m.item_name}</td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={m.movement_type === 'received' ? 'success' : m.movement_type === 'correction' ? 'info' : 'danger'}>
                          <span className="capitalize">{m.movement_type}</span>
                        </StatusBadge>
                      </td>
                      <td className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${delta >= 0 ? 'text-[var(--green)]' : 'text-[var(--red)]'}`}>
                        {delta > 0 ? `+${delta}` : delta}
                      </td>
                      <td className="px-4 py-3 text-[var(--label)]">{m.reason}</td>
                      <td className="px-4 py-3 text-[var(--label-2)]">{m.actor_email || 'system'}</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-[var(--label-2)]">
                        {new Date(m.created_at).toLocaleString('en-BD', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={Boolean(adjustItem)}
        onClose={() => setAdjustItem(null)}
        title={adjustItem ? `Adjust Stock — ${adjustItem.name}` : 'Adjust Stock'}
      >
        {adjustItem && (
          <form onSubmit={submitAdjustment} className="space-y-4">
            <p className="text-[13px] text-[var(--label-2)]">
              Current stock:{' '}
              <strong className="font-mono text-[var(--label)]">
                {Number(adjustItem.current_stock)} {adjustItem.unit}
              </strong>
            </p>
            <div>
              <label className={LABEL_CLASS}>Movement Type</label>
              <select
                value={movementType}
                onChange={(e) => setMovementType(e.target.value as (typeof MOVEMENT_TYPES)[number])}
                className="apple-field"
              >
                <option value="received">Received (+ stock)</option>
                <option value="damaged">Damaged (- stock)</option>
                <option value="wasted">Wasted (- stock)</option>
                <option value="correction">Correction (+/- manual delta)</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>
                Quantity Delta {movementType === 'correction' ? '(use negative to deduct)' : `(${adjustItem.unit})`}
              </label>
              <input required type="number" step="any" value={quantityDelta} onChange={(e) => setQuantityDelta(e.target.value)} className="apple-field tabular-nums" />
            </div>
            <div>
              <label className={LABEL_CLASS}>Reason</label>
              <input required minLength={3} value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} placeholder="Morning delivery, spoilage, count audit..." className="apple-field" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAdjustItem(null)} className="apple-btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={busy === 'adjust_stock'} className="apple-btn-primary">
                {busy === 'adjust_stock' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Adjustment
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
