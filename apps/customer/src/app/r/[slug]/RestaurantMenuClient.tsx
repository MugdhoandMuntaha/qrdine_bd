'use client';

import React, { Suspense, useEffect, useState, useCallback, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import {
  Menu as MenuIcon,
  MapPin,
  Bell,
  Search,
  Heart,
  X,
  Plus,
  Minus,
  Loader2,
  AlertCircle,
  UtensilsCrossed,
  Clock,
  Flame,
  Check,
  ArrowLeft,
  ArrowRight,
  Droplets,
  Receipt,
  Tag,
  History,
  User,
  ChevronRight,
  Leaf,
  CreditCard,
  Banknote,
  Wallet,
  ScanLine,
  Home,
  ShoppingBag,
  Gamepad2,
} from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { ModalPortal } from '@/components/ModalPortal';
import { MenuSkeleton } from '@/components/Skeletons';
import { useDebounce } from '@/lib/hooks';
import { rememberCustomerTheme } from '@/lib/theme';
import { FreshMarketMenuView } from '@/components/FreshMarketMenuView';
import { CrispyFlameMenuView } from '@/components/CrispyFlameMenuView';
import { MiniGamesModal } from '@/components/games/MiniGamesModal';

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

type CardTone = 'gold' | 'cobalt';

function fmt(poisha: number) {
  return '৳' + (poisha / 100).toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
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

/* Reusable Maroon Sheet for Checkout / Service / Orders */
function FoodSheet({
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
    <ModalPortal>
      <div
        className="fixed inset-0 z-[60] flex h-[100dvh] w-screen items-center justify-center p-3 sm:p-4"
        role="dialog"
        aria-modal="true"
      >
        <div
          className="absolute inset-0 bg-black/65 backdrop-blur-[2px]"
          onClick={onClose}
        />
        <div
          className="relative flex max-h-[86dvh] w-full flex-col overflow-hidden rounded-[26px] bg-[#6D0D02] text-white shadow-2xl sm:max-w-[480px]"
          onClick={(e) => e.stopPropagation()}
        >
        <div className="pt-2.5 sm:hidden">
          <div className="mx-auto h-[4px] w-10 rounded-full bg-white/25" />
        </div>

        {(title || subtitle) && (
          <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
            <div className="min-w-0">
              {title && (
                <h2 className="font-display truncate text-[26px] leading-none text-[#FF943B]">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="mt-1 truncate text-[13px] text-white/75">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="fd-icon-btn"
            >
              <X className="h-5 w-5" strokeWidth={2.2} />
            </button>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>
    </ModalPortal>
  );
}

/* Screen 3 — Full-Screen Framed Food Details Poster Card */
function ItemDetailView({
  item,
  categoryEmoji,
  cardTone,
  orderingEnabled,
  isFavorite,
  onToggleFavorite,
  onClose,
  onAdd,
}: {
  item: MenuItem;
  categoryEmoji: string;
  cardTone: CardTone;
  orderingEnabled: boolean;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onClose: () => void;
  onAdd: (item: MenuItem, variant?: Variant, addons?: Addon[], note?: string, quantity?: number) => void;
}) {
  const defaultVariant = item.variants.find((v) => v.is_default) ?? item.variants[0];
  const [selectedVariant, setSelectedVariant] = useState<Variant | undefined>(defaultVariant);
  const [selectedAddons, setSelectedAddons] = useState<Addon[]>([]);
  const [note, setNote] = useState('');
  const [qty, setQty] = useState(1);
  const [expandedDesc, setExpandedDesc] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const unitPrice = getUnitPrice(item, selectedVariant, selectedAddons);
  const totalPrice = unitPrice * qty;
  const isSoldOut = item.availability_status === 'sold_out' || item.availability_status === 'temporarily_unavailable';
  const cardBg = cardTone === 'cobalt' ? 'bg-[#0C8FDE]' : 'bg-[#DE950C]';
  const dotInactive = cardTone === 'cobalt' ? 'bg-[#06578A]' : 'bg-[#9E6A08]';

  function toggleAddon(addon: Addon) {
    setSelectedAddons((prev) =>
      prev.some((a) => a.id === addon.id) ? prev.filter((a) => a.id !== addon.id) : [...prev, addon]
    );
  }

  const descriptionText =
    item.description ||
    `Freshly prepared ${item.name.toLowerCase()} cooked to order with signature house seasoning and crisp accompaniments.`;
  const needsExpand = descriptionText.length > 110;
  const displayedDesc =
    needsExpand && !expandedDesc ? descriptionText.slice(0, 110).trimEnd() + '… ' : descriptionText + ' ';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${item.name} details`}
      className="fixed inset-0 z-50 flex flex-col bg-[#6D0D02] text-white"
    >
      <div className="mx-auto flex h-full w-full max-w-[490px] flex-col">
        {/* Top Bar — Exact 3-column Screen 3 Layout */}
        <div className="flex h-[68px] shrink-0 items-center justify-between px-4">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to menu"
            className="fd-icon-btn"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={2.2} />
          </button>

          <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-white">
            Food Details
          </h2>

          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
            className="fd-icon-btn"
          >
            <Heart
              className="h-4.5 w-4.5"
              fill={isFavorite ? '#FF0107' : 'none'}
              stroke={isFavorite ? '#FF0107' : '#FFFFFF'}
              strokeWidth={2.2}
            />
          </button>
        </div>

        {/* Framed Color-Blocked Poster Card */}
        <div
          className={`mx-4 mb-[calc(16px+env(safe-area-inset-bottom))] flex min-h-0 flex-1 flex-col overflow-y-auto rounded-[32px] p-5 text-black no-scrollbar ${cardBg}`}
        >
          {/* Large Hero Food Visual */}
          <div className="flex shrink-0 flex-col items-center pt-1">
            {item.image_url ? (
              <img
                src={item.image_url}
                alt={item.name}
                className="h-[220px] w-full max-w-[330px] rounded-[24px] object-cover drop-shadow-[0_18px_22px_rgba(0,0,0,0.22)] sm:h-[250px]"
              />
            ) : (
              <div className="flex h-[200px] w-[200px] flex-col items-center justify-center rounded-full bg-black/10">
                <span className="text-[84px] leading-none" aria-hidden="true">
                  {categoryEmoji}
                </span>
              </div>
            )}

            {/* 5-dot Carousel Indicator matching Screen 3 */}
            <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
              <span className={`h-2 w-2 rounded-full ${dotInactive}`} />
              <span className={`h-2 w-2 rounded-full ${dotInactive}`} />
              <span className="h-2.5 w-2.5 rounded-full bg-black" />
              <span className={`h-2 w-2 rounded-full ${dotInactive}`} />
              <span className={`h-2 w-2 rounded-full ${dotInactive}`} />
            </div>
          </div>

          {/* Title + Price & Outlined Pill Stepper */}
          <div className="mt-5 flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h3 className="text-[22px] font-semibold leading-tight tracking-[-0.015em] text-black">
                {item.name}
              </h3>
              <p className="mt-1 text-[23px] font-bold leading-none tabular-nums text-black">
                {fmt(totalPrice)}
              </p>
            </div>

            {/* Outlined Monochrome Stepper (− 1 +) */}
            <div className="inline-flex h-[40px] shrink-0 items-center gap-3.5 rounded-full border border-black px-3 text-black">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="flex h-6 w-6 items-center justify-center rounded-full transition hover:bg-black/10"
              >
                <Minus className="h-3.5 w-3.5" strokeWidth={2.5} />
              </button>
              <span className="min-w-[16px] text-center text-[15px] font-bold tabular-nums">
                {qty}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQty((q) => q + 1)}
                className="flex h-6 w-6 items-center justify-center rounded-full transition hover:bg-black/10"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
              </button>
            </div>
          </div>

          {/* Description with inline underlined See More */}
          <div className="mt-5">
            <h4 className="text-[16px] font-bold text-black">Description</h4>
            <p className="mt-1.5 text-[14px] leading-[1.48] text-black/90">
              {displayedDesc}
              {needsExpand && (
                <button
                  type="button"
                  onClick={() => setExpandedDesc((prev) => !prev)}
                  className="font-semibold text-black underline underline-offset-2"
                >
                  {expandedDesc ? 'See Less' : 'See More'}
                </button>
              )}
            </p>
          </div>

          {/* Minimal Metadata Badges */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2 text-[12px] font-semibold text-black">
            <span className="inline-flex items-center gap-1 rounded-full bg-black/10 px-2.5 py-1">
              <Clock className="h-3 w-3" strokeWidth={2.2} />
              ~{item.preparation_minutes} min
            </span>
            {item.spicy_level > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-black/10 px-2.5 py-1">
                <Flame className="h-3 w-3" strokeWidth={2.2} />
                Spice {item.spicy_level}
              </span>
            )}
            {item.dietary_labels?.map((label) => (
              <span
                key={label}
                className="inline-flex items-center gap-1 rounded-full bg-black/10 px-2.5 py-1"
              >
                <Leaf className="h-3 w-3" strokeWidth={2.2} />
                {label}
              </span>
            ))}
          </div>

          {item.allergens?.length > 0 && (
            <p className="mt-2.5 text-[12px] font-medium text-black/75">
              Allergens: {item.allergens.join(', ')}
            </p>
          )}

          {/* Variants */}
          {item.variants.length > 0 && (
            <div className="mt-5 space-y-2">
              <p className="text-[13px] font-bold uppercase tracking-[0.04em] text-black/80">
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
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-4 text-[13px] font-semibold transition ${
                        active
                          ? 'border-black bg-black text-white'
                          : 'border-black/40 bg-transparent text-black hover:bg-black/8'
                      }`}
                    >
                      <span>{v.name}</span>
                      {v.price_delta_poisha !== 0 && (
                        <span className="text-[12px] opacity-80">
                          {v.price_delta_poisha > 0 ? '+' : ''}
                          {fmt(v.price_delta_poisha)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Add-Ons */}
          {item.addons.length > 0 && (
            <div className="mt-5 space-y-2">
              <p className="text-[13px] font-bold uppercase tracking-[0.04em] text-black/80">
                Add-Ons
              </p>
              <div className="flex flex-wrap gap-2">
                {item.addons.map((a) => {
                  const active = selectedAddons.some((sa) => sa.id === a.id);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => toggleAddon(a)}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-4 text-[13px] font-semibold transition ${
                        active
                          ? 'border-black bg-black text-white'
                          : 'border-black/40 bg-transparent text-black hover:bg-black/8'
                      }`}
                    >
                      {active && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                      <span>{a.name}</span>
                      <span className="text-[12px] opacity-80">+{fmt(a.price_poisha)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional Kitchen Note */}
          <div className="mt-5">
            <label
              htmlFor="kitchen-note"
              className="mb-1.5 block text-[13px] font-bold uppercase tracking-[0.04em] text-black/80"
            >
              Kitchen Note (Optional)
            </label>
            <input
              id="kitchen-note"
              name="kitchenNote"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={240}
              placeholder="Less spicy, no onions, extra sauce…"
              className="min-h-[42px] w-full rounded-full border border-black/35 bg-white/30 px-4 text-[13px] font-medium text-black placeholder:text-black/55 focus:border-black focus:bg-white/50 focus:outline-none"
            />
          </div>

          {/* Pure White Pill CTA inside Framed Poster Card */}
          <div className="mt-auto pt-6">
            <button
              type="button"
              disabled={!orderingEnabled || isSoldOut}
              onClick={() => {
                onAdd(item, selectedVariant, selectedAddons, note.trim() || undefined, qty);
                onClose();
              }}
              className="fd-pill-white min-h-[54px] w-full text-[15px]"
            >
              {isSoldOut
                ? 'Currently Sold Out'
                : !orderingEnabled
                  ? 'Ordering Paused'
                  : 'Add To Cart'}
            </button>
          </div>
        </div>
      </div>
    </div>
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
        setError(data.error || 'Could not place order. Please review your cart and retry.');
        setLoading(false);
        return;
      }
      onPlaced(data.order.orderAccessToken, data.gateway?.gatewayUrl);
    } catch {
      setError('Connection issue while placing your order. Your cart is safe — please retry.');
      setLoading(false);
    }
  }

  return (
    <FoodSheet
      open
      onClose={onClose}
      title="Your Cart"
      subtitle={`${tableNumber ? `Table ${tableNumber}` : 'Counter / Takeaway'} · ${restaurant.name}`}
    >
      <form onSubmit={submitOrder} className="space-y-5 px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-2">
        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-[16px] bg-black/35 p-3.5 text-[13px] text-[#FF943B]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Cart Items */}
        {cart.length === 0 ? (
          <p className="py-6 text-center text-[14px] text-white/75">Your cart is empty.</p>
        ) : (
          <div className="space-y-2.5">
            {cart.map((ci, idx) => {
              const unit = getUnitPrice(ci.item, ci.variant, ci.addons);
              const isGold = idx % 2 === 0;
              return (
                <div
                  key={ci.key}
                  className={`flex items-center justify-between gap-3 rounded-[22px] p-3.5 text-black ${
                    isGold ? 'bg-[#DE950C]' : 'bg-[#0C8FDE]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-bold">{ci.item.name}</p>
                    {(ci.variant || ci.addons.length > 0) && (
                      <p className="truncate text-[12px] font-medium text-black/75">
                        {[ci.variant?.name, ...ci.addons.map((a) => a.name)].filter(Boolean).join(', ')}
                      </p>
                    )}
                    <p className="mt-0.5 text-[14px] font-bold tabular-nums">
                      {fmt(unit * ci.quantity)}
                    </p>
                  </div>
                  <div className="inline-flex h-[36px] shrink-0 items-center gap-2 rounded-full border border-black px-2 text-black">
                    <button
                      type="button"
                      aria-label={`Decrease ${ci.item.name}`}
                      onClick={() => onUpdateQty(ci.key, -1)}
                      className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-black/10"
                    >
                      <Minus className="h-3.5 w-3.5" strokeWidth={2.4} />
                    </button>
                    <span className="min-w-[16px] text-center text-[13px] font-bold tabular-nums">
                      {ci.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase ${ci.item.name}`}
                      onClick={() => onUpdateQty(ci.key, 1)}
                      className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-black/10"
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Promo Code */}
        <div className="space-y-2">
          <label className="block text-[12px] font-bold uppercase tracking-[0.04em] text-[#FF943B]">
            Promo Code
          </label>
          <input
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
            placeholder="Enter code (optional)"
            className="fd-input font-mono uppercase"
          />
          {activeCoupons.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {activeCoupons.map((cp) => (
                <button
                  key={cp.code}
                  type="button"
                  onClick={() => setCouponCode(cp.code)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-bold transition ${
                    couponCode === cp.code
                      ? 'bg-[#FF943B] text-black'
                      : 'bg-[#7F2A20] text-white hover:bg-[#923429]'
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
          <p className="text-[12px] font-bold uppercase tracking-[0.04em] text-[#FF943B]">
            Payment Method
          </p>
          <div className="space-y-2">
            {paymentOptions.filter((o) => o.enabled).map((opt) => {
              const Icon = opt.icon;
              const active = paymentMethod === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPaymentMethod(opt.value)}
                  className={`flex min-h-[56px] w-full items-center justify-between rounded-[20px] px-4 py-2.5 text-left transition ${
                    active ? 'bg-[#FF943B] text-black' : 'bg-[#7F2A20] text-white hover:bg-[#923429]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="h-5 w-5" strokeWidth={2} />
                    <div>
                      <p className="text-[14px] font-bold">{opt.label}</p>
                      <p className={`text-[12px] ${active ? 'text-black/75' : 'text-white/70'}`}>
                        {opt.desc}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                      active ? 'border-black bg-black text-white' : 'border-white/40'
                    }`}
                  >
                    {active && <Check className="h-3 w-3" strokeWidth={3} />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Guest Details */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <input
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Your name (optional)"
            className="fd-input-dark"
          />
          <input
            type="tel"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder="Phone (optional)"
            className="fd-input-dark"
          />
        </div>
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Order note for kitchen (optional)"
          className="fd-input-dark"
        />

        {/* Bill Summary */}
        <div className="space-y-1.5 rounded-[22px] bg-[#530901] p-4 text-[13px]">
          <div className="flex justify-between text-white/75">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums">{fmt(subtotal)}</span>
          </div>
          {estTax > 0 && (
            <div className="flex justify-between text-white/75">
              <span>VAT ({(settings.tax_rate_bps / 100).toFixed(1)}%)</span>
              <span className="font-mono tabular-nums">{fmt(estTax)}</span>
            </div>
          )}
          {estService > 0 && (
            <div className="flex justify-between text-white/75">
              <span>Service Charge ({(settings.service_charge_bps / 100).toFixed(1)}%)</span>
              <span className="font-mono tabular-nums">{fmt(estService)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-white/15 pt-2.5 text-[16px] font-bold text-[#FF943B]">
            <span>Estimated Total</span>
            <span className="font-mono tabular-nums">{fmt(estTotal)}</span>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading || cart.length === 0}
          className="fd-pill-white min-h-[54px] w-full text-[15px]"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Placing Order…
            </>
          ) : (
            <>
              Place Order · <span className="font-mono tabular-nums">{fmt(estTotal)}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={2.4} />
            </>
          )}
        </button>
      </form>
    </FoodSheet>
  );
}

export type CustomerThemeKey = 'fresh_market_green' | 'crispy_flame_cream' | 'food_pop_maroon';

function RestaurantMenuPageInner({ initialTheme }: { initialTheme: CustomerThemeKey }) {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const slug = params.slug;
  const tableId = searchParams.get('tableId');
  const tableNumber = searchParams.get('tableNumber');
  const themeOverride = searchParams.get('theme');
  const provisionalTheme: CustomerThemeKey =
    themeOverride === 'fresh_market_green' ||
    themeOverride === 'crispy_flame_cream' ||
    themeOverride === 'food_pop_maroon'
      ? themeOverride
      : initialTheme;

  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null);
  const [settings, setSettings] = useState<RestaurantSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [activeCoupons, setActiveCoupons] = useState<ActiveCoupon[]>([]);
  const [recentTokens, setRecentTokens] = useState<string[]>([]);
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedItemInfo, setSelectedItemInfo] = useState<{ item: MenuItem; tone: CardTone } | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [serviceSheetOpen, setServiceSheetOpen] = useState(false);
  const [serviceFeedback, setServiceFeedback] = useState('');
  const [serviceBusy, setServiceBusy] = useState<string | null>(null);
  const [signedInUser, setSignedInUser] = useState<{ fullName?: string; phone?: string; email?: string } | null>(null);

  useEffect(() => {
    try {
      const savedFavs = JSON.parse(localStorage.getItem('qrdine_favorites') || '[]');
      if (Array.isArray(savedFavs)) setFavorites(new Set(savedFavs));
    } catch {
      // ignore
    }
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
        setActiveCategory('all');
        try {
          const resolvedPreset =
            themeOverride === 'fresh_market_green' ||
            themeOverride === 'crispy_flame_cream' ||
            themeOverride === 'food_pop_maroon'
              ? themeOverride
              : data?.settings?.theme_preset === 'fresh_market_green'
                ? 'fresh_market_green'
                : data?.settings?.theme_preset === 'crispy_flame_cream'
                  ? 'crispy_flame_cream'
                  : 'food_pop_maroon';
          rememberCustomerTheme(resolvedPreset);
          localStorage.setItem(
            'qrdine_last_restaurant',
            JSON.stringify({
              slug: data.restaurant.slug,
              name: data.restaurant.name,
              tableId: tableId || null,
              tableNumber: tableNumber || null,
              themePreset: resolvedPreset,
            })
          );
        } catch {
          // ignore
        }
      })
      .catch(() => setError('Could not load the menu. Check your connection and try again.'))
      .finally(() => setLoading(false));

    return () => clearTimeout(tokenTimer);
  }, [slug, tableId, tableNumber]);

  const toggleFavorite = useCallback((itemId: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      try {
        localStorage.setItem('qrdine_favorites', JSON.stringify(Array.from(next)));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const addToCart = useCallback(
    (item: MenuItem, variant?: Variant, addons: Addon[] = [], note?: string, quantity = 1) => {
      const key = makeCartKey(item.id, variant?.id, addons.map((a) => a.id));
      setCart((prev) => {
        const existing = prev.find((ci) => ci.key === key);
        if (existing) {
          return prev.map((ci) =>
            ci.key === key ? { ...ci, quantity: ci.quantity + quantity } : ci
          );
        }
        return [...prev, { key, item, variant, addons, quantity, note }];
      });
    },
    []
  );

  const updateQty = useCallback((key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((ci) => (ci.key === key ? { ...ci, quantity: ci.quantity + delta } : ci))
        .filter((ci) => ci.quantity > 0)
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
    const resolvedTheme =
      themeOverride === 'fresh_market_green' ||
      themeOverride === 'crispy_flame_cream' ||
      themeOverride === 'food_pop_maroon'
        ? themeOverride
        : settings?.theme_preset === 'fresh_market_green'
          ? 'fresh_market_green'
          : settings?.theme_preset === 'crispy_flame_cream'
            ? 'crispy_flame_cream'
            : initialTheme;
    setCart([]);
    setCheckoutOpen(false);
    if (gatewayUrl) {
      window.location.href = gatewayUrl;
    } else {
      const themeQs =
        resolvedTheme === 'fresh_market_green' || resolvedTheme === 'crispy_flame_cream'
          ? `?theme=${resolvedTheme}`
          : '';
      router.push(`/track/${encodeURIComponent(orderAccessToken)}${themeQs}`);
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
  const debouncedSearch = useDebounce(searchQuery, 220);

  useEffect(() => {
    try {
      window.localStorage.setItem('qrdine_active_bag_count', String(totalBagCount));
      window.dispatchEvent(new Event('qrdine-context-updated'));
    } catch {
      // ignore
    }
  }, [totalBagCount]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const displayedItems = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (activeCategory !== 'all' && !q && item.category_id !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q) ||
        (item.dietary_labels || []).some((d) => d.toLowerCase().includes(q))
      );
    });
  }, [items, activeCategory, debouncedSearch]);

  if (loading) {
    if (provisionalTheme === 'crispy_flame_cream') {
      return (
        <div className="cf-shell min-h-screen pb-16">
          <MenuSkeleton />
        </div>
      );
    }
    if (provisionalTheme === 'fresh_market_green') {
      return (
        <div className="fm-shell min-h-screen pb-16">
          <MenuSkeleton />
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-[#6D0D02] pb-16">
        <MenuSkeleton />
      </div>
    );
  }

  if (error || !restaurant || !settings) {
    if (provisionalTheme === 'crispy_flame_cream') {
      return (
        <div className="cf-shell flex min-h-screen items-center justify-center px-5 text-[#140905]">
          <div className="cf-card w-full max-w-sm rounded-[26px] p-7 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#A41305]/12 text-[#A41305]">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h1 className="mt-3 text-[22px] font-extrabold tracking-[-0.02em] text-[#140905]">
              Menu Unavailable
            </h1>
            <p className="mt-1.5 text-[14px] text-[#7B716A]">
              {error || 'This restaurant menu could not be loaded.'}
            </p>
            <Link
              href="/scan"
              className="cf-flame-btn mt-6 inline-flex min-h-[48px] w-full items-center justify-center rounded-full px-5 text-[14px] font-bold"
            >
              Scan Table QR
            </Link>
          </div>
        </div>
      );
    }
    if (provisionalTheme === 'fresh_market_green') {
      return (
        <div className="fm-shell flex min-h-screen items-center justify-center px-5 text-[#1C1C1C]">
          <div className="fm-card w-full max-w-sm rounded-[28px] p-7 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h1 className="mt-3 text-[22px] font-bold tracking-[-0.02em] text-[#1C1C1C]">
              Menu Unavailable
            </h1>
            <p className="mt-1.5 text-[14px] text-[#545454]">
              {error || 'This restaurant menu could not be loaded.'}
            </p>
            <Link
              href="/scan"
              className="fm-green-grad mt-6 inline-flex min-h-[48px] w-full items-center justify-center rounded-full px-5 text-[14px] font-semibold"
            >
              Scan Table QR
            </Link>
          </div>
        </div>
      );
    }
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#6D0D02] px-5">
        <div className="w-full max-w-sm rounded-[30px] bg-[#DE950C] p-7 text-center text-black">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-black/12">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="font-display mt-3 text-[28px] leading-tight">Menu Unavailable</h1>
          <p className="mt-1.5 text-[14px] font-medium text-black/80">
            {error || 'This restaurant menu could not be loaded.'}
          </p>
          <Link href="/scan" className="fd-pill-white mt-6 min-h-[48px] w-full text-[14px]">
            Scan Table QR
          </Link>
        </div>
      </div>
    );
  }

  const orderingEnabled = restaurant.orderingEnabled;
  const activeTheme =
    themeOverride === 'fresh_market_green' ||
    themeOverride === 'crispy_flame_cream' ||
    themeOverride === 'food_pop_maroon'
      ? themeOverride
      : settings.theme_preset === 'fresh_market_green'
        ? 'fresh_market_green'
        : settings.theme_preset === 'crispy_flame_cream'
          ? 'crispy_flame_cream'
          : 'food_pop_maroon';

  if (activeTheme === 'crispy_flame_cream') {
    return (
      <CrispyFlameMenuView
        restaurant={restaurant}
        settings={settings}
        categories={categories}
        items={items}
        activeCoupons={activeCoupons}
        tableId={tableId}
        tableNumber={tableNumber}
        cart={cart}
        favorites={favorites}
        recentTokens={recentTokens}
        signedInUser={signedInUser}
        serviceFeedback={serviceFeedback}
        serviceBusy={serviceBusy}
        onToggleFavorite={toggleFavorite}
        onAddToCart={addToCart}
        onUpdateQty={updateQty}
        onOrderPlaced={handleOrderPlaced}
        onSendServiceRequest={(reqType) => void sendServiceRequest(reqType)}
      />
    );
  }

  if (activeTheme === 'fresh_market_green') {
    return (
      <FreshMarketMenuView
        restaurant={restaurant}
        settings={settings}
        categories={categories}
        items={items}
        activeCoupons={activeCoupons}
        tableId={tableId}
        tableNumber={tableNumber}
        cart={cart}
        favorites={favorites}
        recentTokens={recentTokens}
        signedInUser={signedInUser}
        serviceFeedback={serviceFeedback}
        serviceBusy={serviceBusy}
        onToggleFavorite={toggleFavorite}
        onAddToCart={addToCart}
        onUpdateQty={updateQty}
        onOrderPlaced={handleOrderPlaced}
        onSendServiceRequest={(reqType) => void sendServiceRequest(reqType)}
      />
    );
  }

  const estPrep =
    (settings.default_prep_minutes || 15) +
    (restaurant.operational_status === 'busy' ? restaurant.busy_extra_prep_minutes || 0 : 0);

  return (
    <div className={`min-h-screen bg-[#6D0D02] text-white ${totalBagCount > 0 ? 'pb-28' : 'pb-12'}`}>
      {/* Screen 2 — Sticky 3-Column Header (Hamburger | Pin + Location | Bell) */}
      <header className="sticky top-0 z-30 bg-[#6D0D02]/95 backdrop-blur-md">
        <div className="mx-auto flex h-[68px] max-w-[490px] items-center justify-between gap-3 px-4 md:max-w-[920px]">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu drawer"
            className="fd-icon-btn"
          >
            <MenuIcon className="h-5 w-5" strokeWidth={2.2} />
          </button>

          <div className="flex min-w-0 items-center justify-center gap-1.5">
            <MapPin className="h-4 w-4 shrink-0 text-white" strokeWidth={2.4} />
            <p className="truncate text-[15px] font-semibold tracking-[-0.01em] text-white">
              {restaurant.name}
              {tableNumber ? ` · T${tableNumber}` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setServiceSheetOpen(true)}
            aria-label="Table service and recent orders"
            className="fd-icon-btn relative"
          >
            <Bell className="h-4.5 w-4.5" fill="currentColor" strokeWidth={1.8} />
            {recentTokens.length > 0 && (
              <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-[#FF943B] ring-2 ring-[#7F2A20]" />
            )}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[490px] space-y-5 px-4 pt-1 md:max-w-[920px]">
        {/* Screen 2 — Full-Width Pill Search Bar */}
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-white"
            strokeWidth={2.2}
          />
          <input
            id="menu-search"
            name="menuSearch"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Find your favorite recipe…"
            aria-label="Search menu"
            className="h-[48px] w-full rounded-full bg-[#7F2A20] pl-11 pr-10 text-[14px] text-white placeholder:text-white/75 focus:outline-none focus:ring-2 focus:ring-[#FF943B]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Status / Pause Notice */}
        {!orderingEnabled && (
          <div className="rounded-[22px] bg-[#7F2A20] px-4 py-3 text-[13px] font-medium text-[#FF943B]">
            {restaurant.pause_reason || 'Ordering is temporarily paused. You can still browse the menu.'}
          </div>
        )}

        {/* Service Feedback Toast */}
        {serviceFeedback && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-full bg-[#DE950C] px-4 py-2.5 text-[13px] font-bold text-black"
          >
            <Check className="h-4 w-4 shrink-0" strokeWidth={2.6} />
            {serviceFeedback}
          </div>
        )}

        {/* Screen 2 — Categories Row (Active-Only Icon Badge) */}
        <section className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="font-display text-[25px] leading-none text-[#FF943B]">
              Categories
            </h1>
            <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-white/70">
              <Clock className="h-3.5 w-3.5" />
              ~{estPrep} min
            </span>
          </div>

          <div className="no-scrollbar -mx-4 flex items-center gap-2.5 overflow-x-auto px-4 pb-1">
            {[{ id: 'all', name: 'All' }, ...categories].map((cat) => {
              const active = activeCategory === cat.id && !searchQuery.trim();
              const emoji = cat.id === 'all' ? '🔥' : getCategoryEmoji(cat.name);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setActiveCategory(cat.id);
                    setSearchQuery('');
                  }}
                  className={`inline-flex h-[46px] shrink-0 items-center rounded-full text-[14px] transition active:scale-95 ${
                    active
                      ? 'gap-2.5 bg-[#FF943B] pl-1.5 pr-4 font-semibold text-black'
                      : 'bg-[#7F2A20] px-5 font-medium text-white hover:bg-[#923429]'
                  }`}
                >
                  {active && (
                    <span
                      className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-[#6D0D02] text-[16px] leading-none"
                      aria-hidden="true"
                    >
                      {emoji}
                    </span>
                  )}
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Coupons Compact Strip */}
        {activeCoupons.length > 0 && (
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {activeCoupons.map((cp) => (
              <div
                key={cp.code}
                className="flex shrink-0 items-center gap-1.5 rounded-full border border-[#FF943B]/40 bg-[#530901] px-3 py-1.5 text-[12px] font-semibold text-[#FF943B]"
              >
                <Tag className="h-3 w-3" />
                <span className="font-mono">{cp.code}</span>
                <span className="text-white/80">
                  {cp.discount_type === 'percentage' ? `${cp.discount_value}% off` : `${fmt(cp.discount_value)} off`}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Screen 2 — Alternating Color-Blocked Dish Cards (#DE950C Gold & #0C8FDE Cobalt) */}
        {displayedItems.length === 0 ? (
          <div className="fd-card-maroon px-6 py-12 text-center">
            <UtensilsCrossed className="mx-auto h-8 w-8 text-[#FF943B]" strokeWidth={1.7} />
            <p className="font-display mt-3 text-[24px] text-white">No Dishes Found</p>
            <p className="mt-1 text-[13px] text-white/75">
              Try another search term or switch categories above.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {displayedItems.map((item, idx) => {
              const tone: CardTone = idx % 2 === 0 ? 'gold' : 'cobalt';
              const isGold = tone === 'gold';
              const soldOut =
                item.availability_status === 'sold_out' ||
                item.availability_status === 'temporarily_unavailable';
              const qty = getItemQty(item.id);
              const isFav = favorites.has(item.id);
              const catName = categoryMap.get(item.category_id)?.name || '';
              const emoji = getCategoryEmoji(catName || item.name);

              return (
                <article
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedItemInfo({ item, tone })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedItemInfo({ item, tone });
                    }
                  }}
                  className={`relative flex min-h-[300px] cursor-pointer flex-col justify-between rounded-[30px] p-5 text-black transition active:scale-[0.99] ${
                    isGold ? 'bg-[#DE950C]' : 'bg-[#0C8FDE]'
                  } ${soldOut ? 'opacity-70' : ''}`}
                >
                  {/* Top Row: Optional Status Badge + Circular White Heart */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      {soldOut && (
                        <span className="inline-block rounded-full bg-black px-3 py-1 text-[11px] font-bold uppercase tracking-[0.04em] text-white">
                          Sold Out
                        </span>
                      )}
                      {!soldOut && item.availability_status === 'low_stock' && (
                        <span className="inline-block rounded-full bg-black px-3 py-1 text-[11px] font-bold uppercase tracking-[0.04em] text-white">
                          Low Stock
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      aria-label={isFav ? `Remove ${item.name} from favorites` : `Save ${item.name} to favorites`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(item.id);
                      }}
                      className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-white transition active:scale-90"
                    >
                      <Heart
                        className="h-5 w-5"
                        fill={isFav ? '#FF0107' : '#000000'}
                        stroke={isFav ? '#FF0107' : '#000000'}
                        strokeWidth={1.8}
                      />
                    </button>
                  </div>

                  {/* Center Hero Food Visual */}
                  <div className="my-2 flex h-[175px] w-full items-center justify-center">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        className="h-[172px] w-[88%] max-w-[270px] rounded-[22px] object-cover drop-shadow-[0_14px_18px_rgba(0,0,0,0.22)]"
                      />
                    ) : (
                      <div className="flex h-[146px] w-[146px] items-center justify-center rounded-full bg-black/10">
                        <span className="text-[72px] leading-none" aria-hidden="true">
                          {emoji}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Bottom Row: Stacked Title + Bold Price | Pure White "Buy Now" Pill */}
                  <div className="mt-2 flex items-end justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h2 className="line-clamp-2 text-[18px] font-semibold leading-snug tracking-[-0.01em] text-black">
                        {item.name}
                      </h2>
                      <p className="mt-0.5 text-[20px] font-bold leading-none tabular-nums text-black">
                        {fmt(item.price_poisha)}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={soldOut || !orderingEnabled}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedItemInfo({ item, tone });
                      }}
                      className="fd-pill-white min-h-[42px] shrink-0 px-5 text-[14px]"
                    >
                      {soldOut ? 'Sold Out' : qty > 0 ? `Buy Now (${qty})` : 'Buy Now'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Floating Cart Pill — Shown only when cart has items (keeps Screen 2 spotless when empty) */}
      {totalBagCount > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(104px+env(safe-area-inset-bottom))] z-20 flex justify-center px-4 md:bottom-6">
          <button
            type="button"
            onClick={() => setCheckoutOpen(true)}
            className="flex min-h-[56px] w-full max-w-[420px] items-center justify-between rounded-full bg-white px-2.5 pr-5 text-black shadow-[0_14px_34px_rgba(0,0,0,0.42)] transition active:scale-[0.98]"
          >
            <span className="inline-flex items-center gap-2.5 text-[15px] font-bold">
              <span className="flex h-[38px] min-w-[38px] items-center justify-center rounded-full bg-[#FF943B] px-2 text-[14px] font-bold tabular-nums text-black">
                {totalBagCount}
              </span>
              View Cart
            </span>
            <span className="inline-flex items-center gap-1.5 text-[15px] font-bold tabular-nums">
              {fmt(totalBagSubtotal)}
              <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
            </span>
          </button>
        </div>
      )}

      {/* Navigation Drawer (Hamburger Icon) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="absolute inset-0 bg-black/65 backdrop-blur-[2px]" onClick={() => setDrawerOpen(false)} />
          <aside className="relative flex h-full w-[min(86vw,320px)] flex-col justify-between bg-[#6D0D02] p-5 text-white shadow-2xl">
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <BrandMark className="h-9 w-9 text-[#FF943B]" />
                  <span className="font-display text-[22px] text-[#FF943B]">QR DINE</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close menu"
                  className="fd-icon-btn"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="rounded-[24px] bg-[#DE950C] p-4 text-black">
                <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-black/65">
                  Now Browsing
                </p>
                <p className="mt-0.5 truncate text-[17px] font-bold">{restaurant.name}</p>
                <p className="mt-0.5 text-[13px] font-medium text-black/80">
                  {tableNumber ? `Table ${tableNumber}` : 'Counter / Takeaway'} ·{' '}
                  <span className="capitalize">{restaurant.operational_status}</span>
                </p>
              </div>

              <nav className="space-y-2">
                {[
                  { href: '/', label: 'QR Dine Home', icon: Home },
                  { href: '/scan', label: 'Scan Table QR', icon: ScanLine },
                  { href: '/customer/orders', label: 'My Orders & Loyalty', icon: User },
                ].map((link) => {
                  const Icon = link.icon;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={() => setDrawerOpen(false)}
                      className="flex min-h-[50px] items-center gap-3 rounded-full bg-[#7F2A20] px-4 text-[14px] font-semibold text-white transition hover:bg-[#923429]"
                    >
                      <Icon className="h-4.5 w-4.5 text-[#FF943B]" strokeWidth={2.2} />
                      <span>{link.label}</span>
                    </Link>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setGamesOpen(true);
                  }}
                  className="flex min-h-[50px] w-full items-center gap-3 rounded-full bg-[#0C8FDE] px-4 text-left text-[14px] font-bold text-black transition hover:brightness-105"
                >
                  <Gamepad2 className="h-4.5 w-4.5 text-black" strokeWidth={2.2} />
                  <span>3D Game Arcade</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setServiceSheetOpen(true);
                  }}
                  className="flex min-h-[50px] w-full items-center gap-3 rounded-full bg-[#7F2A20] px-4 text-left text-[14px] font-semibold text-white transition hover:bg-[#923429]"
                >
                  <Bell className="h-4.5 w-4.5 text-[#FF943B]" strokeWidth={2.2} />
                  <span>Table Service & Orders</span>
                </button>
              </nav>
            </div>

            <p className="text-[12px] text-white/55">
              {restaurant.city || restaurant.address || 'Powered by QR Dine'}
            </p>
          </aside>
        </div>
      )}

      {/* Screen 3 — Full-Screen Framed Food Details */}
      {selectedItemInfo && (
        <ItemDetailView
          item={selectedItemInfo.item}
          categoryEmoji={getCategoryEmoji(categoryMap.get(selectedItemInfo.item.category_id)?.name || selectedItemInfo.item.name)}
          cardTone={selectedItemInfo.tone}
          orderingEnabled={orderingEnabled}
          isFavorite={favorites.has(selectedItemInfo.item.id)}
          onToggleFavorite={() => toggleFavorite(selectedItemInfo.item.id)}
          onClose={() => setSelectedItemInfo(null)}
          onAdd={addToCart}
        />
      )}

      {/* Cart & Checkout Sheet */}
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

      {/* Service & Recent Orders Sheet (Bell Icon) */}
      <FoodSheet
        open={serviceSheetOpen}
        onClose={() => setServiceSheetOpen(false)}
        title="Service & Orders"
        subtitle={tableNumber ? `Table ${tableNumber} · ${restaurant.name}` : restaurant.name}
      >
        <div className="space-y-5 px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-2">
          {serviceFeedback && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-full bg-[#DE950C] px-4 py-2.5 text-[13px] font-bold text-black"
            >
              <Check className="h-4 w-4 shrink-0" strokeWidth={2.6} />
              {serviceFeedback}
            </div>
          )}

          {/* Table Service Actions */}
          <div className="space-y-2.5">
            <p className="text-[12px] font-bold uppercase tracking-[0.04em] text-[#FF943B]">
              Table Service
            </p>
            {!tableId ? (
              <p className="rounded-[20px] bg-[#7F2A20] p-4 text-[13px] text-white/80">
                Scan the QR code placed on your table to summon a waiter, request water, or ask for your bill.
              </p>
            ) : (
              <div className="space-y-2">
                {[
                  { type: 'call_waiter' as const, label: 'Call Waiter', desc: 'Get help with your table', icon: Bell },
                  { type: 'water' as const, label: 'Request Water', desc: 'Fresh drinking water', icon: Droplets },
                  { type: 'bill' as const, label: 'Request Bill', desc: 'Ready to settle your table', icon: Receipt },
                ].map((svc) => {
                  const Icon = svc.icon;
                  const busy = serviceBusy === svc.type;
                  return (
                    <button
                      key={svc.type}
                      type="button"
                      disabled={Boolean(serviceBusy)}
                      onClick={() => void sendServiceRequest(svc.type)}
                      className="flex min-h-[60px] w-full items-center justify-between rounded-[22px] bg-[#7F2A20] px-4 py-3 text-left transition hover:bg-[#923429] disabled:opacity-60"
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FF943B] text-black">
                          {busy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Icon className="h-4.5 w-4.5" strokeWidth={2.2} />
                          )}
                        </div>
                        <div>
                          <p className="text-[15px] font-bold text-white">{svc.label}</p>
                          <p className="text-[12px] text-white/70">{svc.desc}</p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-white/60" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent Orders */}
          <div className="space-y-2.5">
            <p className="text-[12px] font-bold uppercase tracking-[0.04em] text-[#FF943B]">
              Recent Orders
            </p>
            {recentTokens.length === 0 ? (
              <div className="rounded-[22px] bg-[#7F2A20] p-5 text-center">
                <ShoppingBag className="mx-auto h-6 w-6 text-white/60" />
                <p className="mt-2 text-[14px] font-semibold text-white">No recent orders yet</p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentTokens.map((tok, idx) => (
                  <Link
                    key={tok}
                    href={`/track/${encodeURIComponent(tok)}`}
                    onClick={() => setServiceSheetOpen(false)}
                    className="flex min-h-[54px] items-center justify-between rounded-[20px] bg-[#7F2A20] px-4 py-3 transition hover:bg-[#923429]"
                  >
                    <div className="flex items-center gap-3">
                      <History className="h-4.5 w-4.5 text-[#FF943B]" />
                      <div>
                        <p className="text-[14px] font-bold text-white">
                          {idx === 0 ? 'Latest Order' : `Order ${idx + 1}`}
                        </p>
                        <p className="font-mono text-[12px] text-white/65">
                          Token {tok.slice(0, 10)}…
                        </p>
                      </div>
                    </div>
                    <span className="fd-pill-white px-3.5 py-1.5 text-[12px]">Track</span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <Link
            href="/customer/orders"
            onClick={() => setServiceSheetOpen(false)}
            className="fd-pill-orange min-h-[48px] w-full text-[14px]"
          >
            <User className="h-4 w-4" strokeWidth={2.2} />
            Open Order History & Rewards
          </Link>
        </div>
      </FoodSheet>

      <MiniGamesModal
        open={gamesOpen}
        onClose={() => setGamesOpen(false)}
        theme="food_pop_maroon"
        restaurantName={restaurant.name}
        menuFoods={items.map((i) => ({ id: i.id, name: i.name, imageUrl: i.image_url }))}
      />
    </div>
  );
}

export function RestaurantMenuClient({
  initialTheme,
}: {
  initialTheme: CustomerThemeKey;
}) {
  return (
    <Suspense
      fallback={
        initialTheme === 'crispy_flame_cream' ? (
          <div className="cf-shell flex min-h-screen items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#E3430C]" />
          </div>
        ) : initialTheme === 'fresh_market_green' ? (
          <div className="fm-shell flex min-h-screen items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#03A601]" />
          </div>
        ) : (
          <div className="ct-shell flex min-h-screen items-center justify-center">
            <Loader2 className="ct-spinner h-8 w-8 animate-spin" />
          </div>
        )
      }
    >
      <RestaurantMenuPageInner initialTheme={initialTheme} />
    </Suspense>
  );
}
