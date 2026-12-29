'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  SlidersHorizontal,
  Bell,
  Heart,
  Plus,
  Minus,
  Clock,
  Star,
  Home,
  ShoppingBag,
  Receipt,
  User,
  ChevronLeft,
  X,
  Check,
  AlertCircle,
  Tag,
  Droplets,
  UtensilsCrossed,
  Flame,
  Leaf,
  Loader2,
  Banknote,
  CreditCard,
  Wallet,
  History,
  ChevronRight,
  ScanLine,
  Gamepad2,
} from 'lucide-react';
import { MiniGamesModal } from '@/components/games/MiniGamesModal';

export interface MenuVariant {
  id: string;
  name: string;
  price_delta_poisha: number;
  is_default: boolean;
}

export interface MenuAddon {
  id: string;
  name: string;
  price_poisha: number;
  max_quantity: number;
}

export interface MenuItemData {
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
  variants: MenuVariant[];
  addons: MenuAddon[];
}

export interface MenuCategoryData {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
}

export interface RestaurantSettingsData {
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

export interface RestaurantInfoData {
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

export interface ActiveCouponData {
  code: string;
  title: string;
  discount_type: string;
  discount_value: number;
  min_order_poisha: number;
}

export interface CartEntryData {
  key: string;
  item: MenuItemData;
  variant?: MenuVariant;
  addons: MenuAddon[];
  quantity: number;
  note?: string;
}

export interface FreshMarketMenuProps {
  restaurant: RestaurantInfoData;
  settings: RestaurantSettingsData;
  categories: MenuCategoryData[];
  items: MenuItemData[];
  activeCoupons: ActiveCouponData[];
  tableId: string | null;
  tableNumber: string | null;
  cart: CartEntryData[];
  favorites: Set<string>;
  recentTokens: string[];
  signedInUser: { fullName?: string; phone?: string; email?: string } | null;
  serviceFeedback: string;
  serviceBusy: string | null;
  onToggleFavorite: (itemId: string) => void;
  onAddToCart: (
    item: MenuItemData,
    variant?: MenuVariant,
    addons?: MenuAddon[],
    note?: string,
    quantity?: number
  ) => void;
  onUpdateQty: (key: string, delta: number) => void;
  onOrderPlaced: (orderAccessToken: string, gatewayUrl?: string) => void;
  onSendServiceRequest: (requestType: 'call_waiter' | 'water' | 'bill') => void;
}

function fmt(poisha: number) {
  return (
    '৳' +
    (poisha / 100).toLocaleString('en-BD', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })
  );
}

function getCategoryEmoji(name: string): string {
  const n = name.toLowerCase();
  if (/burger|slider/.test(n)) return '🍔';
  if (/pizza|flatbread/.test(n)) return '🍕';
  if (/sandwich|wrap|sub|roll|panini/.test(n)) return '🥪';
  if (/pasta|noodle|spaghetti|ramen/.test(n)) return '🍝';
  if (/grill|kebab|bbq|steak|chicken|roast|tikka/.test(n)) return '🍢';
  if (/starter|salad|appetizer|side|fries|soup/.test(n)) return '🥗';
  if (/drink|beverage|coffee|tea|juice|shake|smoothie|mocktail/.test(n)) return '🥤';
  if (/dessert|cake|sweet|ice cream|pastry|bakery/.test(n)) return '🍰';
  if (/biryani|rice|polao|curry|main|signature|feast/.test(n)) return '🍛';
  return '🍽️';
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
  return `fm-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function spiceLabel(level: number): string {
  if (level <= 0) return 'Mild';
  if (level === 1) return 'Light';
  if (level === 2) return 'Medium';
  return 'Hot';
}

function pseudoRating(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) % 100;
  return (4.5 + (hash % 5) * 0.1).toFixed(1);
}

function pseudoReviews(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 17 + id.charCodeAt(i)) % 25;
  return `${(1.1 + hash * 0.1).toFixed(1)}k`;
}

function FreshMarketDetailSheet({
  item,
  categoryName,
  isFavorite,
  orderingEnabled,
  onToggleFavorite,
  onClose,
  onAdd,
  onOrderNow,
}: {
  item: MenuItemData;
  categoryName: string;
  isFavorite: boolean;
  orderingEnabled: boolean;
  onToggleFavorite: () => void;
  onClose: () => void;
  onAdd: (variant?: MenuVariant, addons?: MenuAddon[], note?: string, qty?: number) => void;
  onOrderNow: (variant?: MenuVariant, addons?: MenuAddon[], note?: string, qty?: number) => void;
}) {
  const defaultVariant = item.variants.find((v) => v.is_default) ?? item.variants[0];
  const [selectedVariant, setSelectedVariant] = useState<MenuVariant | undefined>(defaultVariant);
  const [selectedAddons, setSelectedAddons] = useState<MenuAddon[]>([]);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [expandedDesc, setExpandedDesc] = useState(false);

  const unitPrice = getUnitPrice(item, selectedVariant, selectedAddons);
  const totalPrice = unitPrice * qty;
  const soldOut =
    item.availability_status === 'sold_out' ||
    item.availability_status === 'temporarily_unavailable';
  const prepMin = Math.max(4, Math.round(item.preparation_minutes * 0.35));
  const cookMin = Math.max(5, item.preparation_minutes - prepMin);

  const fullDesc =
    item.description ||
    `Freshly prepared ${item.name.toLowerCase()} crafted with quality ingredients, balanced spices, and served hot straight from the kitchen.`;
  const needsMore = fullDesc.length > 115;
  const truncatedDesc = needsMore
    ? fullDesc.slice(0, 115).replace(/\s+\S*$/, '').trimEnd() + '… '
    : fullDesc + ' ';
  const shownDesc = expandedDesc ? fullDesc + ' ' : truncatedDesc;

  function toggleAddon(addon: MenuAddon) {
    setSelectedAddons((prev) =>
      prev.some((a) => a.id === addon.id)
        ? prev.filter((a) => a.id !== addon.id)
        : [...prev, addon]
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${item.name} details`}
      className="fm-mint-stage fixed inset-0 z-50 flex flex-col text-[#1C1C1C]"
    >
      <div className="mx-auto flex h-full w-full max-w-[490px] flex-col">
        {/* Top Bar */}
        <div className="flex h-[62px] shrink-0 items-center justify-between px-4">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to menu"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#1C1C1C] shadow-[0_2px_10px_rgba(0,0,0,0.06)] transition active:scale-95"
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={2.2} />
          </button>
          <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-[#1C1C1C]">
            Product Details
          </h2>
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={isFavorite ? 'Remove favorite' : 'Add favorite'}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.06)] transition active:scale-95"
          >
            <Heart
              className="h-4.5 w-4.5"
              fill={isFavorite ? '#DA2124' : 'none'}
              stroke={isFavorite ? '#DA2124' : '#1C1C1C'}
              strokeWidth={2}
            />
          </button>
        </div>

        {/* Hero Circular Dish Stage */}
        <div className="flex shrink-0 items-center justify-center px-6 pb-5 pt-2">
          {item.image_url ? (
            <img
              src={item.image_url}
              alt={item.name}
              className="h-[200px] w-[200px] rounded-full border-4 border-white object-cover shadow-[0_18px_36px_rgba(29,78,30,0.16)] sm:h-[225px] sm:w-[225px]"
            />
          ) : (
            <div className="flex h-[184px] w-[184px] items-center justify-center rounded-full border-4 border-white bg-[#E6F3E5] shadow-[0_18px_36px_rgba(29,78,30,0.12)]">
              <span className="text-[76px] leading-none" aria-hidden="true">
                {getCategoryEmoji(categoryName || item.name)}
              </span>
            </div>
          )}
        </div>

        {/* Curved White Content Sheet */}
        <div className="flex min-h-0 flex-1 flex-col rounded-t-[32px] bg-white shadow-[0_-8px_30px_rgba(0,0,0,0.05)]">
          <div className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-5 pb-6 pt-6">
            {/* Title + Quantity Stepper */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-[#1C1C1C]">
                  {item.name}
                </h3>
                <p className="mt-0.5 text-[12px] font-medium text-[#767676]">
                  {categoryName || 'Signature Dish'}
                  {soldOut ? ' · Sold out' : ''}
                </p>
              </div>
              <div className="inline-flex shrink-0 items-center gap-3 rounded-full border border-[#EAEAEA] bg-[#F7F8F7] p-1">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#1C1C1C] shadow-xs transition active:scale-95"
                >
                  <Minus className="h-3.5 w-3.5" strokeWidth={2.4} />
                </button>
                <span className="min-w-[16px] text-center text-[15px] font-semibold tabular-nums text-[#1C1C1C]">
                  {qty}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQty((q) => q + 1)}
                  className="fm-green-grad flex h-7 w-7 items-center justify-center rounded-full transition"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.6} />
                </button>
              </div>
            </div>

            {/* 4-Column Specs Row */}
            <div className="grid grid-cols-4 divide-x divide-[#EAEAEA] rounded-[16px] border border-[#F0F0F0] bg-[#FAFAFA] py-3 text-center">
              <div className="px-1">
                <p className="text-[11px] text-[#767676]">Rating</p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-[13px] font-semibold text-[#1C1C1C]">
                  <Star className="h-3.5 w-3.5 fill-[#FFC10B] text-[#FFC10B]" />
                  {pseudoRating(item.id)}
                </p>
              </div>
              <div className="px-1">
                <p className="text-[11px] text-[#767676]">Prep</p>
                <p className="mt-0.5 text-[13px] font-semibold text-[#1C1C1C]">{prepMin} Min</p>
              </div>
              <div className="px-1">
                <p className="text-[11px] text-[#767676]">Cooking</p>
                <p className="mt-0.5 text-[13px] font-semibold text-[#1C1C1C]">{cookMin} Min</p>
              </div>
              <div className="px-1">
                <p className="text-[11px] text-[#767676]">Total</p>
                <p className="mt-0.5 text-[13px] font-semibold text-[#1C1C1C]">
                  {item.preparation_minutes} Min
                </p>
              </div>
            </div>

            {/* Description */}
            <div>
              <h4 className="text-[16px] font-semibold text-[#1C1C1C]">Description</h4>
              <p className="mt-1.5 text-[13.5px] leading-[1.55] text-[#545454]">
                {shownDesc}
                {needsMore && (
                  <button
                    type="button"
                    onClick={() => setExpandedDesc((prev) => !prev)}
                    className="font-semibold text-[#03A601]"
                  >
                    {expandedDesc ? 'Show less' : 'Read more…'}
                  </button>
                )}
              </p>
            </div>

            {/* 4 Pastel Highlight Tiles matching Dribbble shot */}
            <div className="grid grid-cols-4 gap-2.5">
              <div className="fm-tile-peach rounded-[14px] p-2.5 text-center">
                <p className="text-[10.5px] font-medium text-[#5B5B5B]">Spice</p>
                <p className="mt-1 text-[12.5px] font-bold text-[#1C1C1C]">
                  {spiceLabel(item.spicy_level)}
                </p>
              </div>
              <div className="fm-tile-lime rounded-[14px] p-2.5 text-center">
                <p className="text-[10.5px] font-medium text-[#5B5B5B]">Ready</p>
                <p className="mt-1 text-[12.5px] font-bold text-[#1C1C1C]">
                  {item.preparation_minutes}m
                </p>
              </div>
              <div className="fm-tile-mint rounded-[14px] p-2.5 text-center">
                <p className="text-[10.5px] font-medium text-[#5B5B5B]">Diet</p>
                <p className="mt-1 truncate text-[12.5px] font-bold capitalize text-[#1C1C1C]">
                  {item.dietary_labels[0] || 'Fresh'}
                </p>
              </div>
              <div className="fm-tile-periwinkle rounded-[14px] p-2.5 text-center">
                <p className="text-[10.5px] font-medium text-[#5B5B5B]">Portion</p>
                <p className="mt-1 truncate text-[12.5px] font-bold text-[#1C1C1C]">
                  {selectedVariant?.name || 'Regular'}
                </p>
              </div>
            </div>

            {/* Variants */}
            {item.variants.length > 0 && (
              <div>
                <h4 className="mb-2 text-[14px] font-semibold text-[#1C1C1C]">Choose Size</h4>
                <div className="flex flex-wrap gap-2">
                  {item.variants.map((v) => {
                    const active = selectedVariant?.id === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariant(v)}
                        className={`rounded-full px-4 py-2 text-[13px] font-semibold transition ${
                          active
                            ? 'fm-green-grad'
                            : 'border border-[#EAEAEA] bg-[#F6F6F6] text-[#1C1C1C]'
                        }`}
                      >
                        {v.name}
                        {v.price_delta_poisha !== 0 &&
                          ` (${v.price_delta_poisha > 0 ? '+' : ''}${fmt(v.price_delta_poisha)})`}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Add-ons */}
            {item.addons.length > 0 && (
              <div>
                <h4 className="mb-2 text-[14px] font-semibold text-[#1C1C1C]">Add-ons</h4>
                <div className="space-y-2">
                  {item.addons.map((a) => {
                    const active = selectedAddons.some((s) => s.id === a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => toggleAddon(a)}
                        className={`flex min-h-[44px] w-full items-center justify-between rounded-[14px] border px-3.5 py-2 text-left text-[13px] transition ${
                          active
                            ? 'border-[#03A601] bg-[#E4F7E3] font-semibold text-[#1C1C1C]'
                            : 'border-[#EAEAEA] bg-[#FAFAFA] text-[#1C1C1C]'
                        }`}
                      >
                        <span>{a.name}</span>
                        <span className="font-semibold tabular-nums text-[#03A601]">
                          +{fmt(a.price_poisha)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Special Instructions */}
            <div>
              <label
                htmlFor="fm-item-note"
                className="mb-1.5 block text-[14px] font-semibold text-[#1C1C1C]"
              >
                Special Request
              </label>
              <input
                id="fm-item-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="No onions, extra spicy, sauce on side…"
                className="h-11 w-full rounded-full border border-[#EAEAEA] bg-[#F6F6F6] px-4 text-[13px] text-[#1C1C1C] placeholder:text-[#8A8A8A] focus:border-[#03A601] focus:outline-none"
              />
            </div>
          </div>

          {/* Sticky Bottom Action Bar */}
          <div className="flex shrink-0 items-center justify-between gap-4 border-t border-[#F0F0F0] bg-white px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3.5">
            <div>
              <p className="text-[12px] font-medium text-[#5B5B5B]">Price</p>
              <p className="text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums text-[#1C1C1C]">
                {fmt(totalPrice)}
              </p>
            </div>
            <div className="flex flex-1 items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={soldOut || !orderingEnabled}
                aria-label="Add to cart"
                onClick={() => onAdd(selectedVariant, selectedAddons, note.trim() || undefined, qty)}
                className="fm-green-grad flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-full disabled:opacity-45"
              >
                <ShoppingBag className="h-5 w-5" strokeWidth={2.1} />
              </button>
              <button
                type="button"
                disabled={soldOut || !orderingEnabled}
                onClick={() =>
                  onOrderNow(selectedVariant, selectedAddons, note.trim() || undefined, qty)
                }
                className="fm-green-grad h-[50px] flex-1 max-w-[200px] rounded-full px-6 text-[15px] font-semibold disabled:opacity-45"
              >
                {soldOut ? 'Sold Out' : !orderingEnabled ? 'Paused' : 'Order Now'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FreshMarketCheckoutSheet({
  restaurant,
  settings,
  tableId,
  tableNumber,
  cart,
  activeCoupons,
  initialCoupon,
  signedInUser,
  onClose,
  onUpdateQty,
  onPlaced,
}: {
  restaurant: RestaurantInfoData;
  settings: RestaurantSettingsData;
  tableId: string | null;
  tableNumber: string | null;
  cart: CartEntryData[];
  activeCoupons: ActiveCouponData[];
  initialCoupon: string;
  signedInUser: { fullName?: string; phone?: string; email?: string } | null;
  onClose: () => void;
  onUpdateQty: (key: string, delta: number) => void;
  onPlaced: (token: string, gatewayUrl?: string) => void;
}) {
  const defaultMethod = settings.allow_cash_payment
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Your Cart"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] md:items-center md:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-[490px] flex-col overflow-hidden rounded-t-[28px] bg-[#F6F6F6] text-[#1C1C1C] shadow-2xl md:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#EAEAEA] bg-white px-5 py-4">
          <div>
            <h2 className="text-[18px] font-semibold text-[#1C1C1C]">Your Cart</h2>
            <p className="text-[12px] text-[#767676]">
              {tableNumber ? `Table ${tableNumber}` : 'Counter / Takeaway'} · {restaurant.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F2F2F2] text-[#1C1C1C]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form
          onSubmit={submitOrder}
          className="no-scrollbar flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-4"
        >
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[14px] bg-red-50 p-3 text-[13px] text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {cart.length === 0 ? (
            <div className="fm-card px-5 py-10 text-center">
              <ShoppingBag className="mx-auto h-8 w-8 text-[#8A8A8A]" />
              <p className="mt-2 text-[14px] font-medium text-[#545454]">Your cart is empty.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {cart.map((ci) => {
                const unit = getUnitPrice(ci.item, ci.variant, ci.addons);
                return (
                  <div
                    key={ci.key}
                    className="fm-card flex items-center justify-between gap-3 p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-[#1C1C1C]">
                        {ci.item.name}
                      </p>
                      {(ci.variant || ci.addons.length > 0) && (
                        <p className="truncate text-[12px] text-[#767676]">
                          {[ci.variant?.name, ...ci.addons.map((a) => a.name)]
                            .filter(Boolean)
                            .join(', ')}
                        </p>
                      )}
                      <p className="mt-0.5 text-[13px] font-bold tabular-nums text-[#03A601]">
                        {fmt(unit * ci.quantity)}
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-2.5 rounded-full border border-[#EAEAEA] bg-[#F7F8F7] p-1">
                      <button
                        type="button"
                        aria-label={`Decrease ${ci.item.name}`}
                        onClick={() => onUpdateQty(ci.key, -1)}
                        className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#1C1C1C] shadow-xs"
                      >
                        <Minus className="h-3 w-3" strokeWidth={2.4} />
                      </button>
                      <span className="min-w-[14px] text-center text-[13px] font-bold tabular-nums">
                        {ci.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase ${ci.item.name}`}
                        onClick={() => onUpdateQty(ci.key, 1)}
                        className="fm-green-grad flex h-6 w-6 items-center justify-center rounded-full"
                      >
                        <Plus className="h-3 w-3" strokeWidth={2.6} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Coupon */}
          <div className="fm-card space-y-2.5 p-4">
            <label className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[#767676]">
              Voucher / Promo Code
            </label>
            <input
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              placeholder="Enter promo code (optional)"
              className="h-10 w-full rounded-full border border-[#EAEAEA] bg-[#F6F6F6] px-4 font-mono text-[13px] uppercase text-[#1C1C1C] placeholder:font-sans placeholder:normal-case placeholder:text-[#8A8A8A] focus:border-[#03A601] focus:outline-none"
            />
            {activeCoupons.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {activeCoupons.map((cp) => (
                  <button
                    key={cp.code}
                    type="button"
                    onClick={() => setCouponCode(cp.code)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11.5px] font-semibold transition ${
                      couponCode === cp.code
                        ? 'fm-green-grad'
                        : 'bg-[#E6F3E5] text-[#1D4E1E]'
                    }`}
                  >
                    <Tag className="h-3 w-3" />
                    {cp.code}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Payment Methods */}
          <div className="fm-card space-y-2 p-4">
            <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#767676]">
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
                    className={`flex w-full items-center justify-between rounded-[14px] border px-3.5 py-2.5 text-left transition ${
                      active
                        ? 'border-[#03A601] bg-[#E4F7E3]'
                        : 'border-[#EAEAEA] bg-[#FAFAFA]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="h-4.5 w-4.5 text-[#1D4E1E]" strokeWidth={2} />
                      <div>
                        <p className="text-[13px] font-semibold text-[#1C1C1C]">{opt.label}</p>
                        <p className="text-[11.5px] text-[#767676]">{opt.desc}</p>
                      </div>
                    </div>
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                        active
                          ? 'border-[#03A601] bg-[#03A601] text-white'
                          : 'border-[#D0D5D0] bg-white'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
          </div>

          {/* Guest Details */}
          <div className="fm-card grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-2">
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Your name (optional)"
              className="h-10 rounded-full border border-[#EAEAEA] bg-[#F6F6F6] px-4 text-[13px] text-[#1C1C1C] placeholder:text-[#8A8A8A] focus:border-[#03A601] focus:outline-none"
            />
            <input
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Phone (optional)"
              className="h-10 rounded-full border border-[#EAEAEA] bg-[#F6F6F6] px-4 text-[13px] text-[#1C1C1C] placeholder:text-[#8A8A8A] focus:border-[#03A601] focus:outline-none"
            />
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Order notes for kitchen (optional)"
              className="h-10 rounded-full border border-[#EAEAEA] bg-[#F6F6F6] px-4 text-[13px] text-[#1C1C1C] placeholder:text-[#8A8A8A] focus:border-[#03A601] focus:outline-none sm:col-span-2"
            />
          </div>

          {/* Totals */}
          <div className="fm-card space-y-1.5 p-4 text-[13px]">
            <div className="flex justify-between text-[#545454]">
              <span>Subtotal</span>
              <span className="tabular-nums font-medium">{fmt(subtotal)}</span>
            </div>
            {taxPoisha > 0 && (
              <div className="flex justify-between text-[#545454]">
                <span>VAT / Tax</span>
                <span className="tabular-nums font-medium">{fmt(taxPoisha)}</span>
              </div>
            )}
            {servicePoisha > 0 && (
              <div className="flex justify-between text-[#545454]">
                <span>Service Charge</span>
                <span className="tabular-nums font-medium">{fmt(servicePoisha)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-[#EAEAEA] pt-2 text-[16px] font-bold text-[#1C1C1C]">
              <span>Total</span>
              <span className="tabular-nums">{fmt(grandTotal)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || cart.length === 0}
            className="fm-green-grad flex h-[52px] w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold disabled:opacity-45"
          >
            {loading ? (
              <>
                <Loader2 className="h-4.5 w-4.5 animate-spin" />
                Placing Order…
              </>
            ) : (
              `Place Order · ${fmt(grandTotal)}`
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

export function FreshMarketMenuView({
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
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [dietFilter, setDietFilter] = useState<string>('all');
  const [selectedItem, setSelectedItem] = useState<MenuItemData | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [claimedCoupon, setClaimedCoupon] = useState('');
  const [serviceOpen, setServiceOpen] = useState(false);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'home' | 'faves'>('home');
  const [toast, setToast] = useState('');

  const categoryMap = useMemo(() => {
    const map = new Map<string, MenuCategoryData>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const totalBagCount = useMemo(() => cart.reduce((s, ci) => s + ci.quantity, 0), [cart]);
  const orderingEnabled = restaurant.orderingEnabled;
  const estPrep =
    (settings.default_prep_minutes || 15) +
    (restaurant.operational_status === 'busy' ? restaurant.busy_extra_prep_minutes || 0 : 0);

  const displayedItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (activeTab === 'faves' && !favorites.has(item.id)) return false;
      if (activeTab === 'home' && activeCategory !== 'all' && !q && item.category_id !== activeCategory) {
        return false;
      }
      if (dietFilter === 'veg') {
        const isVeg = item.dietary_labels.some((d) => /veg/i.test(d));
        if (!isVeg) return false;
      } else if (dietFilter === 'spicy') {
        if (item.spicy_level <= 0) return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q) ||
        item.dietary_labels.some((d) => d.toLowerCase().includes(q))
      );
    });
  }, [items, activeTab, favorites, activeCategory, dietFilter, searchQuery]);

  const greetingName = signedInUser?.fullName?.trim().split(/\s+/)[0] || 'Guest';
  const heroCoupon = activeCoupons[0];

  function flashToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2200);
  }

  return (
    <div className="fm-shell min-h-screen pb-28 text-[#1C1C1C]">
      <div className="mx-auto max-w-[490px] px-4 pt-3 md:max-w-[920px]">
        {/* Top Greeting / Table Header */}
        <header className="flex items-center justify-between gap-3 py-2">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              aria-label="Back to QR Dine home"
              className="flex h-[42px] w-[42px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#DCEDD9] text-[16px] font-bold text-[#1D4E1E] shadow-xs"
            >
              {restaurant.logo_url ? (
                <img src={restaurant.logo_url} alt={restaurant.name} className="h-full w-full object-cover" />
              ) : (
                restaurant.name.slice(0, 1).toUpperCase()
              )}
            </Link>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold text-[#1C1C1C]">
                Hello {greetingName}
              </p>
              <p className="truncate text-[12px] text-[#5B5B5B]">
                {restaurant.name}
                {tableNumber ? ` · Table ${tableNumber}` : ` · ~${estPrep} min`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/scan"
              aria-label="Scan QR code"
              className="flex h-[40px] w-[40px] items-center justify-center rounded-full bg-white text-[#1C1C1C] shadow-[0_2px_10px_rgba(0,0,0,0.05)]"
            >
              <ScanLine className="h-4.5 w-4.5" strokeWidth={1.9} />
            </Link>
            <button
              type="button"
              onClick={() => setServiceOpen(true)}
              aria-label="Table service and recent orders"
              className="relative flex h-[40px] w-[40px] items-center justify-center rounded-full bg-white text-[#1C1C1C] shadow-[0_2px_10px_rgba(0,0,0,0.05)]"
            >
              <Bell className="h-4.5 w-4.5" strokeWidth={1.9} />
              {(recentTokens.length > 0 || Boolean(tableId)) && (
                <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#DA2124]" />
              )}
            </button>
          </div>
        </header>

        {/* Search + Circular Green Filter Button */}
        <div className="mt-3 flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#545454]"
              strokeWidth={1.9}
            />
            <input
              id="fm-menu-search"
              name="menuSearch"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search food…"
              aria-label="Search food"
              className="h-[48px] w-full rounded-full bg-white pl-11 pr-9 text-[14px] text-[#1C1C1C] shadow-[0_2px_12px_rgba(0,0,0,0.04)] placeholder:text-[#8A8A8A] focus:outline-none focus:ring-2 focus:ring-[#03A601]/40"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[#F0F0F0] text-[#545454]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            aria-label="Toggle dietary filters"
            onClick={() => setShowFilters((s) => !s)}
            className="fm-green-grad flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-full"
          >
            <SlidersHorizontal className="h-4.5 w-4.5" strokeWidth={2.1} />
          </button>
        </div>

        {/* Optional Dietary Filter Strip */}
        {showFilters && (
          <div className="mt-2.5 flex items-center gap-2">
            {[
              { id: 'all', label: 'All Dishes' },
              { id: 'veg', label: 'Veg', icon: Leaf },
              { id: 'spicy', label: 'Spicy', icon: Flame },
            ].map((f) => {
              const active = dietFilter === f.id;
              const Icon = f.icon;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDietFilter(f.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition ${
                    active
                      ? 'fm-green-grad'
                      : 'border border-[#EAEAEA] bg-white text-[#545454]'
                  }`}
                >
                  {Icon && <Icon className="h-3.5 w-3.5" />}
                  {f.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Toast / Service Notice */}
        {(serviceFeedback || toast) && (
          <div
            role="status"
            className="mt-3 flex items-center gap-2 rounded-full bg-[#1D4E1E] px-4 py-2 text-[13px] font-semibold text-white"
          >
            <Check className="h-4 w-4 text-[#05CA01]" strokeWidth={2.6} />
            {serviceFeedback || toast}
          </div>
        )}

        {!orderingEnabled && (
          <div className="mt-3 rounded-[16px] border border-amber-200 bg-amber-50 px-4 py-2.5 text-[13px] font-medium text-amber-800">
            {restaurant.pause_reason || 'Ordering is temporarily paused. You can still browse the menu.'}
          </div>
        )}

        {/* Top-Level Pill Category Tabs */}
        <div className="no-scrollbar -mx-4 mt-4 flex items-center gap-2.5 overflow-x-auto px-4 pb-1">
          {[{ id: 'all', name: 'All' }, ...categories].map((cat) => {
            const active = activeTab === 'home' && activeCategory === cat.id && !searchQuery.trim();
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setActiveTab('home');
                  setActiveCategory(cat.id);
                  setSearchQuery('');
                }}
                className={`h-[38px] shrink-0 rounded-full px-5 text-[13px] font-semibold transition ${
                  active
                    ? 'fm-green-grad'
                    : 'border border-[#EAEAEA] bg-white text-[#1C1C1C] shadow-[0_2px_8px_rgba(0,0,0,0.03)]'
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>

        {/* Visual Circular Food Medallions Strip */}
        {categories.length > 0 && activeTab === 'home' && (
          <div className="no-scrollbar -mx-4 mt-4 flex items-start gap-4 overflow-x-auto px-4 pb-1">
            {categories.map((cat) => {
              const active = activeCategory === cat.id && !searchQuery.trim();
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setActiveCategory(cat.id);
                    setSearchQuery('');
                  }}
                  className="flex shrink-0 flex-col items-center gap-1.5"
                >
                  <span
                    className={`flex h-[56px] w-[56px] items-center justify-center rounded-full text-[26px] transition ${
                      active
                        ? 'bg-[#D7F4D5] ring-2 ring-[#03A601]'
                        : 'bg-[#E6F3E5]'
                    }`}
                  >
                    {getCategoryEmoji(cat.name)}
                  </span>
                  <span
                    className={`max-w-[68px] truncate text-[11px] ${
                      active ? 'font-bold text-[#03A601]' : 'font-medium text-[#1C1C1C]'
                    }`}
                  >
                    {cat.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Dark Forest Green Promo Hero Banner */}
        {activeTab === 'home' && (
          <section className="mt-5">
            <div className="fm-banner-forest relative overflow-hidden rounded-[22px] p-5 text-white shadow-[0_10px_24px_rgba(15,47,16,0.18)]">
              <div className="relative z-10 max-w-[60%] space-y-2 pr-2">
                <h2 className="text-[16px] font-semibold leading-[1.28] tracking-[-0.01em] text-white sm:text-[20px]">
                  {heroCoupon
                    ? heroCoupon.title
                    : 'Freshly prepared dishes, served right to your table'}
                </h2>
                <p className="text-[12px] text-white/80">
                  {heroCoupon
                    ? `Use code ${heroCoupon.code} · ${
                        heroCoupon.discount_type === 'percentage'
                          ? `${heroCoupon.discount_value}% off`
                          : `${fmt(heroCoupon.discount_value)} off`
                      }`
                    : `Estimated prep time ~${estPrep} mins · Order straight from QR`}
                </p>
                <div className="pt-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (heroCoupon) {
                        setClaimedCoupon(heroCoupon.code);
                        flashToast(`Coupon ${heroCoupon.code} applied to cart!`);
                      } else {
                        setActiveCategory('all');
                        document
                          .getElementById('fm-popular-grid')
                          ?.scrollIntoView({ behavior: 'smooth' });
                      }
                    }}
                    className="inline-flex h-[36px] items-center rounded-full bg-white px-5 text-[12.5px] font-semibold text-[#0F2F10] shadow-xs transition active:scale-95"
                  >
                    {heroCoupon ? 'Claim Now' : 'Order Now'}
                  </button>
                </div>
              </div>

              {/* Right Organic Visual Accent */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-4 top-1/2 flex h-[132px] w-[132px] -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-[64px] sm:h-[156px] sm:w-[156px]"
              >
                {restaurant.banner_url ? (
                  <img
                    src={restaurant.banner_url}
                    alt=""
                    className="h-full w-full rounded-full object-cover opacity-90"
                  />
                ) : (
                  '🥗'
                )}
              </div>
            </div>

            {/* Banner Pagination Dots */}
            <div className="mt-2.5 flex items-center justify-center gap-1.5" aria-hidden="true">
              <span className="h-1.5 w-5 rounded-full bg-[#03A601]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#D0D5D0]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#D0D5D0]" />
            </div>
          </section>
        )}

        {/* Mini Games Launcher — Food Tic-Tac-Toe */}
        {activeTab === 'home' && (
          <button
            type="button"
            onClick={() => setGamesOpen(true)}
            className="fm-card mt-4 flex w-full items-center justify-between gap-3 border border-[#DCE9DB] p-3.5 text-left transition hover:border-[#03A601]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[#E4F7E3] text-[22px]">
                🍕
              </div>
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.05em] text-[#03A601]">
                  <Gamepad2 className="h-3.5 w-3.5" />
                  Mini Games · Play While You Wait
                </p>
                <p className="truncate text-[14.5px] font-bold text-[#1C1C1C]">
                  Food Tic-Tac-Toe &amp; UNO
                </p>
                <p className="truncate text-[11.5px] text-[#545454]">
                  108-card UNO &amp; {restaurant.name}&apos;s dishes vs Bots or Friends
                </p>
              </div>
            </div>
            <span className="fm-green-grad shrink-0 rounded-full px-3.5 py-2 text-[12px] font-semibold">
              Play
            </span>
          </button>
        )}

        {/* Section Header + 2-Column Dish Grid */}
        <section id="fm-popular-grid" className="mt-5">
          <div className="mb-3 flex items-center justify-between">
            <h1 className="text-[18px] font-semibold tracking-[-0.015em] text-[#1C1C1C]">
              {activeTab === 'faves'
                ? 'Your Favorites'
                : activeCategory === 'all'
                  ? 'Popular Dishes'
                  : categoryMap.get(activeCategory)?.name || 'Menu'}
            </h1>
            {activeCategory !== 'all' || activeTab === 'faves' ? (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('home');
                  setActiveCategory('all');
                }}
                className="text-[13px] font-medium text-[#545454] hover:text-[#03A601]"
              >
                See all
              </button>
            ) : (
              <span className="text-[12.5px] font-medium text-[#767676]">
                {displayedItems.length} dishes
              </span>
            )}
          </div>

          {displayedItems.length === 0 ? (
            <div className="fm-card px-6 py-12 text-center">
              <UtensilsCrossed className="mx-auto h-8 w-8 text-[#03A601]" strokeWidth={1.7} />
              <p className="mt-3 text-[16px] font-semibold text-[#1C1C1C]">No Dishes Found</p>
              <p className="mt-1 text-[13px] text-[#767676]">
                {activeTab === 'faves'
                  ? 'Tap the heart on any dish to save it here.'
                  : 'Try another search term or switch categories above.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3">
              {displayedItems.map((item) => {
                const soldOut =
                  item.availability_status === 'sold_out' ||
                  item.availability_status === 'temporarily_unavailable';
                const isFav = favorites.has(item.id);
                const catName = categoryMap.get(item.category_id)?.name || '';
                const inBagQty = cart
                  .filter((ci) => ci.item.id === item.id)
                  .reduce((s, ci) => s + ci.quantity, 0);

                return (
                  <article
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
                    className={`fm-card flex cursor-pointer flex-col p-2 transition active:scale-[0.98] ${
                      soldOut ? 'opacity-65' : ''
                    }`}
                  >
                    {/* Inner Photo Frame */}
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[14px] bg-[#E6F3E5]">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[46px]">
                          {getCategoryEmoji(catName || item.name)}
                        </div>
                      )}

                      {/* Top-Left Glass Prep Badge */}
                      <span className="fm-glass-pill absolute left-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium">
                        <Clock className="h-2.5 w-2.5" strokeWidth={2.2} />
                        {item.preparation_minutes} Mins
                      </span>

                      {/* Top-Right Glass Favorite Circle */}
                      <button
                        type="button"
                        aria-label={isFav ? `Unfavorite ${item.name}` : `Favorite ${item.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(item.id);
                        }}
                        className="fm-glass-pill absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full"
                      >
                        <Heart
                          className="h-3.5 w-3.5"
                          fill={isFav ? '#DA2124' : 'none'}
                          stroke={isFav ? '#DA2124' : '#FFFFFF'}
                          strokeWidth={2.2}
                        />
                      </button>
                    </div>

                    {/* Card Body */}
                    <div className="flex flex-1 flex-col justify-between px-1 pb-1 pt-2.5">
                      <div>
                        <h3 className="truncate text-[14px] font-semibold text-[#1C1C1C]">
                          {item.name}
                        </h3>
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#767676]">
                          <Star className="h-3 w-3 fill-[#FFC10B] text-[#FFC10B]" />
                          <span className="font-semibold text-[#1C1C1C]">
                            {pseudoRating(item.id)}
                          </span>
                          <span>({pseudoReviews(item.id)})</span>
                        </p>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="text-[15px] font-bold tabular-nums text-[#1C1C1C]">
                          {fmt(item.price_poisha)}
                        </span>
                        <button
                          type="button"
                          disabled={soldOut || !orderingEnabled}
                          aria-label={`Add ${item.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (item.variants.length > 0 || item.addons.length > 0) {
                              setSelectedItem(item);
                            } else {
                              onAddToCart(item);
                              flashToast(`Added ${item.name}`);
                            }
                          }}
                          className="fm-green-grad flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-[12px] font-bold disabled:opacity-40"
                        >
                          {inBagQty > 0 ? inBagQty : <Plus className="h-4 w-4" strokeWidth={2.6} />}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Detached Floating White Capsule Bottom Navigation Bar */}
      <nav
        aria-label="Primary navigation"
        className="fm-floating-nav fixed bottom-[calc(14px+env(safe-area-inset-bottom))] left-4 right-4 z-40 mx-auto flex h-[62px] max-w-[400px] items-center justify-between p-1.5"
      >
        <button
          type="button"
          onClick={() => {
            setActiveTab('home');
            setCheckoutOpen(false);
            setServiceOpen(false);
          }}
          className={`flex h-12 items-center justify-center gap-1.5 rounded-full transition ${
            activeTab === 'home'
              ? 'fm-green-grad px-4 text-[11px] font-semibold uppercase tracking-[0.04em]'
              : 'w-12 text-[#2C2C2C]'
          }`}
        >
          <Home className="h-5 w-5" strokeWidth={activeTab === 'home' ? 2.2 : 1.8} />
          {activeTab === 'home' && <span>Home</span>}
        </button>

        <button
          type="button"
          aria-label={`Open cart (${totalBagCount} items)`}
          onClick={() => setCheckoutOpen(true)}
          className="relative flex h-12 w-12 items-center justify-center rounded-full text-[#2C2C2C] transition hover:bg-[#F2F2F2]"
        >
          <ShoppingBag className="h-5 w-5" strokeWidth={1.8} />
          {totalBagCount > 0 && (
            <span className="fm-green-grad absolute right-1.5 top-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-[10px] font-bold">
              {totalBagCount}
            </span>
          )}
        </button>

        <button
          type="button"
          aria-label="Favorites"
          onClick={() => {
            setActiveTab('faves');
            setCheckoutOpen(false);
            setServiceOpen(false);
          }}
          className={`flex h-12 items-center justify-center gap-1.5 rounded-full transition ${
            activeTab === 'faves'
              ? 'fm-green-grad px-4 text-[11px] font-semibold uppercase tracking-[0.04em]'
              : 'w-12 text-[#2C2C2C]'
          }`}
        >
          <Heart className="h-5 w-5" strokeWidth={activeTab === 'faves' ? 2.2 : 1.8} />
          {activeTab === 'faves' && <span>Saved</span>}
        </button>

        <button
          type="button"
          aria-label="Orders and table service"
          onClick={() => setServiceOpen(true)}
          className="flex h-12 w-12 items-center justify-center rounded-full text-[#2C2C2C] transition hover:bg-[#F2F2F2]"
        >
          <Receipt className="h-5 w-5" strokeWidth={1.8} />
        </button>

        <Link
          href="/customer/orders?theme=fresh_market_green"
          aria-label="My Account"
          className="flex h-12 w-12 items-center justify-center rounded-full text-[#2C2C2C] transition hover:bg-[#F2F2F2]"
        >
          <User className="h-5 w-5" strokeWidth={1.8} />
        </Link>
      </nav>

      {/* Product Details Sheet */}
      {selectedItem && (
        <FreshMarketDetailSheet
          item={selectedItem}
          categoryName={categoryMap.get(selectedItem.category_id)?.name || ''}
          isFavorite={favorites.has(selectedItem.id)}
          orderingEnabled={orderingEnabled}
          onToggleFavorite={() => onToggleFavorite(selectedItem.id)}
          onClose={() => setSelectedItem(null)}
          onAdd={(variant, addons, note, qty) => {
            onAddToCart(selectedItem, variant, addons, note, qty);
            setSelectedItem(null);
            flashToast(`Added ${selectedItem.name}`);
          }}
          onOrderNow={(variant, addons, note, qty) => {
            onAddToCart(selectedItem, variant, addons, note, qty);
            setSelectedItem(null);
            setCheckoutOpen(true);
          }}
        />
      )}

      {/* Checkout Sheet */}
      {checkoutOpen && (
        <FreshMarketCheckoutSheet
          restaurant={restaurant}
          settings={settings}
          tableId={tableId}
          tableNumber={tableNumber}
          cart={cart}
          activeCoupons={activeCoupons}
          initialCoupon={claimedCoupon}
          signedInUser={signedInUser}
          onClose={() => setCheckoutOpen(false)}
          onUpdateQty={onUpdateQty}
          onPlaced={onOrderPlaced}
        />
      )}

      {/* Table Service & Recent Orders Sheet */}
      {serviceOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Table Service & Orders"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] md:items-center md:p-4"
          onClick={() => setServiceOpen(false)}
        >
          <div
            className="max-h-[85dvh] w-full max-w-[460px] overflow-y-auto overscroll-contain rounded-t-[28px] bg-[#F6F6F6] p-5 text-[#1C1C1C] shadow-2xl md:rounded-[28px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-[18px] font-semibold text-[#1C1C1C]">Service &amp; Orders</h2>
                <p className="text-[12px] text-[#767676]">
                  {tableNumber ? `Table ${tableNumber}` : restaurant.name}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setServiceOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-xs"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {tableId && (
              <div className="mb-4 grid grid-cols-3 gap-2.5">
                {[
                  { id: 'call_waiter' as const, label: 'Waiter', icon: Bell },
                  { id: 'water' as const, label: 'Water', icon: Droplets },
                  { id: 'bill' as const, label: 'Bill', icon: Receipt },
                ].map((act) => {
                  const Icon = act.icon;
                  const busy = serviceBusy === act.id;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      disabled={Boolean(serviceBusy)}
                      onClick={() => {
                        onSendServiceRequest(act.id);
                        setServiceOpen(false);
                      }}
                      className="fm-card flex flex-col items-center gap-1.5 py-4 text-[12.5px] font-semibold text-[#1C1C1C] transition active:scale-95"
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E4F7E3] text-[#03A601]">
                        {busy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Icon className="h-4.5 w-4.5" strokeWidth={2} />
                        )}
                      </span>
                      {act.label}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setServiceOpen(false);
                setGamesOpen(true);
              }}
              className="fm-card flex w-full items-center justify-between p-3.5 text-left text-[13.5px] font-semibold text-[#1C1C1C]"
            >
              <span className="flex items-center gap-2.5">
                <Gamepad2 className="h-4.5 w-4.5 text-[#03A601]" />
                Play Food Tic-Tac-Toe
              </span>
              <ChevronRight className="h-4 w-4 text-[#8A8A8A]" />
            </button>

            <div className="fm-card p-4">
              <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.04em] text-[#767676]">
                <History className="h-3.5 w-3.5" />
                Recent Orders
              </p>
              {recentTokens.length === 0 ? (
                <p className="py-3 text-[13px] text-[#767676]">
                  Orders placed from this device will appear here.
                </p>
              ) : (
                <div className="divide-y divide-[#F0F0F0]">
                  {recentTokens.map((tok, i) => (
                    <Link
                      key={tok}
                      href={`/track/${encodeURIComponent(tok)}?theme=fresh_market_green`}
                      className="flex items-center justify-between py-2.5 text-[13.5px] font-medium text-[#1C1C1C] hover:text-[#03A601]"
                    >
                      <span>Order #{i + 1}</span>
                      <ChevronRight className="h-4 w-4 text-[#8A8A8A]" />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <MiniGamesModal
        open={gamesOpen}
        onClose={() => setGamesOpen(false)}
        theme="fresh_market_green"
        restaurantName={restaurant.name}
        menuFoods={items.map((i) => ({ id: i.id, name: i.name, imageUrl: i.image_url }))}
      />
    </div>
  );
}
