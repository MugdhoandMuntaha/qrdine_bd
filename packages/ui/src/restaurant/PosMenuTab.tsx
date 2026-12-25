'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Plus, ShoppingBag, Image as ImageIcon, Loader2, Check, Tag, Upload, Trash2, Eye, EyeOff, X, Flame, Pencil, Search } from 'lucide-react';
import { StatusBadge, orderStatusTone } from '../Badge';
import { Modal } from '../Modal';

function fmt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
}

interface Category {
  id: string;
  name: string;
}

interface MenuItem {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  price_poisha: number;
  availability_status: string;
  preparation_minutes: number;
  image_url: string | null;
  is_published: boolean;
}

interface TableRow {
  id: string;
  table_number: string;
  display_name: string;
}

interface ImageSuggestion {
  id: string;
  title: string;
  image_url: string;
  alt_text: string;
}

export function PosOrderPanel({ onCreated }: { onCreated: () => void }) {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<TableRow[]>([]);
  const [cart, setCart] = useState<Array<{ item: MenuItem; qty: number }>>([]);
  const [tableId, setTableId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'online' | 'pay_after_meal'>('cash');
  const [markPaid, setMarkPaid] = useState(true);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    Promise.all([fetch('/api/restaurant/menu'), fetch('/api/restaurant/tables')]).then(async ([mRes, tRes]) => {
      if (mRes.ok) {
        const md = await mRes.json();
        setItems(md.items || []);
      }
      if (tRes.ok) {
        const td = await tRes.json();
        setTables(td.tables || []);
      }
      setLoading(false);
    });
  }, []);

  function addItem(item: MenuItem) {
    setCart((prev) => {
      const ex = prev.find((c) => c.item.id === item.id);
      if (ex) return prev.map((c) => (c.item.id === item.id ? { ...c, qty: c.qty + 1 } : c));
      return [...prev, { item, qty: 1 }];
    });
  }

  async function submitPosOrder(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) return;
    setErr('');
    setMsg('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/restaurant/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableId: tableId || null,
          orderSource: tableId ? 'staff_pos' : 'takeaway',
          paymentMethod,
          markCashPaidNow: paymentMethod === 'cash' && markPaid,
          customerName: customerName.trim() || undefined,
          idempotencyKey: `pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
          items: cart.map((c) => ({ menuItemId: c.item.id, quantity: c.qty })),
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setErr(d.error || 'Could not create POS order');
      } else {
        setMsg(`Created POS Ticket #${d.order.tokenNumber}`);
        setCart([]);
        setCustomerName('');
        onCreated();
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-text)]" />;

  const total = cart.reduce((s, c) => s + Number(c.item.price_poisha) * c.qty, 0);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-3 lg:col-span-7">
        <h3 className="text-sm font-bold text-[var(--label)]">Select Items for POS Ticket</h3>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {items
            .filter((i) => i.availability_status !== 'sold_out')
            .map((item) => (
              <button
                key={item.id}
                onClick={() => addItem(item)}
                className="flex items-center justify-between rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-3 text-left hover:border-[var(--accent)]/40"
              >
                <div className="min-w-0 pr-2">
                  <p className="truncate text-sm font-semibold text-[var(--label)]">{item.name}</p>
                  <p className="font-mono text-xs text-[var(--label-2)]">{fmt(item.price_poisha)}</p>
                </div>
                <Plus className="h-4 w-4 shrink-0 text-[var(--accent-text)]" />
              </button>
            ))}
        </div>
      </div>

      <form onSubmit={submitPosOrder} className="rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)] p-5 lg:col-span-5">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 text-[var(--accent-text)]" />
          <h3 className="text-sm font-bold text-[var(--label)]">New Staff POS Order</h3>
        </div>

        <div className="mt-4 space-y-2 border-y border-[var(--separator)] py-3">
          {cart.length === 0 ? (
            <p className="text-xs text-[var(--label-3)]">Tap items on the left to add them to this ticket.</p>
          ) : (
            cart.map((c) => (
              <div key={c.item.id} className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--label)]">
                  {c.qty}x {c.item.name}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono">{fmt(Number(c.item.price_poisha) * c.qty)}</span>
                  <button
                    type="button"
                    onClick={() => setCart((p) => p.filter((x) => x.item.id !== c.item.id))}
                    className="text-rose-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="mt-3 flex justify-between text-sm font-bold">
          <span>Estimated Subtotal</span>
          <span className="font-mono">{fmt(total)}</span>
        </div>

        <div className="mt-4 space-y-3">
          <select
            value={tableId}
            onChange={(e) => setTableId(e.target.value)}
            className="h-10 w-full rounded-xl border border-[var(--separator)] px-3 text-xs"
          >
            <option value="">Takeaway / Counter Order</option>
            {tables.map((t) => (
              <option key={t.id} value={t.id}>
                Table {t.table_number} ({t.display_name})
              </option>
            ))}
          </select>

          <input
            placeholder="Guest name (optional)"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className="h-10 w-full rounded-xl border border-[var(--separator)] px-3 text-xs"
          />

          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as 'cash' | 'online' | 'pay_after_meal')}
            className="h-10 w-full rounded-xl border border-[var(--separator)] px-3 text-xs"
          >
            <option value="cash">Cash</option>
            <option value="pay_after_meal">Pay After Meal</option>
            <option value="online">Online Payment</option>
          </select>

          {paymentMethod === 'cash' && (
            <label className="flex items-center gap-2 text-xs text-[var(--label)]">
              <input type="checkbox" checked={markPaid} onChange={(e) => setMarkPaid(e.target.checked)} />
              Mark cash received immediately
            </label>
          )}
        </div>

        {err && <p className="mt-3 text-xs text-rose-600">{err}</p>}
        {msg && <p className="mt-3 text-xs font-semibold text-emerald-700">{msg}</p>}

        <button
          type="submit"
          disabled={cart.length === 0 || submitting}
          className="mt-4 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[var(--accent-fill)] text-sm font-semibold text-white hover:brightness-105 disabled:opacity-50"
        >
          {submitting ? 'Creating Ticket...' : 'Create POS Order'}
        </button>
      </form>
    </div>
  );
}

export function MenuManagerPanel() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  // New Category
  const [catName, setCatName] = useState('');
  // New Item
  const [itemCatId, setItemCatId] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemPriceBdt, setItemPriceBdt] = useState('250');
  const [prepMins, setPrepMins] = useState('15');
  const [spicyLevel, setSpicyLevel] = useState(0);
  const [dietaryLabels, setDietaryLabels] = useState<string[]>([]);
  const [customDietary, setCustomDietary] = useState('');
  const [variants, setVariants] = useState<Array<{ name: string; deltaBdt: string }>>([]);
  const [addons, setAddons] = useState<Array<{ name: string; priceBdt: string }>>([]);
  const [suggestions, setSuggestions] = useState<ImageSuggestion[]>([]);
  const [selectedAsset, setSelectedAsset] = useState<ImageSuggestion | null>(null);
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCatId, setFilterCatId] = useState('all');
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPriceBdt, setEditPriceBdt] = useState('');
  const [editPrepMins, setEditPrepMins] = useState('15');
  const [editSaving, setEditSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/restaurant/menu');
    if (res.ok) {
      const d = await res.json();
      setCategories(d.categories || []);
      setItems(d.items || []);
      if (!itemCatId && d.categories?.length > 0) setItemCatId(d.categories[0].id);
    }
    setLoading(false);
  }, [itemCatId]);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  async function suggestImages(kw: string) {
    const res = await fetch(`/api/restaurant/menu?suggestImage=${encodeURIComponent(kw)}`);
    if (res.ok) {
      const d = await res.json();
      setSuggestions(d.suggestions || []);
    }
  }

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    const res = await fetch('/api/restaurant/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entity: 'category', name: catName }),
    });
    const d = await res.json();
    if (!res.ok) setErr(d.error || 'Failed to add category');
    else {
      setCatName('');
      load();
    }
  }

  async function uploadItemPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/restaurant/upload', { method: 'POST', body: fd });
      const d = await res.json();
      if (!res.ok) {
        setErr(d.error || 'Image upload failed');
      } else {
        setUploadedImageUrl(d.url);
        setSelectedAsset(null);
      }
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function createItem(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    const chosenUrl = uploadedImageUrl ?? selectedAsset?.image_url ?? null;
    const extraTags = customDietary
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const mergedDietary = Array.from(new Set([...dietaryLabels, ...extraTags]));
    const cleanVariants = variants
      .filter((v) => v.name.trim())
      .map((v) => ({
        name: v.name.trim(),
        priceDeltaPoisha: Math.round((Number(v.deltaBdt) || 0) * 100),
      }));
    const cleanAddons = addons
      .filter((a) => a.name.trim())
      .map((a) => ({
        name: a.name.trim(),
        pricePoisha: Math.max(0, Math.round((Number(a.priceBdt) || 0) * 100)),
      }));

    const res = await fetch('/api/restaurant/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entity: 'item',
        categoryId: itemCatId,
        name: itemName,
        description: itemDesc.trim() || undefined,
        pricePoisha: Math.round(Number(itemPriceBdt) * 100),
        preparationMinutes: Number(prepMins) || 15,
        spicyLevel,
        dietaryLabels: mergedDietary,
        variants: cleanVariants.length > 0 ? cleanVariants : undefined,
        addons: cleanAddons.length > 0 ? cleanAddons : undefined,
        imageUrl: chosenUrl,
        imageAssetId: uploadedImageUrl ? null : selectedAsset?.id ?? null,
        approveImage: Boolean(chosenUrl),
      }),
    });
    const d = await res.json();
    if (!res.ok) setErr(d.error || 'Failed to add item');
    else {
      setItemName('');
      setItemDesc('');
      setSpicyLevel(0);
      setDietaryLabels([]);
      setCustomDietary('');
      setVariants([]);
      setAddons([]);
      setSelectedAsset(null);
      setUploadedImageUrl(null);
      load();
    }
  }

  async function updateAvailability(itemId: string, availabilityStatus: string) {
    setErr('');
    const res = await fetch('/api/restaurant/menu', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: itemId, availabilityStatus }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setErr(d.error || 'Could not update availability');
      return;
    }
    load();
  }

  async function togglePublished(item: MenuItem) {
    setErr('');
    const res = await fetch('/api/restaurant/menu', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, isPublished: !item.is_published }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setErr(d.error || 'Could not update visibility');
      return;
    }
    load();
  }

  async function deleteMenuItem(itemId: string) {
    setErr('');
    const res = await fetch('/api/restaurant/menu', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: itemId, deleteItem: true }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setErr(d.error || 'Could not remove item');
      return;
    }
    setConfirmDeleteId(null);
    load();
  }

  function openEditModal(item: MenuItem) {
    setEditingItem(item);
    setEditName(item.name);
    setEditDesc(item.description || '');
    setEditPriceBdt(String(item.price_poisha / 100));
    setEditPrepMins(String(item.preparation_minutes));
  }

  async function saveEditedItem(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;
    setErr('');
    setEditSaving(true);
    try {
      const res = await fetch('/api/restaurant/menu', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingItem.id,
          name: editName.trim(),
          description: editDesc.trim(),
          pricePoisha: Math.max(0, Math.round(Number(editPriceBdt || 0) * 100)),
          preparationMinutes: Math.max(1, Math.min(180, Math.round(Number(editPrepMins || 15)))),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(d.error || 'Could not update item');
        return;
      }
      setEditingItem(null);
      load();
    } finally {
      setEditSaving(false);
    }
  }

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredItems = items.filter((it) => {
    if (filterCatId !== 'all' && it.category_id !== filterCatId) return false;
    if (normalizedSearch && !it.name.toLowerCase().includes(normalizedSearch) && !(it.description || '').toLowerCase().includes(normalizedSearch)) {
      return false;
    }
    return true;
  });

  if (loading) return <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-text)]" />;

  return (
    <div className="space-y-6">
      {err && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">{err}</div>}

      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={createCategory} className="rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)] p-5">
          <h3 className="text-sm font-bold text-[var(--label)]">Add Menu Category</h3>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              required
              placeholder="e.g. Chef Specials"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              className="h-10 flex-1 rounded-xl border border-[var(--separator)] px-3 text-sm"
            />
            <button
              type="submit"
              className="min-h-[40px] shrink-0 rounded-xl bg-zinc-900 px-4 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              Add Category
            </button>
          </div>
        </form>

        <form onSubmit={createItem} className="rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)] p-5">
          <h3 className="text-sm font-bold text-[var(--label)]">Add Menu Item</h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <select
              value={itemCatId}
              onChange={(e) => setItemCatId(e.target.value)}
              className="h-10 rounded-xl border border-[var(--separator)] px-3 text-xs"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Food item name"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="h-10 rounded-xl border border-[var(--separator)] px-3 text-xs"
            />
            <input
              required
              type="number"
              min="1"
              placeholder="Price (BDT)"
              value={itemPriceBdt}
              onChange={(e) => setItemPriceBdt(e.target.value)}
              className="h-10 rounded-xl border border-[var(--separator)] px-3 text-xs"
            />
            <input
              required
              type="number"
              min="1"
              placeholder="Prep mins"
              value={prepMins}
              onChange={(e) => setPrepMins(e.target.value)}
              className="h-10 rounded-xl border border-[var(--separator)] px-3 text-xs"
            />
          </div>

          <textarea
            rows={2}
            placeholder="Description (e.g. 6 pcs double-fried chicken wings glazed with smoky chili honey...)"
            value={itemDesc}
            onChange={(e) => setItemDesc(e.target.value)}
            className="mt-2 w-full rounded-xl border border-[var(--separator)] px-3 py-2 text-xs"
          />

          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <div className="flex items-center gap-2 rounded-xl border border-[var(--separator)] px-3 py-2">
              <Flame className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" />
              <span className="text-[12px] font-medium text-[var(--label-2)]">Spice</span>
              <select
                value={spicyLevel}
                onChange={(e) => setSpicyLevel(Number(e.target.value))}
                className="ml-auto bg-transparent text-xs font-medium text-[var(--label)] outline-none"
              >
                <option value={0}>None (0/3)</option>
                <option value={1}>Mild (1/3)</option>
                <option value={2}>Medium (2/3)</option>
                <option value={3}>Hot (3/3)</option>
              </select>
            </div>
            <input
              type="text"
              placeholder="Extra tags (comma-separated, e.g. spicy, chef-special)"
              value={customDietary}
              onChange={(e) => setCustomDietary(e.target.value)}
              className="h-9 rounded-xl border border-[var(--separator)] px-3 text-xs"
            />
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] font-medium text-[var(--label-2)]">Labels:</span>
            {['halal', 'veg', 'vegan', 'gluten-free'].map((tag) => {
              const active = dietaryLabels.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() =>
                    setDietaryLabels((prev) =>
                      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
                    )
                  }
                  className={`rounded-full border px-2.5 py-0.5 text-[12px] font-medium transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-fill)]/10 text-[var(--accent-text)]'
                      : 'border-[var(--separator)] text-[var(--label-2)] hover:bg-[var(--fill-2)]/55'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--separator)] p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold uppercase tracking-wide text-[var(--label-2)]">
                  Portion / Size
                </span>
                <button
                  type="button"
                  onClick={() => setVariants((prev) => [...prev, { name: '', deltaBdt: '0' }])}
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--accent-text)] hover:underline"
                >
                  <Plus className="h-3 w-3" /> Add Size
                </button>
              </div>
              {variants.length === 0 ? (
                <p className="mt-1 text-[12px] text-[var(--label-3)]">Optional (e.g. 6 pcs +৳0, 12 pcs +৳300)</p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {variants.map((v, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        placeholder="Size (e.g. 6 pcs)"
                        value={v.name}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row))
                          )
                        }
                        className="h-8 min-w-0 flex-1 rounded-lg border border-[var(--separator)] px-2 text-xs"
                      />
                      <input
                        type="number"
                        placeholder="+৳"
                        title="Extra price in BDT (0 for base size)"
                        value={v.deltaBdt}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, deltaBdt: e.target.value } : row))
                          )
                        }
                        className="h-8 w-20 rounded-lg border border-[var(--separator)] px-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded p-1 text-[var(--label-3)] hover:bg-[var(--fill-2)] hover:text-[var(--label)]"
                        title="Remove size"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[var(--separator)] p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold uppercase tracking-wide text-[var(--label-2)]">
                  Add-ons
                </span>
                <button
                  type="button"
                  onClick={() => setAddons((prev) => [...prev, { name: '', priceBdt: '40' }])}
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--accent-text)] hover:underline"
                >
                  <Plus className="h-3 w-3" /> Add Add-on
                </button>
              </div>
              {addons.length === 0 ? (
                <p className="mt-1 text-[12px] text-[var(--label-3)]">Optional (e.g. Extra Garlic Mayo ৳40)</p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {addons.map((a, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        placeholder="Add-on name"
                        value={a.name}
                        onChange={(e) =>
                          setAddons((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row))
                          )
                        }
                        className="h-8 min-w-0 flex-1 rounded-lg border border-[var(--separator)] px-2 text-xs"
                      />
                      <input
                        type="number"
                        min="0"
                        placeholder="৳"
                        title="Add-on price in BDT"
                        value={a.priceBdt}
                        onChange={(e) =>
                          setAddons((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, priceBdt: e.target.value } : row))
                          )
                        }
                        className="h-8 w-20 rounded-lg border border-[var(--separator)] px-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setAddons((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded p-1 text-[var(--label-3)] hover:bg-[var(--fill-2)] hover:text-[var(--label)]"
                        title="Remove add-on"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => suggestImages(itemName || 'biryani')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--separator)] px-2.5 py-1.5 text-xs font-medium text-[var(--label)] hover:bg-[var(--fill-2)]/55"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Suggest Image
              </button>
              <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--separator)] px-2.5 py-1.5 text-xs font-medium text-[var(--label)] hover:bg-[var(--fill-2)]/55">
                <Upload className="h-3.5 w-3.5" />
                {uploading ? 'Uploading...' : 'Upload Photo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={uploadItemPhoto}
                  disabled={uploading}
                  className="sr-only"
                />
              </label>
            </div>
            <button
              type="submit"
              className="min-h-[38px] rounded-xl bg-[var(--accent-fill)] px-4 text-xs font-semibold text-white hover:brightness-105"
            >
              Create Item
            </button>
          </div>

          {uploadedImageUrl && (
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-2 text-xs">
              <img src={uploadedImageUrl} alt="Uploaded preview" className="h-12 w-12 rounded-lg object-cover" />
              <span className="flex-1 font-medium text-emerald-900">Photo uploaded & ready to attach</span>
              <button
                type="button"
                onClick={() => setUploadedImageUrl(null)}
                className="text-rose-700 hover:underline"
              >
                Remove
              </button>
            </div>
          )}

          {suggestions.length > 0 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {suggestions.map((sg) => (
                <button
                  key={sg.id}
                  type="button"
                  onClick={() => setSelectedAsset(sg)}
                  className={`relative shrink-0 overflow-hidden rounded-xl border p-1 text-left ${
                    selectedAsset?.id === sg.id ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--separator)]'
                  }`}
                >
                  <img src={sg.image_url} alt={sg.alt_text} className="h-12 w-16 rounded-lg object-cover" />
                  <p className="mt-1 w-16 truncate text-[12px] text-[var(--label)]">{sg.title}</p>
                  {selectedAsset?.id === sg.id && (
                    <Check className="absolute right-1.5 top-1.5 h-3.5 w-3.5 rounded-full bg-[var(--accent-fill)] p-0.5 text-white" />
                  )}
                </button>
              ))}
            </div>
          )}
        </form>
      </div>

      {/* Menu List */}
      <div className="overflow-hidden rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--separator)] px-4 py-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-[var(--label)]">Menu Catalog</h3>
            <span className="rounded-full bg-[var(--fill-2)] px-2 py-0.5 font-mono text-[12px] font-semibold text-[var(--label)] tabular-nums">
              {filteredItems.length} / {items.length}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--label-3)]" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search items..."
                className="h-9 w-48 rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/55 pl-8 pr-3 text-xs text-[var(--label)] placeholder:text-[var(--label-3)] focus:border-[var(--accent)] focus:bg-[var(--bg-cell)] focus:outline-none"
              />
            </div>
            <select
              value={filterCatId}
              onChange={(e) => setFilterCatId(e.target.value)}
              aria-label="Filter by category"
              className="h-9 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-xs font-medium text-[var(--label)] focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-[var(--separator)] bg-[var(--fill-2)]/55 text-xs font-semibold uppercase text-[var(--label-2)]">
            <tr>
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Price</th>
              <th className="px-4 py-3">Availability</th>
              <th className="px-4 py-3">Menu Visibility</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--separator)]">
            {filteredItems.map((it) => {
              const cat = categories.find((c) => c.id === it.category_id);
              const isConfirming = confirmDeleteId === it.id;
              return (
                <tr key={it.id} className={!it.is_published ? 'bg-[var(--fill-2)]/55 opacity-75' : ''}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {it.image_url && (
                        <img src={it.image_url} alt={it.name} className="h-10 w-10 rounded-lg object-cover" />
                      )}
                      <div>
                        <p className="font-semibold text-[var(--label)]">{it.name}</p>
                        <p className="text-xs text-[var(--label-2)]">~{it.preparation_minutes}m prep</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--label-2)]">
                    <span className="inline-flex items-center gap-1">
                      <Tag className="h-3 w-3" />
                      {cat?.name || '—'}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold text-[var(--label)]">{fmt(it.price_poisha)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <StatusBadge tone={orderStatusTone(it.availability_status)}>
                        {it.availability_status === 'in_stock'
                          ? 'Available'
                          : it.availability_status === 'temporarily_unavailable'
                            ? 'Paused'
                            : it.availability_status.replace('_', ' ')}
                      </StatusBadge>
                      <select
                        value={it.availability_status}
                        onChange={(e) => void updateAvailability(it.id, e.target.value)}
                        aria-label={`Availability for ${it.name}`}
                        className="h-8 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2 text-xs font-medium text-[var(--label)]"
                      >
                        <option value="in_stock">Available</option>
                        <option value="low_stock">Low Stock</option>
                        <option value="temporarily_unavailable">Paused (Unavailable)</option>
                        <option value="sold_out">Sold Out</option>
                      </select>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => void togglePublished(it)}
                      className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition ${
                        it.is_published
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-[var(--separator)] bg-[var(--fill-2)] text-[var(--label-2)] hover:bg-[var(--fill)]'
                      }`}
                    >
                      {it.is_published ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      {it.is_published ? 'Active' : 'Hidden'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {isConfirming ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void deleteMenuItem(it.id)}
                          className="min-h-[32px] rounded-lg bg-rose-700 px-2.5 text-xs font-semibold text-white hover:bg-rose-800"
                        >
                          Confirm Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[32px] rounded-lg border border-[var(--separator)] px-2.5 text-xs font-semibold text-[var(--label-2)] hover:bg-[var(--fill-2)]/55"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(it)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(it.id)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {filteredItems.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-[var(--label-3)]">
                  No menu items match your current filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>

      <Modal
        open={editingItem !== null}
        onClose={() => setEditingItem(null)}
        title="Edit Menu Item"
        subtitle={editingItem?.name}
      >
        <form onSubmit={saveEditedItem} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--label-2)]">Item Name</label>
            <input
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-[var(--separator)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--label-2)]">Description</label>
            <textarea
              rows={3}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--separator)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Price (BDT)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={editPriceBdt}
                onChange={(e) => setEditPriceBdt(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[var(--separator)] px-3 font-mono text-sm tabular-nums focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Prep Time (min)</label>
              <input
                type="number"
                min="1"
                max="180"
                required
                value={editPrepMins}
                onChange={(e) => setEditPrepMins(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[var(--separator)] px-3 font-mono text-sm tabular-nums focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--separator)] pt-4">
            <button
              type="button"
              onClick={() => setEditingItem(null)}
              className="h-9 rounded-lg border border-[var(--separator)] px-4 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editSaving}
              className="h-9 rounded-lg bg-[var(--accent-fill)] px-4 text-xs font-semibold text-white hover:brightness-105 disabled:opacity-60"
            >
              {editSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
