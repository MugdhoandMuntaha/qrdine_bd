'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Menu as MenuIcon,
  Bell,
  ShoppingBag,
  Search,
  SlidersHorizontal,
  ArrowRight,
  Heart,
  Star,
  Plus,
  Minus,
  Home,
  LayoutGrid,
  Receipt,
  Tag,
  User,
  X,
  Clock,
  Flame,
  Leaf,
  Droplets,
  UtensilsCrossed,
  Banknote,
  CreditCard,
  Wallet,
  History,
  ScanLine,
  Loader2,
  AlertCircle,
  Check,
  ChevronRight,
  MapPin,
  Gamepad2,
} from 'lucide-react';
import { MiniGamesModal } from '@/components/games/MiniGamesModal';
import type {
  FreshMarketMenuProps,
  MenuItemData,
  MenuVariant,
  MenuAddon,
  CartEntryData,
  ActiveCouponData,
} from './FreshMarketMenuView';

function fmt(poisha: number) {
  return (
    '৳' +
    (poisha / 100).toLocaleString('en-BD', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })
  );
}

function getUnitPrice(item: MenuItemData, variant?: MenuVariant, addons: MenuAddon[] = []) {
  return (
    item.price_poisha +
    (variant?.price_delta_poisha ?? 0) +
    addons.reduce((s, a) => s + a.price_poisha, 0)
  );
}

function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `cf-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getCategoryEmoji(name: string): string {
  const n = name.toLowerCase();
  if (/burger|slider/.test(n)) return '🍔';
  if (/pizza|flatbread/.test(n)) return '🍕';
  if (/sandwich|wrap|sub|roll|panini/.test(n)) return '🥪';
  if (/pasta|noodle|spaghetti|ramen/.test(n)) return '🍝';
  if (/bucket|chicken|tender|wing|crispy|fry|fries/.test(n)) return '🍗';
  if (/grill|kebab|bbq|steak|roast|tikka/.test(n)) return '🍢';
  if (/starter|salad|appetizer|side|soup/.test(n)) return '🥗';
  if (/drink|beverage|coffee|tea|juice|shake|smoothie|mocktail|cola/.test(n)) return '🥤';
  if (/dessert|cake|sweet|ice cream|pastry|bakery/.test(n)) return '🍰';
  if (/biryani|rice|polao|curry|main|signature|combo|feast/.test(n)) return '🍛';
  return '🍽️';
}

function pseudoRating(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) % 100;
  return (4.6 + (hash % 4) * 0.1).toFixed(1);
}

function pseudoReviews(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 17 + id.charCodeAt(i)) % 220;
  return 85 + hash;
}

function cardBadge(idx: number, tags: string[]): { label: string; bg: string; text: string } {
  const joined = (tags || []).join(' ').toLowerCase();
  if (/best|signature|chef/.test(joined) || idx % 3 === 0) {
    return { label: 'BESTSELLER', bg: '#A41305', text: '#FFFFFF' };
  }
  if (/popular|hot|top/.test(joined) || idx % 3 === 1) {
    return { label: 'POPULAR', bg: '#F6AE39', text: '#140905' };
  }
  return { label: 'SAVE 15%', bg: '#E3430C', text: '#FFFFFF' };
}

/* ----------------------------------------------------------------------------
 * Item Customization Bottom Sheet
 * -------------------------------------------------------------------------- */
function CrispyDetailSheet({
  item,
  orderingEnabled,
  isFav,
  onToggleFav,
  onClose,
  onAdd,
}: {
  item: MenuItemData;
  orderingEnabled: boolean;
  isFav: boolean;
  onToggleFav: () => void;
  onClose: () => void;
  onAdd: (variant?: MenuVariant, addons?: MenuAddon[], note?: string, qty?: number) => void;
}) {
  const defaultVariant =
    item.variants.find((v) => v.is_default) ?? item.variants[0] ?? undefined;
  const [selectedVariant, setSelectedVariant] = useState<MenuVariant | undefined>(defaultVariant);
  const [selectedAddons, setSelectedAddons] = useState<MenuAddon[]>([]);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');

  const soldOut =
    item.availability_status === 'sold_out' ||
    item.availability_status === 'temporarily_unavailable';
  const unitPrice = getUnitPrice(item, selectedVariant, selectedAddons);
  const totalPrice = unitPrice * qty;

  function toggleAddon(addon: MenuAddon) {
    setSelectedAddons((prev) =>
      prev.some((a) => a.id === addon.id) ? prev.filter((a) => a.id !== addon.id) : [...prev, addon]
    );
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.name}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#140905]/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-[26px] bg-[#FDF9F5] text-[#140905] shadow-2xl sm:rounded-[26px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Photo Header */}
        <div className="relative h-56 w-full shrink-0 overflow-hidden bg-[#FAE6D2]">
          {item.image_url ? (
            <img src={item.image_url} alt={item.name} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-6xl">
              {getCategoryEmoji(item.name)}
            </div>
          )}
          <div className="absolute inset-x-3 top-3 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close item details"
              className="cf-icon-btn flex h-9 w-9 items-center justify-center rounded-full"
            >
              <X className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              onClick={onToggleFav}
              aria-label="Toggle favorite"
              className="cf-icon-btn flex h-9 w-9 items-center justify-center rounded-full"
            >
              <Heart
                className={`h-4.5 w-4.5 ${isFav ? 'fill-[#E3430C] text-[#E3430C]' : 'text-[#7B716A]'}`}
              />
            </button>
          </div>
          {soldOut && (
            <span className="absolute bottom-3 left-3 rounded-full bg-[#A41305] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.04em] text-white">
              Sold Out
            </span>
          )}
        </div>

        {/* Scrollable Details */}
        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-[20px] font-extrabold leading-tight tracking-[-0.02em] text-[#140905]">
                {item.name}
              </h3>
              <span className="shrink-0 text-[18px] font-extrabold tabular-nums text-[#E3430C]">
                {fmt(unitPrice)}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px] font-medium text-[#7B716A]">
              <span className="inline-flex items-center gap-1">
                <Star className="h-3.5 w-3.5 fill-[#F6AE39] text-[#F6AE39]" />
                <span className="font-semibold text-[#140905]">{pseudoRating(item.id)}</span>
                <span>({pseudoReviews(item.id)})</span>
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />~{item.preparation_minutes || 15} min
              </span>
              {item.spicy_level > 0 && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 text-[#A41305]">
                    <Flame className="h-3.5 w-3.5" />
                    Spice {item.spicy_level}
                  </span>
                </>
              )}
              {(item.dietary_labels || []).map((dl) => (
                <span
                  key={dl}
                  className="inline-flex items-center gap-1 rounded-full bg-[#FEC28E]/45 px-2 py-0.5 text-[10.5px] font-semibold text-[#733F32]"
                >
                  <Leaf className="h-3 w-3" />
                  {dl}
                </span>
              ))}
            </div>
            {item.description && (
              <p className="mt-2.5 text-[13px] leading-relaxed text-[#7B716A]">{item.description}</p>
            )}
            {item.allergens?.length > 0 && (
              <p className="mt-1.5 text-[11.5px] text-[#8F8782]">
                Allergens: {item.allergens.join(', ')}
              </p>
            )}
          </div>

          {item.variants.length > 0 && (
            <div>
              <p className="mb-2 text-[12.5px] font-bold uppercase tracking-[0.04em] text-[#733F32]">
                Choose Option
              </p>
              <div className="flex flex-wrap gap-2">
                {item.variants.map((v) => {
                  const active = selectedVariant?.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariant(v)}
                      className={`min-h-[38px] rounded-full px-4 text-[12.5px] font-semibold transition ${
                        active
                          ? 'bg-[#E3430C] text-white shadow-sm'
                          : 'bg-[#FAE6D2]/65 text-[#140905] hover:bg-[#FEC28E]/60'
                      }`}
                    >
                      {v.name}
                      {v.price_delta_poisha !== 0
                        ? ` (${v.price_delta_poisha > 0 ? '+' : ''}${fmt(v.price_delta_poisha)})`
                        : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {item.addons.length > 0 && (
            <div>
              <p className="mb-2 text-[12.5px] font-bold uppercase tracking-[0.04em] text-[#733F32]">
                Add-ons
              </p>
              <div className="space-y-2">
                {item.addons.map((a) => {
                  const active = selectedAddons.some((s) => s.id === a.id);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => toggleAddon(a)}
                      className={`flex min-h-[42px] w-full items-center justify-between rounded-[14px] border px-3.5 py-2 text-[13px] transition ${
                        active
                          ? 'border-[#E3430C] bg-[#FEC28E]/35 font-semibold text-[#140905]'
                          : 'border-[#E8D5C4] bg-white text-[#140905]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        {active && <Check className="h-3.5 w-3.5 text-[#E3430C]" strokeWidth={2.6} />}
                        {a.name}
                      </span>
                      <span className="font-semibold tabular-nums text-[#E3430C]">
                        +{fmt(a.price_poisha)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="cf-kitchen-note"
              className="mb-1.5 block text-[12.5px] font-bold uppercase tracking-[0.04em] text-[#733F32]"
            >
              Special Request
            </label>
            <input
              id="cf-kitchen-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={240}
              placeholder="Extra crispy, sauce on the side, no onions…"
              className="h-11 w-full rounded-full border border-[#E8D5C4] bg-white px-4 text-[13px] text-[#140905] placeholder:text-[#8F8782] focus:border-[#E3430C] focus:outline-none"
            />
          </div>
        </div>

        {/* Sticky Action Footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[#EEDBC9] bg-[#FDFCFA] px-5 pb-[calc(14px+env(safe-area-inset-bottom))] pt-3">
          <div className="flex items-center gap-1 rounded-full bg-[#FAE6D2]/80 p-1">
            <button
              type="button"
              aria-label="Decrease quantity"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#140905] shadow-xs"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="min-w-[26px] text-center text-[14px] font-bold tabular-nums">
              {qty}
            </span>
            <button
              type="button"
              aria-label="Increase quantity"
              onClick={() => setQty((q) => Math.min(25, q + 1))}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E3430C] text-white"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={soldOut || !orderingEnabled}
            onClick={() => onAdd(selectedVariant, selectedAddons, note.trim() || undefined, qty)}
            className="cf-flame-btn flex h-12 flex-1 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-bold disabled:opacity-45"
          >
            <span>{soldOut ? 'Sold Out' : !orderingEnabled ? 'Paused' : `Add · ${fmt(totalPrice)}`}</span>
            {!soldOut && orderingEnabled && (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#E3430C]">
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.5} />
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------------
 * Cart & Checkout Bottom Sheet
 * -------------------------------------------------------------------------- */
function CrispyCheckoutSheet({
  restaurant,
  settings,
  tableId,
  tableNumber,
  cart,
  signedInUser,
  initialCoupon,
  onUpdateQty,
  onClose,
  onPlaced,
}: {
  restaurant: FreshMarketMenuProps['restaurant'];
  settings: FreshMarketMenuProps['settings'];
  tableId: string | null;
  tableNumber: string | null;
  cart: CartEntryData[];
  signedInUser: FreshMarketMenuProps['signedInUser'];
  initialCoupon: string;
  onUpdateQty: (key: string, delta: number) => void;
  onClose: () => void;
  onPlaced: (orderAccessToken: string, gatewayUrl?: string) => void;
}) {
  const defaultMethod: 'cash' | 'online' | 'pay_after_meal' = settings.allow_cash_payment
    ? 'cash'
    : settings.allow_online_payment
      ? 'online'
      : 'pay_after_meal';

  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'online' | 'pay_after_meal'>(
    defaultMethod
  );
  const [customerName, setCustomerName] = useState(signedInUser?.fullName || '');
  const [customerPhone, setCustomerPhone] = useState(signedInUser?.phone || '');
  const [couponCode, setCouponCode] = useState(initialCoupon);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const idempotencyRef = useRef(makeIdempotencyKey());

  const subtotal = useMemo(
    () => cart.reduce((s, ci) => s + getUnitPrice(ci.item, ci.variant, ci.addons) * ci.quantity, 0),
    [cart]
  );
  const taxPoisha = settings.tax_inclusive
    ? 0
    : Math.round((subtotal * (settings.tax_rate_bps || 0)) / 10000);
  const servicePoisha = Math.round((subtotal * (settings.service_charge_bps || 0)) / 10000);
  const grandTotal = subtotal + taxPoisha + servicePoisha;

  const paymentOptions: Array<{
    value: 'cash' | 'online' | 'pay_after_meal';
    label: string;
    desc: string;
    enabled: boolean;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }> = [
    {
      value: 'cash',
      label: 'Cash on Pickup / Table',
      desc: 'Pay directly at the counter or server.',
      enabled: settings.allow_cash_payment,
      icon: Banknote,
    },
    {
      value: 'pay_after_meal',
      label: 'Pay After Meal',
      desc: 'Dine first, settle your bill after.',
      enabled: settings.allow_pay_after_meal,
      icon: Wallet,
    },
    {
      value: 'online',
      label: 'Pay Online',
      desc: 'Card, bKash, Nagad via SSLCommerz.',
      enabled: settings.allow_online_payment,
      icon: CreditCard,
    },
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
          tableId,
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
        setError(data.error || 'Could not place order.');
        setLoading(false);
        return;
      }
      onPlaced(data.order.orderAccessToken, data.gateway?.gatewayUrl);
    } catch {
      setError('Connection issue while placing your order. Please retry.');
      setLoading(false);
    }
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Your Order"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#140905]/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-[26px] bg-[#FDEFE2] text-[#140905] shadow-2xl sm:rounded-[26px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#EEDBC9] bg-[#FDFCFA] px-5 py-3.5">
          <div>
            <h2 className="text-[18px] font-extrabold tracking-[-0.02em]">Your Order</h2>
            <p className="text-[12px] text-[#7B716A]">
              {restaurant.name}
              {tableNumber ? ` · Table ${tableNumber}` : ' · Counter Pickup'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="cf-icon-btn flex h-9 w-9 items-center justify-center rounded-full"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={submitOrder} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
            {error && (
              <div className="flex items-start gap-2 rounded-[14px] border border-[#A41305]/25 bg-[#A41305]/10 px-3.5 py-2.5 text-[12.5px] font-medium text-[#A41305]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {cart.length === 0 ? (
              <div className="cf-card p-8 text-center">
                <ShoppingBag className="mx-auto h-9 w-9 text-[#E3430C]" />
                <p className="mt-2.5 text-[15px] font-bold">Your bag is empty</p>
                <p className="mt-1 text-[12.5px] text-[#7B716A]">
                  Tap the orange + button on any dish to add it here.
                </p>
              </div>
            ) : (
              <>
                <div className="cf-card divide-y divide-[#EFE1D4] overflow-hidden">
                  {cart.map((ci) => {
                    const lineTotal = getUnitPrice(ci.item, ci.variant, ci.addons) * ci.quantity;
                    return (
                      <div key={ci.key} className="flex items-center justify-between gap-3 p-3.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13.5px] font-bold text-[#140905]">
                            {ci.item.name}
                          </p>
                          {(ci.variant || ci.addons.length > 0) && (
                            <p className="truncate text-[11.5px] text-[#7B716A]">
                              {[ci.variant?.name, ...ci.addons.map((a) => a.name)]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                          {ci.note && (
                            <p className="truncate text-[11px] italic text-[#8F8782]">
                              Note: {ci.note}
                            </p>
                          )}
                          <p className="mt-1 text-[13px] font-extrabold tabular-nums text-[#E3430C]">
                            {fmt(lineTotal)}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1 rounded-full bg-[#FAE6D2] p-0.5">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(ci.key, -1)}
                            aria-label="Remove one"
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#140905]"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[20px] text-center text-[12.5px] font-bold tabular-nums">
                            {ci.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(ci.key, 1)}
                            aria-label="Add one"
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E3430C] text-white"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Guest Info & Promo */}
                <div className="cf-card space-y-3 p-4">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Your Name (optional)"
                      className="h-10 rounded-full border border-[#E8D5C4] bg-white px-3.5 text-[13px] text-[#140905] placeholder:text-[#8F8782] focus:border-[#E3430C] focus:outline-none"
                    />
                    <input
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="Phone (optional)"
                      className="h-10 rounded-full border border-[#E8D5C4] bg-white px-3.5 text-[13px] text-[#140905] placeholder:text-[#8F8782] focus:border-[#E3430C] focus:outline-none"
                    />
                  </div>
                  <input
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="Coupon code (optional)"
                    className="h-10 w-full rounded-full border border-[#E8D5C4] bg-white px-3.5 font-mono text-[12.5px] uppercase text-[#140905] placeholder:font-sans placeholder:normal-case placeholder:text-[#8F8782] focus:border-[#E3430C] focus:outline-none"
                  />
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Order note for kitchen (optional)"
                    className="h-10 w-full rounded-full border border-[#E8D5C4] bg-white px-3.5 text-[13px] text-[#140905] placeholder:text-[#8F8782] focus:border-[#E3430C] focus:outline-none"
                  />
                </div>

                {/* Payment Method */}
                <div className="space-y-2">
                  <p className="text-[12.5px] font-bold uppercase tracking-[0.04em] text-[#733F32]">
                    Payment Method
                  </p>
                  {paymentOptions
                    .filter((o) => o.enabled)
                    .map((opt) => {
                      const Icon = opt.icon;
                      const active = paymentMethod === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setPaymentMethod(opt.value)}
                          className={`flex w-full items-center gap-3 rounded-[16px] border p-3 text-left transition ${
                            active
                              ? 'border-[#E3430C] bg-[#FEC28E]/30 shadow-xs'
                              : 'border-[#EEDBC9] bg-[#FDF9F5]'
                          }`}
                        >
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                              active ? 'bg-[#E3430C] text-white' : 'bg-[#FAE6D2] text-[#733F32]'
                            }`}
                          >
                            <Icon className="h-4.5 w-4.5" strokeWidth={2} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-bold text-[#140905]">{opt.label}</p>
                            <p className="text-[11.5px] text-[#7B716A]">{opt.desc}</p>
                          </div>
                          <span
                            className={`h-4 w-4 rounded-full border-2 ${
                              active ? 'border-[#E3430C] bg-[#E3430C]' : 'border-[#CBB9A8]'
                            }`}
                          />
                        </button>
                      );
                    })}
                </div>

                {/* Bill Breakdown */}
                <div className="cf-card space-y-1.5 p-4 text-[13px]">
                  <div className="flex justify-between text-[#7B716A]">
                    <span>Subtotal</span>
                    <span className="font-semibold tabular-nums text-[#140905]">{fmt(subtotal)}</span>
                  </div>
                  {servicePoisha > 0 && (
                    <div className="flex justify-between text-[#7B716A]">
                      <span>Service charge</span>
                      <span className="font-semibold tabular-nums text-[#140905]">
                        {fmt(servicePoisha)}
                      </span>
                    </div>
                  )}
                  {taxPoisha > 0 && (
                    <div className="flex justify-between text-[#7B716A]">
                      <span>VAT / Tax</span>
                      <span className="font-semibold tabular-nums text-[#140905]">
                        {fmt(taxPoisha)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[#EFE1D4] pt-2 text-[15.5px] font-extrabold text-[#140905]">
                    <span>Total</span>
                    <span className="tabular-nums text-[#E3430C]">{fmt(grandTotal)}</span>
                  </div>
                </div>
              </>
            )}
          </div>

          {cart.length > 0 && (
            <div className="shrink-0 border-t border-[#EEDBC9] bg-[#FDFCFA] px-5 pb-[calc(14px+env(safe-area-inset-bottom))] pt-3">
              <button
                type="submit"
                disabled={loading || !restaurant.orderingEnabled}
                className="cf-flame-btn flex h-12 w-full items-center justify-center gap-2.5 rounded-full text-[15px] font-bold disabled:opacity-45"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4.5 w-4.5 animate-spin" />
                    Placing Order…
                  </>
                ) : (
                  <>
                    <span>Place Order · {fmt(grandTotal)}</span>
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#E3430C]">
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </span>
                  </>
                )}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------------
 * Main Crispy Flame Cream Menu View (Pinterest #232850243248012074)
 * -------------------------------------------------------------------------- */
export function CrispyFlameMenuView({
  restaurant,
  settings,
  categories,
  items,
  activeCoupons,
  tableId,
  tableNumber,
  cart,
  favorites,
  recentTokens,
  signedInUser,
  serviceFeedback,
  serviceBusy,
  onToggleFavorite,
  onAddToCart,
  onUpdateQty,
  onOrderPlaced,
  onSendServiceRequest,
}: FreshMarketMenuProps) {
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'spicy' | 'favorites'>('all');
  const [heroSlide, setHeroSlide] = useState(0);
  const [selectedItem, setSelectedItem] = useState<MenuItemData | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [serviceOpen, setServiceOpen] = useState(false);
  const [offersOpen, setOffersOpen] = useState(false);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const menuSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!drawerOpen && !offersOpen && !serviceOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (drawerOpen) setDrawerOpen(false);
      if (offersOpen) setOffersOpen(false);
      if (serviceOpen) setServiceOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, offersOpen, serviceOpen]);

  const totalBagCount = useMemo(() => cart.reduce((s, ci) => s + ci.quantity, 0), [cart]);

  function getItemQty(itemId: string) {
    return cart.filter((ci) => ci.item.id === itemId).reduce((s, ci) => s + ci.quantity, 0);
  }

  function decrementItem(itemId: string) {
    const entry = cart.find((ci) => ci.item.id === itemId);
    if (entry) onUpdateQty(entry.key, -1);
  }

  const heroItems = useMemo(() => {
    const withPhoto = items.filter((i) => Boolean(i.image_url));
    return (withPhoto.length > 0 ? withPhoto : items).slice(0, 5);
  }, [items]);

  const currentHero = heroItems[heroSlide % Math.max(1, heroItems.length)] ?? null;
  const heroBgImage = currentHero?.image_url || restaurant.banner_url || null;

  const categoryThumbs = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const c of categories) {
      const firstImg = items.find((i) => i.category_id === c.id && i.image_url)?.image_url ?? null;
      map.set(c.id, firstImg);
    }
    return map;
  }, [categories, items]);

  const popularItems = useMemo(() => items.slice(0, 6), [items]);

  const topCoupon: ActiveCouponData | null = activeCoupons[0] ?? null;
  const promoDish = heroItems[1] || heroItems[0] || items[0] || null;
  const promoStickerText = topCoupon
    ? topCoupon.discount_type === 'percent'
      ? `${topCoupon.discount_value}%`
      : fmt(topCoupon.discount_value)
    : '30%';

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((it) => {
      if (activeCategory !== 'all' && !q && it.category_id !== activeCategory) return false;
      if (filterMode === 'spicy' && (it.spicy_level ?? 0) <= 0) return false;
      if (filterMode === 'favorites' && !favorites.has(it.id)) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        (it.description || '').toLowerCase().includes(q) ||
        (it.dietary_labels || []).some((d) => d.toLowerCase().includes(q))
      );
    });
  }, [items, activeCategory, filterMode, favorites, searchQuery]);

  const estPrep =
    (settings.default_prep_minutes || 15) +
    (restaurant.operational_status === 'busy' ? restaurant.busy_extra_prep_minutes || 0 : 0);

  const greetingName = signedInUser?.fullName?.split(/\s+/)[0] || 'Food Lover';

  function renderDishCard(item: MenuItemData, idx: number, compactShelf = false) {
    const badge = cardBadge(idx, item.tags || []);
    const qtyInBag = getItemQty(item.id);
    const isFav = favorites.has(item.id);
    const soldOut =
      item.availability_status === 'sold_out' ||
      item.availability_status === 'temporarily_unavailable';

    return (
      <article
        key={item.id}
        onClick={() => setSelectedItem(item)}
        className={`cf-card flex cursor-pointer flex-col p-2.5 transition hover:translate-y-[-2px] ${
          compactShelf ? 'w-[172px] shrink-0 sm:w-[196px]' : 'w-full'
        }`}
      >
        {/* Warm Photo Frame */}
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[12px] bg-[#FAE6D2]/65">
          {item.image_url ? (
            <img
              src={item.image_url}
              alt={item.name}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-4xl">
              {getCategoryEmoji(item.name)}
            </div>
          )}

          {/* Top-Left Semantic Badge */}
          <span
            className="absolute left-1.5 top-1.5 rounded-full px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.04em] shadow-xs"
            style={{ backgroundColor: badge.bg, color: badge.text }}
          >
            {soldOut ? 'SOLD OUT' : badge.label}
          </span>

          {/* Top-Right Outline Heart */}
          <button
            type="button"
            aria-label={isFav ? 'Remove from favorites' : 'Save to favorites'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(item.id);
            }}
            className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-white/75 backdrop-blur-xs"
          >
            <Heart
              className={`h-3.5 w-3.5 ${isFav ? 'fill-[#E3430C] text-[#E3430C]' : 'text-[#7B716A]'}`}
              strokeWidth={2}
            />
          </button>
        </div>

        {/* Copy */}
        <div className="flex flex-1 flex-col justify-between pt-2.5">
          <div>
            <h3 className="truncate text-[13px] font-bold leading-snug text-[#140905]">
              {item.name}
            </h3>
            <p className="mt-0.5 truncate text-[10.5px] text-[#8F8782]">
              {item.description || `${item.preparation_minutes || estPrep} min freshly made`}
            </p>
            <div className="mt-1 flex items-center gap-0.5 text-[10px]">
              {[0, 1, 2, 3, 4].map((s) => (
                <Star
                  key={s}
                  className="h-2.5 w-2.5 fill-[#F6AE39] text-[#F6AE39]"
                  strokeWidth={1.5}
                />
              ))}
              <span className="ml-1 font-semibold text-[#140905]">{pseudoRating(item.id)}</span>
              <span className="text-[#9E9995]">({pseudoReviews(item.id)})</span>
            </div>
          </div>

          {/* Price & Flame + Button */}
          <div
            className="mt-2.5 flex items-center justify-between gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-[15px] font-extrabold tracking-[-0.02em] tabular-nums text-[#050100]">
              {fmt(item.price_poisha)}
            </span>

            {soldOut || !restaurant.orderingEnabled ? (
              <span className="rounded-full bg-[#EFE1D4] px-2 py-0.5 text-[10px] font-semibold text-[#7B716A]">
                {soldOut ? 'Out' : 'Paused'}
              </span>
            ) : qtyInBag > 0 ? (
              <div className="flex items-center gap-1 rounded-full bg-[#E3430C] px-1 py-0.5 text-white shadow-sm">
                <button
                  type="button"
                  aria-label="Remove one"
                  onClick={() => decrementItem(item.id)}
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20"
                >
                  <Minus className="h-3 w-3" strokeWidth={2.6} />
                </button>
                <span className="min-w-[14px] text-center text-[11px] font-bold tabular-nums">
                  {qtyInBag}
                </span>
                <button
                  type="button"
                  aria-label="Add one more"
                  onClick={() =>
                    item.variants.length > 0 || item.addons.length > 0
                      ? setSelectedItem(item)
                      : onAddToCart(item)
                  }
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20"
                >
                  <Plus className="h-3 w-3" strokeWidth={2.6} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                aria-label={`Add ${item.name}`}
                onClick={() =>
                  item.variants.length > 0 || item.addons.length > 0
                    ? setSelectedItem(item)
                    : onAddToCart(item)
                }
                className="cf-flame-btn flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full"
              >
                <Plus className="h-4 w-4" strokeWidth={2.6} />
              </button>
            )}
          </div>
        </div>
      </article>
    );
  }

  return (
    <div className="cf-shell min-h-screen pb-28">
      <div className="mx-auto max-w-[490px] px-4 pt-3 md:max-w-[920px]">
        {/* 1. Top Header Bar */}
        <header className="flex items-center justify-between gap-3 py-2">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="cf-icon-btn flex h-[42px] w-[42px] shrink-0 items-center justify-center"
            >
              <MenuIcon className="h-5 w-5" strokeWidth={2.1} />
            </button>
            <div className="min-w-0">
              <p className="truncate text-[12px] font-medium text-[#7B716A]">
                Hi, {greetingName}! 👋
              </p>
              <h1 className="truncate text-[18px] font-extrabold leading-[1.15] tracking-[-0.025em] text-[#140905]">
                {restaurant.name}
                {tableNumber ? ` · T${tableNumber}` : ''}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setServiceOpen(true)}
              aria-label="Table service and notifications"
              className="cf-icon-btn relative flex h-[42px] w-[42px] items-center justify-center"
            >
              <Bell className="h-[19px] w-[19px]" strokeWidth={2} />
              {recentTokens.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#C94121] px-1 text-[10px] font-bold text-white shadow-xs">
                  {recentTokens.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              aria-label="Open shopping bag"
              className="cf-icon-btn relative flex h-[42px] w-[42px] items-center justify-center"
            >
              <ShoppingBag className="h-[19px] w-[19px]" strokeWidth={2} />
              {totalBagCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#E3430C] px-1 text-[10px] font-bold text-white shadow-xs">
                  {totalBagCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Status banner when restaurant is paused/closed */}
        {!restaurant.orderingEnabled && (
          <div className="mt-2 flex items-center gap-2 rounded-[14px] border border-[#A41305]/25 bg-[#A41305]/10 px-3.5 py-2.5 text-[12.5px] font-semibold text-[#A41305]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              {restaurant.pause_reason || 'Ordering is temporarily paused. You can still browse the menu.'}
            </span>
          </div>
        )}

        {/* 2. Search & Filter Row */}
        <div className="mt-3 flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#8F8782]"
              strokeWidth={2}
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search for your favorite dish…"
              className="h-[44px] w-full rounded-full bg-[#FDF9F6] pl-11 pr-4 text-[13px] text-[#140905] shadow-[0_4px_14px_rgba(140,75,30,0.08)] placeholder:text-[#8F8782] focus:outline-none focus:ring-2 focus:ring-[#E3430C]/35"
            />
          </div>
          <button
            type="button"
            aria-label="Filter menu"
            aria-pressed={filterOpen}
            onClick={() => setFilterOpen((v) => !v)}
            className={`cf-icon-btn flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full ${
              filterOpen || filterMode !== 'all' ? '!bg-[#E3430C] !text-white' : ''
            }`}
          >
            <SlidersHorizontal className="h-[18px] w-[18px]" strokeWidth={2} />
          </button>
        </div>

        {filterOpen && (
          <div className="mt-2.5 flex flex-wrap gap-2">
            {([
              { id: 'all', label: 'All Dishes' },
              { id: 'spicy', label: '🌶️ Spicy Only' },
              { id: 'favorites', label: `❤️ Favorites (${favorites.size})` },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterMode(opt.id)}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition ${
                  filterMode === opt.id
                    ? 'bg-[#E3430C] text-white'
                    : 'bg-[#FDF9F5] text-[#7B716A] shadow-xs'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {/* 3. Hero Banner Carousel Card */}
        <section className="cf-hero relative mt-4 overflow-hidden text-white">
          {heroBgImage && (
            <img
              src={heroBgImage}
              alt={currentHero?.name || restaurant.name}
              className="absolute inset-y-0 right-0 h-full w-[62%] object-cover object-center opacity-90"
            />
          )}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(95deg, #360202 0%, #5B0504 38%, rgba(111,7,5,0.72) 56%, rgba(111,7,5,0.12) 100%)',
            }}
          />

          <div className="relative flex min-h-[210px] flex-col justify-between p-5 sm:min-h-[235px] sm:p-6">
            <div className="max-w-[60%]">
              <span className="inline-flex items-center rounded-full bg-[#8B3839]/75 px-2.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.06em] text-white backdrop-blur-xs">
                {tableNumber ? `TABLE ${tableNumber} · ` : ''}HOT &amp; FRESH
              </span>

              <h2 className="mt-2.5 text-[25px] font-extrabold leading-[1.08] tracking-[-0.03em] text-white sm:text-[30px]">
                {currentHero ? (
                  currentHero.name.length > 26
                    ? `${currentHero.name.slice(0, 26)}…`
                    : currentHero.name
                ) : (
                  <>
                    Crave the
                    <br />
                    Freshly Made
                    <br />
                    Perfection!
                  </>
                )}
              </h2>

              <p className="mt-2 line-clamp-2 text-[11.5px] leading-snug text-white/85">
                {currentHero?.description ||
                  `Freshly prepared in ~${estPrep} min. Customize & order straight from your table.`}
              </p>

              <button
                type="button"
                onClick={() =>
                  currentHero
                    ? setSelectedItem(currentHero)
                    : menuSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
                }
                className="cf-flame-btn mt-4 inline-flex h-10 items-center gap-2.5 rounded-full pl-4 pr-1.5 text-[12.5px] font-bold"
              >
                <span>Order Now</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#E3430C]">
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.6} />
                </span>
              </button>
            </div>

            {/* Carousel Dots */}
            {heroItems.length > 1 && (
              <div className="mt-4 flex items-center justify-center gap-1.5">
                {heroItems.map((h, i) => {
                  const active = i === heroSlide % heroItems.length;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      aria-label={`Hero slide ${i + 1}`}
                      onClick={() => setHeroSlide(i)}
                      className={`h-1.5 rounded-full transition-all ${
                        active ? 'w-5 bg-[#E3430C]' : 'w-1.5 bg-white/75'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 4. Circular Photo Category Strip */}
        <section className="mt-5">
          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1 pt-0.5">
            {[{ id: 'all', name: 'All Items', thumb: heroItems[0]?.image_url ?? null }, ...categories.map((c) => ({ id: c.id, name: c.name, thumb: categoryThumbs.get(c.id) ?? null }))].map(
              (cat) => {
                const active = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat.id)}
                    className="flex shrink-0 flex-col items-center gap-1.5 text-center"
                  >
                    <div
                      className={`flex h-[56px] w-[56px] items-center justify-center overflow-hidden rounded-full transition ${
                        active
                          ? 'bg-[#FEC28E] ring-2 ring-[#E3430C]/25'
                          : 'bg-[#FDF9F5] shadow-[0_4px_12px_rgba(140,75,30,0.08)]'
                      }`}
                    >
                      {cat.thumb ? (
                        <img
                          src={cat.thumb}
                          alt={cat.name}
                          className="h-11 w-11 rounded-full object-cover"
                        />
                      ) : (
                        <span className="text-[22px]">{getCategoryEmoji(cat.name)}</span>
                      )}
                    </div>
                    <span
                      className={`max-w-[64px] truncate text-[10.5px] leading-tight ${
                        active ? 'font-bold text-[#140905]' : 'font-medium text-[#7B716A]'
                      }`}
                    >
                      {cat.name}
                    </span>
                  </button>
                );
              }
            )}
          </div>
        </section>

        {/* 5. Popular Combos Horizontal Shelf */}
        {popularItems.length > 0 && activeCategory === 'all' && !searchQuery.trim() && (
          <section className="mt-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[17.5px] font-extrabold tracking-[-0.02em] text-[#140905]">
                Popular Combos
              </h2>
              <button
                type="button"
                onClick={() => menuSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#140905]"
              >
                <span>View All</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#E3430C]" strokeWidth={2.5} />
              </button>
            </div>
            <div className="no-scrollbar flex gap-3 overflow-x-auto pb-2">
              {popularItems.map((it, idx) => renderDishCard(it, idx, true))}
            </div>
          </section>
        )}

        {/* 6. Secondary Promo Banner Card ("Spicy Deals") */}
        <section className="cf-promo relative mt-4 overflow-hidden p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="relative z-10 max-w-[58%]">
              <p className="text-[12.5px] font-semibold text-[#733F32]">
                {topCoupon ? `${topCoupon.code} Deal 🔥` : 'Spicy Deals 🔥'}
              </p>
              <h3 className="mt-1 text-[22px] font-extrabold leading-[1.1] tracking-[-0.025em] text-[#140905]">
                {topCoupon ? `Save ${promoStickerText}` : 'Up to 30% OFF'}
              </h3>
              <p className="mt-1 text-[11.5px] text-[#7B716A]">
                {topCoupon?.title || 'On selected combos & signature picks'}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (topCoupon) {
                    setAppliedCoupon(topCoupon.code);
                    setOffersOpen(true);
                  } else {
                    setFilterMode('spicy');
                    menuSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
                className="mt-3 inline-flex h-9 items-center gap-2 rounded-full bg-[#F6DEC6] pl-3.5 pr-1 text-[12px] font-bold text-[#140905] transition hover:brightness-95"
              >
                <span>{topCoupon ? 'Claim Offer' : 'Order Now'}</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E3430C] text-white">
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.5} />
                </span>
              </button>
            </div>

            <div className="relative h-28 w-28 shrink-0 sm:h-32 sm:w-32">
              {promoDish?.image_url ? (
                <img
                  src={promoDish.image_url}
                  alt={promoDish.name}
                  className="h-full w-full rounded-[18px] object-cover shadow-md"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center rounded-[18px] bg-[#FEC28E]/50 text-5xl">
                  🍔
                </div>
              )}
              <div className="absolute -right-2 -top-2 flex h-[52px] w-[52px] flex-col items-center justify-center rounded-full bg-[#BB1D03] text-white shadow-lg">
                <span className="text-[14px] font-extrabold leading-none">{promoStickerText}</span>
                <span className="text-[8.5px] font-bold uppercase tracking-[0.04em]">OFF</span>
              </div>
            </div>
          </div>
        </section>

        {/* Mini Games Launcher — Food Tic-Tac-Toe */}
        <button
          type="button"
          onClick={() => setGamesOpen(true)}
          className="cf-card mt-4 flex w-full items-center justify-between gap-3 p-3.5 text-left transition hover:border-[#E3430C]/50 hover:translate-y-[-1px]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[#FEC28E]/65 text-[22px]">
              🍔
            </div>
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.05em] text-[#733F32]">
                <Gamepad2 className="h-3.5 w-3.5 text-[#E3430C]" />
                Mini Games · Play While You Wait
              </p>
              <p className="truncate text-[14.5px] font-extrabold text-[#140905]">
                Food Tic-Tac-Toe &amp; UNO
              </p>
              <p className="truncate text-[11.5px] text-[#7B716A]">
                108-card UNO &amp; {restaurant.name}&apos;s dishes vs Bots or Friends
              </p>
            </div>
          </div>
          <span className="cf-flame-btn inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-bold">
            Play
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.5} />
          </span>
        </button>

        {/* 7. Full Menu Grid */}
        <section ref={menuSectionRef} className="mt-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[17.5px] font-extrabold tracking-[-0.02em] text-[#140905]">
              {activeCategory === 'all'
                ? searchQuery.trim()
                  ? `Search Results (${filteredItems.length})`
                  : 'Full Menu'
                : categories.find((c) => c.id === activeCategory)?.name || 'Menu'}
            </h2>
            {filterMode !== 'all' && (
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className="text-[12px] font-semibold text-[#E3430C]"
              >
                Clear filter
              </button>
            )}
          </div>

          {filteredItems.length === 0 ? (
            <div className="cf-card p-8 text-center">
              <UtensilsCrossed className="mx-auto h-8 w-8 text-[#8F8782]" />
              <p className="mt-2 text-[14.5px] font-bold text-[#140905]">No matching dishes</p>
              <p className="mt-1 text-[12.5px] text-[#7B716A]">
                Try a different search term or tap &ldquo;All Items&rdquo; above.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {filteredItems.map((it, idx) => renderDishCard(it, idx, false))}
            </div>
          )}
        </section>
      </div>

      {/* 8. Sticky Bottom Navigation Bar with Raised Center Orders FAB */}
      <nav
        aria-label="Customer Navigation"
        className="cf-bottom-nav fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-[490px] items-center justify-around px-2 pb-[calc(8px+env(safe-area-inset-bottom))] pt-2 md:max-w-[920px]"
      >
        <button
          type="button"
          onClick={() => {
            setActiveCategory('all');
            setFilterMode('all');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex min-w-[54px] flex-col items-center gap-0.5 text-[10.5px] font-semibold text-[#E3430C]"
        >
          <Home className="h-5 w-5 fill-[#E3430C]/15" strokeWidth={2.2} />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => menuSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
          className="flex min-w-[54px] flex-col items-center gap-0.5 text-[10.5px] font-medium text-[#7B716A] hover:text-[#140905]"
        >
          <LayoutGrid className="h-5 w-5" strokeWidth={1.9} />
          <span>Menu</span>
        </button>

        {/* Raised Center Flame Orange-Red Orders FAB */}
        <button
          type="button"
          onClick={() => setCheckoutOpen(true)}
          aria-label="Open Orders and Bag"
          className="-mt-7 flex flex-col items-center gap-1"
        >
          <span className="cf-flame-btn relative flex h-[56px] w-[56px] items-center justify-center rounded-full ring-4 ring-[#FDEFE2]">
            <Receipt className="h-6 w-6" strokeWidth={2.1} />
            {totalBagCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#140905] px-1 text-[10px] font-bold text-white">
                {totalBagCount}
              </span>
            )}
          </span>
          <span className="text-[10.5px] font-bold text-[#140905]">Orders</span>
        </button>

        <button
          type="button"
          onClick={() => setOffersOpen(true)}
          className="flex min-w-[54px] flex-col items-center gap-0.5 text-[10.5px] font-medium text-[#7B716A] hover:text-[#140905]"
        >
          <Tag className="h-5 w-5" strokeWidth={1.9} />
          <span>Offers</span>
        </button>

        <button
          type="button"
          onClick={() => setServiceOpen(true)}
          className="flex min-w-[54px] flex-col items-center gap-0.5 text-[10.5px] font-medium text-[#7B716A] hover:text-[#140905]"
        >
          <User className="h-5 w-5" strokeWidth={1.9} />
          <span>Profile</span>
        </button>
      </nav>

      {/* Modals & Sheets */}
      {selectedItem && (
        <CrispyDetailSheet
          item={selectedItem}
          orderingEnabled={restaurant.orderingEnabled}
          isFav={favorites.has(selectedItem.id)}
          onToggleFav={() => onToggleFavorite(selectedItem.id)}
          onClose={() => setSelectedItem(null)}
          onAdd={(variant, addons, note, qty) => {
            onAddToCart(selectedItem, variant, addons, note, qty);
            setSelectedItem(null);
          }}
        />
      )}

      {checkoutOpen && (
        <CrispyCheckoutSheet
          restaurant={restaurant}
          settings={settings}
          tableId={tableId}
          tableNumber={tableNumber}
          cart={cart}
          signedInUser={signedInUser}
          initialCoupon={appliedCoupon}
          onUpdateQty={onUpdateQty}
          onClose={() => setCheckoutOpen(false)}
          onPlaced={onOrderPlaced}
        />
      )}

      {/* Venue & Quick Navigation Drawer */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex bg-[#140905]/50 backdrop-blur-[2px]"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="flex h-full w-[min(84vw,300px)] flex-col justify-between overflow-y-auto overscroll-contain bg-[#FDEFE2] p-5 text-[#140905] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between border-b border-[#EEDBC9] pb-4">
                <div className="min-w-0">
                  <p className="truncate text-[17px] font-extrabold">{restaurant.name}</p>
                  <p className="flex items-center gap-1 text-[12px] text-[#7B716A]">
                    <MapPin className="h-3.5 w-3.5 text-[#E3430C]" />
                    {restaurant.city || 'Dine-in Menu'}
                    {tableNumber ? ` · Table ${tableNumber}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close drawer"
                  className="cf-icon-btn flex h-8 w-8 items-center justify-center rounded-full"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-2">
                {tableId && (
                  <>
                    <button
                      type="button"
                      disabled={serviceBusy !== null}
                      onClick={() => onSendServiceRequest('call_waiter')}
                      className="cf-card flex w-full items-center gap-3 px-4 py-3 text-left text-[13px] font-bold"
                    >
                      <Bell className="h-4 w-4 text-[#E3430C]" />
                      Call Waiter
                    </button>
                    <button
                      type="button"
                      disabled={serviceBusy !== null}
                      onClick={() => onSendServiceRequest('water')}
                      className="cf-card flex w-full items-center gap-3 px-4 py-3 text-left text-[13px] font-bold"
                    >
                      <Droplets className="h-4 w-4 text-[#E3430C]" />
                      Request Water
                    </button>
                    <button
                      type="button"
                      disabled={serviceBusy !== null}
                      onClick={() => onSendServiceRequest('bill')}
                      className="cf-card flex w-full items-center gap-3 px-4 py-3 text-left text-[13px] font-bold"
                    >
                      <Receipt className="h-4 w-4 text-[#E3430C]" />
                      Request Bill
                    </button>
                  </>
                )}
                {serviceFeedback && (
                  <p className="rounded-xl bg-[#FEC28E]/40 px-3 py-2 text-[12px] font-semibold text-[#733F32]">
                    {serviceFeedback}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setGamesOpen(true);
                  }}
                  className="cf-card flex w-full items-center gap-3 px-4 py-3 text-left text-[13px] font-bold"
                >
                  <Gamepad2 className="h-4 w-4 text-[#E3430C]" />
                  Mini Games (Tic-Tac-Toe &amp; UNO)
                </button>
                <Link
                  href="/scan"
                  className="cf-card flex w-full items-center gap-3 px-4 py-3 text-[13px] font-bold"
                >
                  <ScanLine className="h-4 w-4 text-[#E3430C]" />
                  Scan Another Table QR
                </Link>
              </div>
            </div>

            <p className="text-[11px] text-[#8F8782]">Powered by QR Dine</p>
          </div>
        </div>
      )}

      {/* Offers & Coupons Sheet */}
      {offersOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#140905]/50 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setOffersOpen(false)}
        >
          <div
            className="max-h-[88dvh] w-full max-w-[440px] overflow-y-auto overscroll-contain rounded-t-[26px] bg-[#FDEFE2] p-5 text-[#140905] shadow-2xl sm:rounded-[26px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[18px] font-extrabold">Offers &amp; Coupons</h2>
              <button
                type="button"
                onClick={() => setOffersOpen(false)}
                className="cf-icon-btn flex h-8 w-8 items-center justify-center rounded-full"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {activeCoupons.length === 0 ? (
              <div className="cf-card p-6 text-center text-[13px] text-[#7B716A]">
                No active coupons right now. Check back soon!
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeCoupons.map((cp) => (
                  <div key={cp.code} className="cf-card flex items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-mono text-[13px] font-extrabold text-[#E3430C]">{cp.code}</p>
                      <p className="text-[12.5px] font-semibold text-[#140905]">{cp.title}</p>
                      {cp.min_order_poisha > 0 && (
                        <p className="text-[11px] text-[#7B716A]">
                          Min order {fmt(cp.min_order_poisha)}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCoupon(cp.code);
                        setOffersOpen(false);
                        setCheckoutOpen(true);
                      }}
                      className="cf-flame-btn rounded-full px-3.5 py-2 text-[12px] font-bold"
                    >
                      Apply
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Profile, Recent Orders & Table Service Sheet */}
      {serviceOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#140905]/50 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setServiceOpen(false)}
        >
          <div
            className="max-h-[88dvh] w-full max-w-[440px] space-y-4 overflow-y-auto overscroll-contain rounded-t-[26px] bg-[#FDEFE2] p-5 text-[#140905] shadow-2xl sm:rounded-[26px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[18px] font-extrabold">
                  {signedInUser?.fullName || 'Guest Account'}
                </h2>
                <p className="text-[12px] text-[#7B716A]">
                  {signedInUser?.email || (tableNumber ? `Dining at Table ${tableNumber}` : 'Browsing menu')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setServiceOpen(false)}
                className="cf-icon-btn flex h-8 w-8 items-center justify-center rounded-full"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {tableId && (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={serviceBusy !== null}
                  onClick={() => onSendServiceRequest('call_waiter')}
                  className="cf-card flex flex-col items-center gap-1.5 py-3 text-[11.5px] font-bold"
                >
                  <Bell className="h-4 w-4 text-[#E3430C]" />
                  Waiter
                </button>
                <button
                  type="button"
                  disabled={serviceBusy !== null}
                  onClick={() => onSendServiceRequest('water')}
                  className="cf-card flex flex-col items-center gap-1.5 py-3 text-[11.5px] font-bold"
                >
                  <Droplets className="h-4 w-4 text-[#E3430C]" />
                  Water
                </button>
                <button
                  type="button"
                  disabled={serviceBusy !== null}
                  onClick={() => onSendServiceRequest('bill')}
                  className="cf-card flex flex-col items-center gap-1.5 py-3 text-[11.5px] font-bold"
                >
                  <Receipt className="h-4 w-4 text-[#E3430C]" />
                  Bill
                </button>
              </div>
            )}

            {serviceFeedback && (
              <p className="rounded-xl bg-[#FEC28E]/40 px-3 py-2 text-center text-[12px] font-semibold text-[#733F32]">
                {serviceFeedback}
              </p>
            )}

            {recentTokens.length > 0 && (
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.04em] text-[#733F32]">
                  <History className="h-3.5 w-3.5" />
                  Recent Orders
                </p>
                {recentTokens.slice(0, 4).map((tok, i) => (
                  <Link
                    key={tok}
                    href={`/track/${encodeURIComponent(tok)}?theme=crispy_flame_cream`}
                    className="cf-card flex items-center justify-between px-4 py-2.5 text-[13px] font-semibold"
                  >
                    <span>Order #{i + 1} · Track Live</span>
                    <ChevronRight className="h-4 w-4 text-[#E3430C]" />
                  </Link>
                ))}
              </div>
            )}

            <Link
              href={
                signedInUser
                  ? '/customer/orders?theme=crispy_flame_cream'
                  : '/login?theme=crispy_flame_cream'
              }
              className="cf-flame-btn flex h-11 w-full items-center justify-center gap-2 rounded-full text-[13.5px] font-bold"
            >
              <span>{signedInUser ? 'My Order History' : 'Sign In / Create Account'}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}
      <MiniGamesModal
        open={gamesOpen}
        onClose={() => setGamesOpen(false)}
        theme="crispy_flame_cream"
        restaurantName={restaurant.name}
        menuFoods={items.map((i) => ({ id: i.id, name: i.name, imageUrl: i.image_url }))}
      />
    </div>
  );
}
