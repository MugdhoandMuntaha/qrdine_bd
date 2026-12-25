'use client';

import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import {
  ShoppingBag,
  X,
  Plus,
  Minus,
  Loader2,
  AlertCircle,
  Bell,
  Receipt,
  UtensilsCrossed,
  Clock,
  Flame,
  Check,
  ArrowRight,
  Droplets,
  Tag,
  History,
  Search,
  MapPin,
  User,
  ChevronRight,
  Leaf,
  CreditCard,
  Banknote,
  Wallet,
} from 'lucide-react';
import { StatusBadge, orderStatusTone } from '@qrdine/ui/Badge';
import { ThemeSwitcher } from '@qrdine/ui/ThemeSwitcher';

interface Variant {
  id: string;
  name: string;
  price_delta_poisha: number;
  is_default: boolean;
}

interface Addon {
  id: string;
  name: string;
  price_poisha: number;
  max_quantity: number;
}

interface MenuItem {
  id: string;
  category_id: string;
  name: string;
  slug: string;
  description: string | null;
  price_poisha: number;
  image_url: string | null;
  availability_status: string;
  preparation_minutes: number;
  station_code: string;
  tags: string[];
  allergens: string[];
  dietary_labels: string[];
  spicy_level: number;
  variants: Variant[];
  addons: Addon[];
}

interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
}

interface RestaurantSettings {
  theme_preset: string;
  accent_color: string;
  background_color: string;
  text_color: string;
  menu_layout: string;
  tax_rate_bps: number;
  tax_inclusive: boolean;
  service_charge_bps: number;
  allow_cash_payment: boolean;
  allow_online_payment: boolean;
  allow_pay_after_meal: boolean;
  default_prep_minutes: number;
}

interface RestaurantInfo {
  id: string;
  slug: string;
  name: string;
  address: string | null;
  city: string | null;
  phone: string | null;
  onboarding_status: string;
  operational_status: string;
  pause_reason: string | null;
  busy_extra_prep_minutes: number;
  orderingEnabled: boolean;
  logo_url?: string | null;
  banner_url?: string | null;
}

interface ActiveCoupon {
  code: string;
  title: string;
  discount_type: string;
  discount_value: number;
  min_order_poisha: number;
}

interface CartItem {
  key: string;
  item: MenuItem;
  variant?: Variant;
  addons: Addon[];
  quantity: number;
  note?: string;
}

function fmt(poisha: number) {
  return '৳' + (poisha / 100).toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function makeCartKey(itemId: string, variantId?: string, addonIds?: string[]) {
  return [itemId, variantId ?? '', ...(addonIds ?? []).slice().sort()].join('|');
}

function getUnitPrice(item: MenuItem, variant?: Variant, addons: Addon[] = []) {
  return item.price_poisha + (variant?.price_delta_poisha ?? 0) + addons.reduce((s, a) => s + a.price_poisha, 0);
}

function calcCartSubtotal(cart: CartItem[]) {
  return cart.reduce((sum, ci) => sum + getUnitPrice(ci.item, ci.variant, ci.addons) * ci.quantity, 0);
}

function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/* Reusable iOS Bottom Sheet */
function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[26px] border border-[var(--separator)] bg-[var(--bg-cell)] shadow-2xl sm:max-w-[480px] sm:rounded-[26px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-2.5 sm:hidden">
          <div className="mx-auto h-[5px] w-9 rounded-full bg-[var(--label-4)]" />
        </div>

        {(title || subtitle) && (
          <div className="flex items-start justify-between gap-3 border-b border-[var(--separator)] px-5 pb-3.5 pt-3">
            <div className="min-w-0">
              {title && (
                <h2 className="truncate text-[18px] font-semibold tracking-[-0.015em] text-[var(--label)]">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="mt-0.5 truncate text-[13px] text-[var(--label-2)]">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--fill-2)] text-[var(--label-2)] transition hover:bg-[var(--fill)] hover:text-[var(--label)]"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

/* Item Detail Sheet */
function ItemDetailSheet({
  item,
  orderingEnabled,
  onClose,
  onAdd,
}: {
  item: MenuItem;
  orderingEnabled: boolean;
  onClose: () => void;
  onAdd: (item: MenuItem, variant?: Variant, addons?: Addon[], note?: string) => void;
}) {
  const defaultVariant = item.variants.find((v) => v.is_default) ?? item.variants[0];
  const [selectedVariant, setSelectedVariant] = useState<Variant | undefined>(defaultVariant);
  const [selectedAddons, setSelectedAddons] = useState<Addon[]>([]);
  const [note, setNote] = useState('');

  const unitPrice = getUnitPrice(item, selectedVariant, selectedAddons);
  const isSoldOut = item.availability_status === 'sold_out' || item.availability_status === 'temporarily_unavailable';

  function toggleAddon(addon: Addon) {
    setSelectedAddons((prev) =>
      prev.some((a) => a.id === addon.id) ? prev.filter((a) => a.id !== addon.id) : [...prev, addon]
    );
  }

  return (
    <BottomSheet open onClose={onClose}>
      <div className="relative">
        {item.image_url && (
          <div className="h-52 w-full overflow-hidden bg-[var(--fill-2)]">
            <img src={item.image_url} alt={item.name} className="h-full w-full object-cover" />
          </div>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          data-refract={item.image_url ? '0.85' : undefined}
          className={
            item.image_url
              ? 'apple-glass-clear apple-glass-dim absolute right-3.5 top-3.5 flex h-9 w-9 items-center justify-center rounded-full border text-white'
              : 'apple-glass absolute right-3.5 top-3.5 flex h-9 w-9 items-center justify-center rounded-full border text-[var(--label)] shadow-sm'
          }
        >
          <X className="h-4 w-4" strokeWidth={2} />
        </button>
      </div>

      <div className="space-y-5 p-5">
        <div>
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-[21px] font-semibold leading-tight tracking-[-0.02em] text-[var(--label)]">
              {item.name}
            </h2>
            <span className="shrink-0 font-mono text-[18px] font-semibold tabular-nums text-[var(--label)]">
              {fmt(item.price_poisha)}
            </span>
          </div>
          {item.description && (
            <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--label-2)]">{item.description}</p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] text-[var(--label-2)]">
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--fill-2)] px-2.5 py-0.5 font-medium">
              <Clock className="h-3 w-3" />
              ~{item.preparation_minutes} min
            </span>
            {item.spicy_level > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--red)]/10 px-2.5 py-0.5 font-medium text-[var(--red)]">
                <Flame className="h-3 w-3" />
                Spice {item.spicy_level}
              </span>
            )}
            {item.dietary_labels?.map((label) => (
              <span key={label} className="inline-flex items-center gap-1 rounded-full bg-[var(--green)]/10 px-2.5 py-0.5 font-medium text-[var(--green)]">
                <Leaf className="h-3 w-3" />
                {label}
              </span>
            ))}
          </div>
          {item.allergens?.length > 0 && (
            <p className="mt-2.5 text-[12px] text-[var(--label-2)]">
              Allergens: <span className="text-[var(--label)]">{item.allergens.join(', ')}</span>
            </p>
          )}
        </div>

        {/* Variants */}
        {item.variants.length > 0 && (
          <div className="space-y-2">
            <p className="text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
              Choose Option
            </p>
            <div className="divide-y divide-[var(--separator)] overflow-hidden rounded-[14px] border border-[var(--separator)]">
              {item.variants.map((v) => {
                const active = selectedVariant?.id === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariant(v)}
                    className={`flex min-h-[48px] w-full items-center justify-between px-4 py-2.5 text-left text-[14px] transition ${
                      active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--fill-2)]/40'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-fill)] text-white'
                            : 'border-[var(--separator)]'
                        }`}
                      >
                        {active && <Check className="h-3 w-3" strokeWidth={2.5} />}
                      </span>
                      <span className="font-medium text-[var(--label)]">{v.name}</span>
                    </div>
                    <span className="font-mono text-[13px] tabular-nums text-[var(--label-2)]">
                      {v.price_delta_poisha === 0
                        ? 'Included'
                        : `${v.price_delta_poisha > 0 ? '+' : ''}${fmt(v.price_delta_poisha)}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Add-ons */}
        {item.addons.length > 0 && (
          <div className="space-y-2">
            <p className="text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
              Add-Ons
            </p>
            <div className="divide-y divide-[var(--separator)] overflow-hidden rounded-[14px] border border-[var(--separator)]">
              {item.addons.map((a) => {
                const active = selectedAddons.some((sa) => sa.id === a.id);
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => toggleAddon(a)}
                    className={`flex min-h-[48px] w-full items-center justify-between px-4 py-2.5 text-left text-[14px] transition ${
                      active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--fill-2)]/40'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-[6px] border ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-fill)] text-white'
                            : 'border-[var(--separator)]'
                        }`}
                      >
                        {active && <Check className="h-3 w-3" strokeWidth={2.5} />}
                      </span>
                      <span className="font-medium text-[var(--label)]">{a.name}</span>
                    </div>
                    <span className="font-mono text-[13px] tabular-nums text-[var(--label-2)]">
                      +{fmt(a.price_poisha)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Special instructions */}
        <div>
          <label className="mb-1.5 block text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
            Kitchen Note (Optional)
          </label>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={240}
            placeholder="Less spicy, no onions, extra sauce…"
            className="apple-field !min-h-[44px]"
          />
        </div>
      </div>

      {/* Sticky Add Button */}
      <div className="sticky bottom-0 border-t border-[var(--separator)] bg-[var(--bg-cell)] px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3">
        <button
          type="button"
          disabled={!orderingEnabled || isSoldOut}
          onClick={() => {
            onAdd(item, selectedVariant, selectedAddons, note.trim() || undefined);
            onClose();
          }}
          className="apple-btn-primary !min-h-[48px] w-full !rounded-[14px] !text-[15px]"
        >
          {isSoldOut ? 'Currently Sold Out' : !orderingEnabled ? 'Ordering Paused' : (
            <>
              Add to Bag · <span className="font-mono tabular-nums">{fmt(unitPrice)}</span>
            </>
          )}
        </button>
      </div>
    </BottomSheet>
  );
}

/* Checkout Sheet */
function CheckoutSheet({
  restaurant,
  settings,
  cart,
  activeCoupons,
  tableId,
  tableNumber,
  initialCustomerName,
  initialCustomerPhone,
  onClose,
  onUpdateQty,
  onPlaced,
}: {
  restaurant: RestaurantInfo;
  settings: RestaurantSettings;
  cart: CartItem[];
  activeCoupons: ActiveCoupon[];
  tableId: string | null;
  tableNumber: string | null;
  initialCustomerName?: string;
  initialCustomerPhone?: string;
  onClose: () => void;
  onUpdateQty: (key: string, delta: number) => void;
  onPlaced: (token: string, gatewayUrl?: string) => void;
}) {
  const defaultMethod: 'cash' | 'online' | 'pay_after_meal' =
    settings.allow_cash_payment
      ? 'cash'
      : settings.allow_pay_after_meal
        ? 'pay_after_meal'
        : 'online';

  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'online' | 'pay_after_meal'>(defaultMethod);
  const [customerName, setCustomerName] = useState(initialCustomerName || '');
  const [customerPhone, setCustomerPhone] = useState(initialCustomerPhone || '');
  const [notes, setNotes] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const idempotencyRef = useRef(makeIdempotencyKey());

  const subtotal = calcCartSubtotal(cart);
  const estTax = settings.tax_inclusive ? 0 : Math.round((subtotal * settings.tax_rate_bps) / 10000);
  const estService = Math.round((subtotal * settings.service_charge_bps) / 10000);
  const estTotal = subtotal + estTax + estService;

  const paymentOptions: Array<{
    value: 'cash' | 'online' | 'pay_after_meal';
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    enabled: boolean;
  }> = [
    { value: 'cash', label: 'Cash at Counter', desc: 'Pay when you pick up or order', icon: Banknote, enabled: settings.allow_cash_payment },
    { value: 'pay_after_meal', label: 'Pay After Meal', desc: 'Settle at table or counter later', icon: Wallet, enabled: settings.allow_pay_after_meal },
    { value: 'online', label: 'Online Payment', desc: 'Cards, bKash, Nagad via SSLCommerz', icon: CreditCard, enabled: settings.allow_online_payment },
  ];

  async function submitOrder(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) return;
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/public/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          tableId: tableId || null,
          orderSource: tableId ? 'table_qr' : 'counter_qr',
          paymentMethod,
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
          notes: notes.trim() || undefined,
          couponCode: couponCode.trim() || undefined,
          idempotencyKey: idempotencyRef.current,
          items: cart.map((ci) => ({
            menuItemId: ci.item.id,
            variantId: ci.variant?.id ?? null,
            addonIds: ci.addons.map((a) => a.id),
            quantity: ci.quantity,
            specialInstructions: ci.note?.trim() || undefined,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not place order. Please review your bag and retry.');
        setLoading(false);
        return;
      }
      onPlaced(data.order.orderAccessToken, data.gateway?.gatewayUrl);
    } catch {
      setError('Connection issue while placing your order. Your bag is safe — please retry.');
      setLoading(false);
    }
  }

  return (
    <BottomSheet
      open
      onClose={onClose}
      title="Your Bag"
      subtitle={`${tableNumber ? `Table ${tableNumber}` : 'Counter / Takeaway'} · ${restaurant.name}`}
    >
      <form onSubmit={submitOrder} className="space-y-5 p-5">
        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-[12px] border border-[var(--red)]/25 bg-[var(--red)]/10 p-3 text-[13px] text-[var(--red)]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Cart Items */}
        {cart.length === 0 ? (
          <p className="py-6 text-center text-[14px] text-[var(--label-2)]">Your bag is empty.</p>
        ) : (
          <div className="divide-y divide-[var(--separator)] overflow-hidden rounded-[14px] border border-[var(--separator)]">
            {cart.map((ci) => {
              const unit = getUnitPrice(ci.item, ci.variant, ci.addons);
              return (
                <div key={ci.key} className="flex items-center justify-between gap-3 px-3.5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-[var(--label)]">{ci.item.name}</p>
                    {(ci.variant || ci.addons.length > 0) && (
                      <p className="truncate text-[12px] text-[var(--label-2)]">
                        {[ci.variant?.name, ...ci.addons.map((a) => a.name)].filter(Boolean).join(', ')}
                      </p>
                    )}
                    <p className="mt-0.5 font-mono text-[13px] tabular-nums text-[var(--label-2)]">
                      {fmt(unit * ci.quantity)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 rounded-full bg-[var(--fill-2)] p-1">
                    <button
                      type="button"
                      aria-label={`Decrease ${ci.item.name}`}
                      onClick={() => onUpdateQty(ci.key, -1)}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--bg-cell)] text-[var(--label)] shadow-xs"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[22px] text-center font-mono text-[13px] font-semibold tabular-nums text-[var(--label)]">
                      {ci.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase ${ci.item.name}`}
                      onClick={() => onUpdateQty(ci.key, 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--bg-cell)] text-[var(--label)] shadow-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Coupon */}
        <div className="space-y-2">
          <label className="block text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
            Promo Code
          </label>
          <input
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
            placeholder="Enter code (optional)"
            className="apple-field !min-h-[42px] font-mono uppercase"
          />
          {activeCoupons.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {activeCoupons.map((cp) => (
                <button
                  key={cp.code}
                  type="button"
                  onClick={() => setCouponCode(cp.code)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] font-medium transition ${
                    couponCode === cp.code
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--separator)] bg-[var(--fill-2)]/50 text-[var(--label-2)]'
                  }`}
                >
                  <Tag className="h-3 w-3" />
                  {cp.code}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Payment Method */}
        <div className="space-y-2">
          <p className="text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
            Payment Method
          </p>
          <div className="divide-y divide-[var(--separator)] overflow-hidden rounded-[14px] border border-[var(--separator)]">
            {paymentOptions.filter((o) => o.enabled).map((opt) => {
              const Icon = opt.icon;
              const active = paymentMethod === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPaymentMethod(opt.value)}
                  className={`flex min-h-[54px] w-full items-center justify-between px-4 py-2.5 text-left transition ${
                    active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--fill-2)]/40'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`h-[18px] w-[18px] ${active ? 'text-[var(--accent-text)]' : 'text-[var(--label-2)]'}`} strokeWidth={1.75} />
                    <div>
                      <p className="text-[14px] font-medium text-[var(--label)]">{opt.label}</p>
                      <p className="text-[12px] text-[var(--label-2)]">{opt.desc}</p>
                    </div>
                  </div>
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-fill)] text-white'
                        : 'border-[var(--separator)]'
                    }`}
                  >
                    {active && <Check className="h-3 w-3" strokeWidth={2.5} />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Guest Details */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Your name (optional)"
            className="apple-field !min-h-[42px]"
          />
          <input
            type="tel"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder="Phone (optional)"
            className="apple-field !min-h-[42px]"
          />
        </div>
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Order note for kitchen (optional)"
          className="apple-field !min-h-[42px]"
        />

        {/* Bill Summary */}
        <div className="space-y-1.5 rounded-[14px] bg-[var(--fill-2)]/60 p-4 text-[13px]">
          <div className="flex justify-between text-[var(--label-2)]">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums">{fmt(subtotal)}</span>
          </div>
          {estTax > 0 && (
            <div className="flex justify-between text-[var(--label-2)]">
              <span>VAT ({(settings.tax_rate_bps / 100).toFixed(1)}%)</span>
              <span className="font-mono tabular-nums">{fmt(estTax)}</span>
            </div>
          )}
          {estService > 0 && (
            <div className="flex justify-between text-[var(--label-2)]">
              <span>Service Charge ({(settings.service_charge_bps / 100).toFixed(1)}%)</span>
              <span className="font-mono tabular-nums">{fmt(estService)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-[var(--separator)] pt-2 text-[15px] font-semibold text-[var(--label)]">
            <span>Estimated Total</span>
            <span className="font-mono tabular-nums">{fmt(estTotal)}</span>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading || cart.length === 0}
          className="apple-btn-primary !min-h-[48px] w-full !rounded-[14px] !text-[15px]"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Placing Order…
            </>
          ) : (
            <>
              Place Order · <span className="font-mono tabular-nums">{fmt(estTotal)}</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>
    </BottomSheet>
  );
}

export default function RestaurantMenuPage() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const slug = params.slug;
  const tableId = searchParams.get('tableId');
  const tableNumber = searchParams.get('tableNumber');

  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null);
  const [settings, setSettings] = useState<RestaurantSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [activeCoupons, setActiveCoupons] = useState<ActiveCoupon[]>([]);
  const [recentTokens, setRecentTokens] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeCategory, setActiveCategory] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [serviceSheetOpen, setServiceSheetOpen] = useState(false);
  const [ordersSheetOpen, setOrdersSheetOpen] = useState(false);
  const [serviceFeedback, setServiceFeedback] = useState('');
  const [serviceBusy, setServiceBusy] = useState<string | null>(null);
  const [signedInUser, setSignedInUser] = useState<{ fullName?: string; phone?: string; email?: string } | null>(null);

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.authenticated && d.user) {
          setSignedInUser({
            fullName: d.user.fullName || undefined,
            phone: d.user.phone || undefined,
            email: d.user.email || undefined,
          });
        }
      })
      .catch(() => {
        // Guest browsing is fine
      });
  }, []);

  useEffect(() => {
    if (!slug) return;
    const tokenTimer = setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(`qrdine_tokens_${slug}`) || '[]');
        if (Array.isArray(saved)) setRecentTokens(saved);
      } catch {
        // ignore
      }
    }, 0);

    fetch(`/api/public/restaurants/${encodeURIComponent(slug)}/menu`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) {
          setError(data.reason || data.error || 'Menu unavailable');
          return;
        }
        setRestaurant(data.restaurant);
        setSettings(data.settings);
        setCategories(data.categories || []);
        setItems(data.items || []);
        setActiveCoupons(data.activeCoupons || []);
        if (data.categories?.length > 0) setActiveCategory(data.categories[0].id);
        try {
          localStorage.setItem(
            'qrdine_last_restaurant',
            JSON.stringify({
              slug: data.restaurant.slug,
              name: data.restaurant.name,
              tableId: tableId || null,
              tableNumber: tableNumber || null,
            })
          );
        } catch {
          // ignore
        }
      })
      .catch(() => setError('Could not load the menu. Check your connection and try again.'))
      .finally(() => setLoading(false));

    return () => clearTimeout(tokenTimer);
  }, [slug]);

  const addToCart = useCallback((item: MenuItem, variant?: Variant, addons: Addon[] = [], note?: string) => {
    const key = makeCartKey(item.id, variant?.id, addons.map((a) => a.id));
    setCart((prev) => {
      const existing = prev.find((ci) => ci.key === key);
      if (existing) {
        return prev.map((ci) => (ci.key === key ? { ...ci, quantity: ci.quantity + 1 } : ci));
      }
      return [...prev, { key, item, variant, addons, quantity: 1, note }];
    });
  }, []);

  const updateQty = useCallback((key: string, delta: number) => {
    setCart((prev) =>
      prev.map((ci) => (ci.key === key ? { ...ci, quantity: ci.quantity + delta } : ci)).filter((ci) => ci.quantity > 0)
    );
  }, []);

  function getItemQty(itemId: string) {
    return cart.filter((ci) => ci.item.id === itemId).reduce((s, ci) => s + ci.quantity, 0);
  }

  function handleOrderPlaced(orderAccessToken: string, gatewayUrl?: string) {
    try {
      const next = [orderAccessToken, ...recentTokens.filter((t) => t !== orderAccessToken)].slice(0, 8);
      localStorage.setItem(`qrdine_tokens_${slug}`, JSON.stringify(next));
      setRecentTokens(next);
    } catch {
      // ignore
    }
    setCart([]);
    setCheckoutOpen(false);
    if (gatewayUrl) {
      window.location.href = gatewayUrl;
    } else {
      router.push(`/track/${encodeURIComponent(orderAccessToken)}`);
    }
  }

  async function sendServiceRequest(requestType: 'call_waiter' | 'water' | 'bill') {
    if (!restaurant?.id || !tableId) return;
    setServiceBusy(requestType);
    setServiceFeedback('');
    try {
      const res = await fetch('/api/public/service-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ restaurantId: restaurant.id, tableId, requestType }),
      });
      if (res.ok) {
        const labels = {
          call_waiter: 'Waiter is on the way',
          water: 'Water requested',
          bill: 'Bill requested',
        };
        setServiceFeedback(labels[requestType]);
        setTimeout(() => setServiceFeedback(''), 3500);
      } else {
        setServiceFeedback('Could not send request. Please try again.');
      }
    } catch {
      setServiceFeedback('Connection error. Please try again.');
    } finally {
      setServiceBusy(null);
    }
  }

  const totalBagCount = useMemo(() => cart.reduce((s, ci) => s + ci.quantity, 0), [cart]);
  const totalBagSubtotal = useMemo(() => calcCartSubtotal(cart), [cart]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        (i.description || '').toLowerCase().includes(q) ||
        (i.dietary_labels || []).some((d) => d.toLowerCase().includes(q))
    );
  }, [items, searchQuery]);

  const visibleCategories = useMemo(() => {
    if (!searchQuery.trim()) return categories;
    return categories.filter((c) => filteredItems.some((i) => i.category_id === c.id));
  }, [categories, filteredItems, searchQuery]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-grouped)]">
        <Loader2 className="h-7 w-7 animate-spin text-[var(--accent-text)]" />
      </div>
    );
  }

  if (error || !restaurant || !settings) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-grouped)] px-5">
        <div className="apple-card w-full max-w-sm rounded-[24px] p-7 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-[var(--red)]" />
          <h1 className="mt-3 text-[18px] font-semibold text-[var(--label)]">Menu Unavailable</h1>
          <p className="mt-1.5 text-[14px] text-[var(--label-2)]">{error || 'This restaurant menu could not be loaded.'}</p>
          <Link href="/" className="apple-btn-primary mt-5 !min-h-[44px] w-full">
            Browse Restaurants
          </Link>
        </div>
      </div>
    );
  }

  const orderingEnabled = restaurant.orderingEnabled;
  const estPrep = (settings.default_prep_minutes || 15) + (restaurant.operational_status === 'busy' ? restaurant.busy_extra_prep_minutes || 0 : 0);

  return (
    <div className="min-h-screen pb-36 text-[var(--label)]">
      {/* Liquid Glass Sticky App Header */}
      <header data-refract="0.55" className="apple-glass apple-glass-text sticky top-0 z-30 border-b">
        <div className="mx-auto flex h-[56px] max-w-[680px] items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            {restaurant.logo_url ? (
              <img
                src={restaurant.logo_url}
                alt={restaurant.name}
                className="h-8 w-8 shrink-0 rounded-[9px] border border-[var(--separator)] object-cover"
              />
            ) : (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[var(--accent-fill)] text-[14px] font-semibold text-white">
                {restaurant.name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold leading-tight tracking-[-0.01em] text-[var(--label)]">
                {restaurant.name}
              </p>
              <div className="flex items-center gap-1.5 text-[12px] text-[var(--label-2)]">
                <span className="truncate">{tableNumber ? `Table ${tableNumber}` : 'Counter Menu'}</span>
                <span>·</span>
                <span className="capitalize">{restaurant.operational_status}</span>
              </div>
            </div>
          </div>

          <ThemeSwitcher />
        </div>
      </header>
      <div className="apple-scroll-edge" aria-hidden="true" />

      <main className="mx-auto max-w-[680px] space-y-4 px-4 pt-4">
        {/* Optional Clean Banner */}
        {restaurant.banner_url && (
          <div className="h-36 w-full overflow-hidden rounded-[20px] border border-[var(--separator)] bg-[var(--fill-2)] sm:h-44">
            <img src={restaurant.banner_url} alt={restaurant.name} className="h-full w-full object-cover" />
          </div>
        )}

        {/* Minimal Meta & Status */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--label-2)]">
            <StatusBadge tone={orderStatusTone(restaurant.operational_status)}>
              <span className="capitalize">{restaurant.operational_status}</span>
            </StatusBadge>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              ~{estPrep} min
            </span>
            {(restaurant.city || restaurant.address) && (
              <span className="inline-flex items-center gap-1 truncate">
                <MapPin className="h-3.5 w-3.5" />
                {restaurant.city || restaurant.address}
              </span>
            )}
          </div>
        </div>

        {/* Paused notice */}
        {!orderingEnabled && (
          <div className="rounded-[14px] border border-[var(--orange)]/30 bg-[var(--orange)]/10 px-4 py-3 text-[13px] text-[var(--label)]">
            {restaurant.pause_reason || 'Ordering is temporarily paused. You can still browse the menu.'}
          </div>
        )}

        {/* Active Offers Strip */}
        {activeCoupons.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {activeCoupons.map((cp) => (
              <div
                key={cp.code}
                className="flex shrink-0 items-center gap-2 rounded-full border border-[var(--accent)]/25 bg-[var(--accent-soft)] px-3 py-1.5 text-[12px] font-medium text-[var(--accent-text)]"
              >
                <Tag className="h-3.5 w-3.5 shrink-0" />
                <span className="font-mono font-semibold">{cp.code}</span>
                <span className="text-[var(--label-2)]">
                  {cp.discount_type === 'percentage' ? `${cp.discount_value}% off` : `${fmt(cp.discount_value)} off`}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* iOS Search Field */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[var(--label-2)]" strokeWidth={1.75} />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search dishes, drinks, or dietary…"
            aria-label="Search menu"
            className="apple-field !min-h-[42px] !rounded-[12px] pl-10 pr-9"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--fill)] text-[var(--label-2)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Sticky Category Pills */}
        {visibleCategories.length > 1 && (
          <div className="-mx-4 overflow-x-auto px-4 pb-1">
            <div className="flex gap-2">
              {visibleCategories.map((cat) => {
                const active = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setActiveCategory(cat.id);
                      document.getElementById(`cat-${cat.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className={`min-h-[36px] shrink-0 rounded-full px-4 text-[13px] font-medium transition ${
                      active
                        ? 'bg-[var(--accent-fill)] font-semibold text-white'
                        : 'bg-[var(--fill-2)] text-[var(--label)] hover:bg-[var(--fill)]'
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Service Confirmation Toast */}
        {serviceFeedback && (
          <div role="status" className="flex items-center gap-2 rounded-[14px] border border-[var(--green)]/25 bg-[var(--green)]/12 px-4 py-2.5 text-[13px] font-medium text-[var(--green)]">
            <Check className="h-4 w-4 shrink-0" />
            {serviceFeedback}
          </div>
        )}

        {/* Menu Sections */}
        {visibleCategories.length === 0 ? (
          <div className="apple-card px-5 py-12 text-center">
            <UtensilsCrossed className="mx-auto h-7 w-7 text-[var(--label-3)]" strokeWidth={1.5} />
            <p className="mt-2.5 text-[15px] font-semibold text-[var(--label)]">No Dishes Found</p>
            <p className="mt-1 text-[13px] text-[var(--label-2)]">
              Try a different search term or clear your filter.
            </p>
          </div>
        ) : (
          <div className="space-y-7 pt-1">
            {visibleCategories.map((cat) => {
              const catItems = filteredItems.filter((i) => i.category_id === cat.id);
              if (catItems.length === 0) return null;
              return (
                <section key={cat.id} id={`cat-${cat.id}`} className="scroll-mt-[72px] space-y-2.5">
                  <div className="px-1">
                    <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--label)]">
                      {cat.name}
                    </h2>
                    {cat.description && (
                      <p className="mt-0.5 text-[13px] text-[var(--label-2)]">{cat.description}</p>
                    )}
                  </div>

                  <div className="apple-card divide-y divide-[var(--separator)] overflow-hidden">
                    {catItems.map((item) => {
                      const soldOut = item.availability_status === 'sold_out' || item.availability_status === 'temporarily_unavailable';
                      const qty = getItemQty(item.id);
                      const hasOptions = item.variants.length > 0 || item.addons.length > 0;
                      return (
                        <div
                          key={item.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedItem(item)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedItem(item);
                            }
                          }}
                          className={`flex min-h-[100px] cursor-pointer items-center gap-3.5 p-3.5 transition hover:bg-[var(--fill-2)]/35 active:bg-[var(--fill-2)]/60 ${
                            soldOut ? 'opacity-60' : ''
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-[16px] font-semibold leading-snug tracking-[-0.01em] text-[var(--label)]">
                              {item.name}
                            </p>
                            {item.description && (
                              <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-[var(--label-2)]">
                                {item.description}
                              </p>
                            )}
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <span className="font-mono text-[15px] font-semibold tabular-nums text-[var(--label)]">
                                {fmt(item.price_poisha)}
                              </span>
                              {item.spicy_level > 0 && (
                                <span className="inline-flex items-center gap-0.5 text-[12px] font-medium text-[var(--red)]">
                                  <Flame className="h-3 w-3" />
                                  {item.spicy_level}
                                </span>
                              )}
                              {soldOut && (
                                <StatusBadge tone="danger" className="!px-2 !py-0">Sold Out</StatusBadge>
                              )}
                              {!soldOut && item.availability_status === 'low_stock' && (
                                <StatusBadge tone="warning" className="!px-2 !py-0">Low Stock</StatusBadge>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-2">
                            {item.image_url && (
                              <img
                                src={item.image_url}
                                alt={item.name}
                                className="h-[78px] w-[78px] rounded-[14px] border border-[var(--separator)] bg-[var(--fill-2)] object-cover"
                              />
                            )}
                            {!soldOut && orderingEnabled && (
                              <div onClick={(e) => e.stopPropagation()}>
                                {qty > 0 && !hasOptions ? (
                                  <div className="flex items-center gap-1 rounded-full bg-[var(--accent-fill)] p-0.5 text-white">
                                    <button
                                      type="button"
                                      aria-label={`Remove one ${item.name}`}
                                      onClick={() => updateQty(makeCartKey(item.id), -1)}
                                      className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/20"
                                    >
                                      <Minus className="h-3.5 w-3.5" />
                                    </button>
                                    <span className="min-w-[18px] text-center font-mono text-[13px] font-semibold tabular-nums">
                                      {qty}
                                    </span>
                                    <button
                                      type="button"
                                      aria-label={`Add one ${item.name}`}
                                      onClick={() => addToCart(item)}
                                      className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/20"
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (hasOptions) setSelectedItem(item);
                                      else addToCart(item);
                                    }}
                                    className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[var(--accent-soft)] px-3 text-[13px] font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-fill)] hover:text-white"
                                  >
                                    <Plus className="h-3.5 w-3.5" strokeWidth={2.25} />
                                    {qty > 0 ? `Add (${qty})` : 'Add'}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>

      {/* Floating Bag Bar (above Bottom Tab Bar) */}
      {totalBagCount > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-30 flex justify-center px-4">
          <button
            type="button"
            onClick={() => setCheckoutOpen(true)}
            className="flex min-h-[52px] w-full max-w-[420px] items-center justify-between rounded-full bg-[var(--accent-fill)] px-5 text-white shadow-xl transition hover:brightness-105 active:scale-[0.99]"
          >
            <span className="inline-flex items-center gap-2.5 text-[15px] font-semibold">
              <span className="flex h-6 min-w-[24px] items-center justify-center rounded-full bg-white/20 px-1.5 font-mono text-[12px] font-bold tabular-nums">
                {totalBagCount}
              </span>
              View Bag
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono text-[15px] font-semibold tabular-nums">
              {fmt(totalBagSubtotal)}
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>
        </div>
      )}

      {/* Floating Liquid Glass Bottom Tab Bar (iOS style) */}
      <nav
        aria-label="Customer Navigation"
        data-refract="0.9"
        className="apple-glass apple-glass-text fixed inset-x-0 bottom-[calc(10px+env(safe-area-inset-bottom))] z-30 mx-auto flex min-h-[58px] w-[min(92vw,390px)] items-center justify-around rounded-[28px] border px-2 shadow-lg"
      >
        <button
          type="button"
          onClick={() => {
            setServiceSheetOpen(false);
            setOrdersSheetOpen(false);
          }}
          className={`flex min-h-[44px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-3 text-[11px] font-medium transition ${
            !serviceSheetOpen && !ordersSheetOpen ? 'text-[var(--accent-text)] font-semibold' : 'text-[var(--label-2)]'
          }`}
        >
          <UtensilsCrossed className="h-[19px] w-[19px]" strokeWidth={1.85} />
          Menu
        </button>

        <button
          type="button"
          onClick={() => setServiceSheetOpen(true)}
          className={`flex min-h-[44px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-3 text-[11px] font-medium transition ${
            serviceSheetOpen ? 'text-[var(--accent-text)] font-semibold' : 'text-[var(--label-2)]'
          }`}
        >
          <Bell className="h-[19px] w-[19px]" strokeWidth={1.85} />
          Service
        </button>

        <button
          type="button"
          onClick={() => setOrdersSheetOpen(true)}
          className={`relative flex min-h-[44px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-3 text-[11px] font-medium transition ${
            ordersSheetOpen ? 'text-[var(--accent-text)] font-semibold' : 'text-[var(--label-2)]'
          }`}
        >
          <History className="h-[19px] w-[19px]" strokeWidth={1.85} />
          Orders
          {recentTokens.length > 0 && (
            <span className="absolute right-2.5 top-1.5 h-2 w-2 rounded-full bg-[var(--accent)]" />
          )}
        </button>

        <Link
          href="/customer/orders"
          className="flex min-h-[44px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-3 text-[11px] font-medium text-[var(--label-2)] transition hover:text-[var(--label)]"
        >
          <User className="h-[19px] w-[19px]" strokeWidth={1.85} />
          Account
        </Link>
      </nav>

      {/* Item Detail Sheet */}
      {selectedItem && (
        <ItemDetailSheet
          item={selectedItem}
          orderingEnabled={orderingEnabled}
          onClose={() => setSelectedItem(null)}
          onAdd={addToCart}
        />
      )}

      {/* Bag & Checkout Sheet */}
      {checkoutOpen && (
        <CheckoutSheet
          restaurant={restaurant}
          settings={settings}
          cart={cart}
          activeCoupons={activeCoupons}
          tableId={tableId}
          tableNumber={tableNumber}
          initialCustomerName={signedInUser?.fullName}
          initialCustomerPhone={signedInUser?.phone}
          onClose={() => setCheckoutOpen(false)}
          onUpdateQty={updateQty}
          onPlaced={handleOrderPlaced}
        />
      )}

      {/* Table Service Sheet */}
      <BottomSheet
        open={serviceSheetOpen}
        onClose={() => setServiceSheetOpen(false)}
        title="Table Service"
        subtitle={tableNumber ? `Table ${tableNumber} · ${restaurant.name}` : 'Scan a table QR for waiter service'}
      >
        <div className="space-y-4 p-5">
          {serviceFeedback && (
            <div role="status" className="flex items-center gap-2 rounded-[12px] border border-[var(--green)]/25 bg-[var(--green)]/12 px-3.5 py-2.5 text-[13px] font-medium text-[var(--green)]">
              <Check className="h-4 w-4 shrink-0" />
              {serviceFeedback}
            </div>
          )}

          {!tableId ? (
            <p className="rounded-[14px] bg-[var(--fill-2)]/60 p-4 text-[14px] text-[var(--label-2)]">
              Table service requests are enabled when you scan the QR code placed on your table.
            </p>
          ) : (
            <div className="divide-y divide-[var(--separator)] overflow-hidden rounded-[14px] border border-[var(--separator)]">
              {[
                { type: 'call_waiter' as const, label: 'Call Waiter', desc: 'Get help with your order or table', icon: Bell },
                { type: 'water' as const, label: 'Request Water', desc: 'Fresh drinking water to your table', icon: Droplets },
                { type: 'bill' as const, label: 'Request Bill', desc: 'Ready to pay and close your table', icon: Receipt },
              ].map((svc) => {
                const Icon = svc.icon;
                const busy = serviceBusy === svc.type;
                return (
                  <button
                    key={svc.type}
                    type="button"
                    disabled={Boolean(serviceBusy)}
                    onClick={() => void sendServiceRequest(svc.type)}
                    className="flex min-h-[60px] w-full items-center justify-between px-4 py-3 text-left transition hover:bg-[var(--fill-2)]/45 active:bg-[var(--fill-2)] disabled:opacity-60"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent-text)]">
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-5 w-5" strokeWidth={1.75} />}
                      </div>
                      <div>
                        <p className="text-[15px] font-semibold text-[var(--label)]">{svc.label}</p>
                        <p className="text-[12px] text-[var(--label-2)]">{svc.desc}</p>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-[var(--label-3)]" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </BottomSheet>

      {/* Recent Orders Sheet */}
      <BottomSheet
        open={ordersSheetOpen}
        onClose={() => setOrdersSheetOpen(false)}
        title="Your Orders"
        subtitle="Track recent orders from this device"
      >
        <div className="space-y-4 p-5">
          {recentTokens.length === 0 ? (
            <div className="rounded-[14px] bg-[var(--fill-2)]/60 p-6 text-center">
              <ShoppingBag className="mx-auto h-7 w-7 text-[var(--label-3)]" strokeWidth={1.5} />
              <p className="mt-2 text-[15px] font-semibold text-[var(--label)]">No Recent Orders</p>
              <p className="mt-1 text-[13px] text-[var(--label-2)]">
                Orders you place here will show up for quick live tracking.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--separator)] overflow-hidden rounded-[14px] border border-[var(--separator)]">
              {recentTokens.map((tok, idx) => (
                <Link
                  key={tok}
                  href={`/track/${encodeURIComponent(tok)}`}
                  className="flex min-h-[54px] items-center justify-between px-4 py-3 transition hover:bg-[var(--fill-2)]/45"
                >
                  <div>
                    <p className="text-[14px] font-semibold text-[var(--label)]">
                      {idx === 0 ? 'Latest Order' : `Order ${idx + 1}`}
                    </p>
                    <p className="font-mono text-[12px] text-[var(--label-2)]">
                      Token {tok.slice(0, 10)}…
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--accent-text)]">
                    Track
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </Link>
              ))}
            </div>
          )}

          <Link
            href="/customer/orders"
            className="apple-btn-secondary !min-h-[44px] w-full !text-[14px]"
          >
            <User className="h-4 w-4" strokeWidth={1.75} />
            Open Full Order History & Loyalty
          </Link>
        </div>
      </BottomSheet>
    </div>
  );
}
