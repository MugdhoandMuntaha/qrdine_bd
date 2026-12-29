'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Building2,
  Palette,
  Receipt,
  Gauge,
  GitBranch,
  Upload,
  Loader2,
  Check,
  Plus,
  ExternalLink,
} from 'lucide-react';
import { StatusBadge } from '@qrdine/ui/Badge';
import { APP_URLS } from '@qrdine/ui/urls';

interface BranchRow {
  id: string;
  code: string;
  name: string;
  address: string | null;
  city: string | null;
  phone: string | null;
  is_main: boolean;
  is_active: boolean;
}

interface SectionFeedback {
  ok?: string;
  err?: string;
  busy?: boolean;
}

const INPUT_CLASS =
  'mt-1 h-10 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-3 text-sm text-[var(--label)] placeholder:text-[var(--label-3)] focus:border-[var(--accent)] focus:outline-none';
const LABEL_CLASS = 'block text-xs font-medium text-[var(--label-2)]';

export function RestaurantSetupTab({
  onSaved,
  onAdminThemeChange,
}: {
  onSaved?: () => void;
  onAdminThemeChange?: (next: 'helmora' | 'apple_glass' | 'emerald_bento') => void;
}) {
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');

  // Section A: Profile & Contact
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [timezone, setTimezone] = useState('Asia/Dhaka');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [bannerUrl, setBannerUrl] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [profileFb, setProfileFb] = useState<SectionFeedback>({});

  // Section B: Theme & Layout
  const [themePreset, setThemePreset] = useState<
    | 'minimal_editorial'
    | 'vibrant_fastfood'
    | 'cafe_modern'
    | 'food_pop_maroon'
    | 'fresh_market_green'
    | 'crispy_flame_cream'
  >('food_pop_maroon');
  const [adminThemePreset, setAdminThemePreset] = useState<'helmora' | 'apple_glass' | 'emerald_bento'>('helmora');
  const [adminThemeFb, setAdminThemeFb] = useState<SectionFeedback>({});
  const [menuLayout, setMenuLayout] = useState<'grid' | 'list' | 'compact'>('grid');
  const [accentColor, setAccentColor] = useState('#C2410C');
  const [backgroundColor, setBackgroundColor] = useState('#FAF8F5');
  const [textColor, setTextColor] = useState('#18181B');
  const [publishTheme, setPublishTheme] = useState(true);
  const [themeFb, setThemeFb] = useState<SectionFeedback>({});

  // Section C: Tax, Service Charge & Checkout Rules
  const [taxRatePct, setTaxRatePct] = useState('0');
  const [taxInclusive, setTaxInclusive] = useState(false);
  const [serviceChargePct, setServiceChargePct] = useState('0');
  const [defaultPrepMinutes, setDefaultPrepMinutes] = useState('15');
  const [defaultServingMode, setDefaultServingMode] = useState<'self_pickup' | 'dine_in_serve'>('dine_in_serve');
  const [allowCashPayment, setAllowCashPayment] = useState(true);
  const [allowOnlinePayment, setAllowOnlinePayment] = useState(false);
  const [allowPayAfterMeal, setAllowPayAfterMeal] = useState(true);
  const [cashAutoAccept, setCashAutoAccept] = useState(false);
  const [checkoutFb, setCheckoutFb] = useState<SectionFeedback>({});

  // Section D: Busy Mode & Queue Guardrails
  const [operationalStatus, setOperationalStatus] = useState<'open' | 'busy' | 'paused' | 'closed'>('open');
  const [busyExtraPrepMinutes, setBusyExtraPrepMinutes] = useState('10');
  const [busyMaxActiveOrders, setBusyMaxActiveOrders] = useState('');
  const [manualApprovalMode, setManualApprovalMode] = useState(false);
  const [pauseReason, setPauseReason] = useState('');
  const [opsFb, setOpsFb] = useState<SectionFeedback>({});

  // Section E: Branches
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [maxBranches, setMaxBranches] = useState<number>(1);
  const [branchCode, setBranchCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [branchFb, setBranchFb] = useState<SectionFeedback>({});

  const loadAll = useCallback(async () => {
    try {
      const [sRes, bRes] = await Promise.all([
        fetch('/api/restaurant/settings'),
        fetch('/api/restaurant/branches'),
      ]);
      if (!sRes.ok) {
        const d = await sRes.json().catch(() => ({}));
        setLoadErr(d.error || 'Settings unavailable for your role.');
        return;
      }
      const sData = await sRes.json();
      const rest = sData.restaurant || {};
      const st = sData.settings || {};

      setSlug(rest.slug || '');
      setName(rest.name || '');
      setPhone(rest.phone || '');
      setAddress(rest.address || '');
      setCity(rest.city || '');
      setTimezone(rest.timezone || 'Asia/Dhaka');
      setLogoUrl(rest.logo_url || null);
      setBannerUrl(rest.banner_url || null);

      setOperationalStatus(rest.operational_status || 'open');
      setBusyExtraPrepMinutes(String(rest.busy_extra_prep_minutes ?? 10));
      setBusyMaxActiveOrders(rest.busy_max_active_orders != null ? String(rest.busy_max_active_orders) : '');
      setManualApprovalMode(Boolean(rest.manual_approval_mode));
      setPauseReason(rest.pause_reason || '');

      if (st.theme_preset) setThemePreset(st.theme_preset);
      if (
        st.admin_theme_preset === 'helmora' ||
        st.admin_theme_preset === 'emerald_bento' ||
        st.admin_theme_preset === 'apple_glass'
      ) {
        setAdminThemePreset(st.admin_theme_preset);
      }
      if (st.menu_layout) setMenuLayout(st.menu_layout);
      if (st.accent_color) setAccentColor(st.accent_color);
      if (st.background_color) setBackgroundColor(st.background_color);
      if (st.text_color) setTextColor(st.text_color);

      setTaxRatePct(String((Number(st.tax_rate_bps ?? 0) / 100)));
      setTaxInclusive(Boolean(st.tax_inclusive));
      setServiceChargePct(String((Number(st.service_charge_bps ?? 0) / 100)));
      setDefaultPrepMinutes(String(st.default_prep_minutes ?? 15));
      if (st.default_serving_mode) setDefaultServingMode(st.default_serving_mode);
      setAllowCashPayment(st.allow_cash_payment !== false);
      setAllowOnlinePayment(Boolean(st.allow_online_payment));
      setAllowPayAfterMeal(st.allow_pay_after_meal !== false);
      setCashAutoAccept(Boolean(st.cash_auto_accept));

      if (bRes.ok) {
        const bData = await bRes.json();
        setBranches(bData.branches || []);
        setMaxBranches(Number(bData.maxBranches ?? 1));
      }
      setLoadErr('');
    } catch {
      setLoadErr('Network error loading restaurant setup.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadAll();
    }, 0);
    return () => clearTimeout(id);
  }, [loadAll]);

  async function patchSettings(payload: Record<string, unknown>, setFb: (fb: SectionFeedback) => void, okMsg: string) {
    setFb({ busy: true });
    try {
      const res = await fetch('/api/restaurant/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFb({ err: d.error || 'Could not save changes.' });
        return;
      }
      setFb({ ok: okMsg });
      onSaved?.();
    } catch {
      setFb({ err: 'Network error while saving.' });
    }
  }

  async function uploadAsset(
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'logo' | 'banner'
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (kind === 'logo') setUploadingLogo(true);
    else setUploadingBanner(true);
    setProfileFb({});
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/restaurant/upload', { method: 'POST', body: fd });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProfileFb({ err: d.error || 'Image upload failed.' });
        return;
      }
      if (kind === 'logo') setLogoUrl(d.url);
      else setBannerUrl(d.url);
      setProfileFb({ ok: `${kind === 'logo' ? 'Logo' : 'Banner'} uploaded. Save profile to apply.` });
    } finally {
      if (kind === 'logo') setUploadingLogo(false);
      else setUploadingBanner(false);
      e.target.value = '';
    }
  }

  async function createBranch(e: React.FormEvent) {
    e.preventDefault();
    setBranchFb({ busy: true });
    try {
      const res = await fetch('/api/restaurant/branches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: branchCode,
          name: branchName,
          city: branchCity || undefined,
          address: branchAddress || undefined,
          phone: branchPhone || undefined,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBranchFb({ err: d.error || 'Could not create branch.' });
        return;
      }
      setBranchCode('');
      setBranchName('');
      setBranchCity('');
      setBranchAddress('');
      setBranchPhone('');
      setBranchFb({ ok: 'Branch created.' });
      await loadAll();
    } catch {
      setBranchFb({ err: 'Network error creating branch.' });
    }
  }

  function FeedbackBar({ fb }: { fb: SectionFeedback }) {
    if (fb.err) return <span className="text-xs font-medium text-rose-700">{fb.err}</span>;
    if (fb.ok) {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
          <Check className="h-3.5 w-3.5" />
          {fb.ok}
        </span>
      );
    }
    return null;
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-[var(--label-2)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-text)]" />
        Loading restaurant setup...
      </div>
    );
  }

  if (loadErr) {
    return (
      <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-6 text-sm text-[var(--label-2)]">
        {loadErr}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Section A: Profile & Contact */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void patchSettings(
            {
              mode: 'profile',
              name: name.trim(),
              phone: phone.trim(),
              address: address.trim(),
              city: city.trim(),
              timezone: timezone.trim(),
              logoUrl,
              bannerUrl,
            },
            setProfileFb,
            'Profile saved.'
          );
        }}
        className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] pb-4">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-4 w-4 text-[var(--accent-text)]" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--label)]">Profile &amp; Contact</h2>
              <p className="text-xs text-[var(--label-2)]">Shown on your public QR menu and customer receipts.</p>
            </div>
          </div>
          <FeedbackBar fb={profileFb} />
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className={LABEL_CLASS}>Restaurant Name</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className={INPUT_CLASS} />
          </div>
          <div>
            <label className={LABEL_CLASS}>Phone</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+880 1..." className={INPUT_CLASS} />
          </div>
          <div>
            <label className={LABEL_CLASS}>City</label>
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Dhaka" className={INPUT_CLASS} />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL_CLASS}>Street Address</label>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className={INPUT_CLASS} />
          </div>
          <div>
            <label className={LABEL_CLASS}>Timezone</label>
            <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className={INPUT_CLASS}>
              <option value="Asia/Dhaka">Asia/Dhaka (BST, UTC+6)</option>
              <option value="UTC">UTC</option>
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="Asia/Dubai">Asia/Dubai (GST)</option>
            </select>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/55 p-3">
            {logoUrl ? (
              <img src={logoUrl} alt="Restaurant logo" className="h-12 w-12 rounded-lg border border-[var(--separator)] object-cover" />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-dashed border-[var(--separator)] text-[12px] text-[var(--label-3)]">
                Logo
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[var(--label)]">Brand Logo</p>
              <label className="mt-1 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)] hover:underline">
                <Upload className="h-3.5 w-3.5" />
                {uploadingLogo ? 'Uploading...' : 'Upload Image'}
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => void uploadAsset(e, 'logo')} />
              </label>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/55 p-3">
            {bannerUrl ? (
              <img src={bannerUrl} alt="Restaurant banner" className="h-12 w-20 rounded-lg border border-[var(--separator)] object-cover" />
            ) : (
              <div className="flex h-12 w-20 items-center justify-center rounded-lg border border-dashed border-[var(--separator)] text-[12px] text-[var(--label-3)]">
                Banner
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[var(--label)]">Menu Header Banner</p>
              <label className="mt-1 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)] hover:underline">
                <Upload className="h-3.5 w-3.5" />
                {uploadingBanner ? 'Uploading...' : 'Upload Image'}
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => void uploadAsset(e, 'banner')} />
              </label>
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={profileFb.busy}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60"
          >
            {profileFb.busy ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>

      {/* Section B0: Admin Panel Theme (Per-Restaurant Dashboard UI) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void patchSettings(
            { mode: 'admin_theme', adminThemePreset },
            setAdminThemeFb,
            adminThemePreset === 'helmora'
              ? 'Helmora Editorial admin theme applied.'
              : adminThemePreset === 'emerald_bento'
                ? 'Emerald Bento (Donezo) admin theme applied.'
                : 'Apple Liquid Glass admin theme applied.'
          );
          onAdminThemeChange?.(adminThemePreset);
        }}
        className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] pb-4">
          <div className="flex items-center gap-2.5">
            <Palette className="h-4 w-4 text-[var(--accent-text)]" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--label)]">Admin Panel Theme</h2>
              <p className="text-xs text-[var(--label-2)]">
                Choose how your restaurant&apos;s own Admin Dashboard looks. Stored per restaurant.
              </p>
            </div>
          </div>
          <FeedbackBar fb={adminThemeFb} />
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {/* Card 0: Helmora Editorial (Default) */}
          {(() => {
            const isSelected = adminThemePreset === 'helmora';
            return (
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => setAdminThemePreset('helmora')}
                className={`group flex flex-col overflow-hidden rounded-xl border-2 text-left transition ${
                  isSelected
                    ? 'border-[#3d6b12] ring-2 ring-[#c8f03c]/45'
                    : 'border-[var(--separator)] hover:border-[var(--label-3)]'
                }`}
              >
                <div className="w-full bg-[#edede9] p-2.5">
                  <div className="flex gap-2">
                    <div className="flex w-14 flex-col justify-between rounded-[10px] bg-[#16181d] p-1.5">
                      <div className="space-y-1.5">
                        <span className="flex items-center gap-1">
                          <span className="h-2.5 w-2.5 rounded-[4px] bg-[#c8f03c]" />
                          <span className="h-1.5 flex-1 rounded-full bg-white/80" />
                        </span>
                        <span className="flex items-center justify-between gap-1">
                          <span className="h-1.5 flex-1 rounded-full bg-[#c8f03c]" />
                          <span className="h-1.5 w-1.5 rounded-full bg-[#c8f03c]" />
                        </span>
                        <span className="block h-1.5 w-4/5 rounded-full bg-white/25" />
                        <span className="block h-1.5 w-3/4 rounded-full bg-white/20" />
                      </div>
                      <span className="block h-4 w-full rounded-md bg-[#c8f03c]" />
                    </div>
                    <div className="flex-1 space-y-1.5">
                      <div className="flex items-center justify-between rounded-md bg-white/80 px-2 py-1">
                        <span className="h-2 w-14 rounded-full bg-[#d8d8d3]" />
                        <span className="h-2.5 w-7 rounded-md bg-[#16181d]" />
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <div className="col-span-1 rounded-md bg-[#16181d] p-1.5">
                          <span className="block h-1.5 w-3/4 rounded-full bg-white/60" />
                          <span className="mt-2 block h-3 w-full rounded-sm bg-[#c8f03c]" />
                        </div>
                        <div className="col-span-2 grid grid-cols-2 gap-1">
                          <div className="h-8 rounded-md border border-[#d8d8d3] bg-white" />
                          <div className="h-8 rounded-md border border-[#d8d8d3] bg-white" />
                        </div>
                      </div>
                      <div className="h-6 rounded-md border border-[#d8d8d3] bg-white" />
                    </div>
                  </div>
                </div>
                <div className="flex flex-1 items-start justify-between gap-2 bg-[var(--bg-cell)] p-3.5">
                  <div>
                    <p className="text-sm font-semibold text-[var(--label)]">Helmora Editorial</p>
                    <p className="mt-0.5 text-xs text-[var(--label-2)]">
                      Floating dark sidebar, lime accents, warm stone light &amp; obsidian dark mode.
                    </p>
                  </div>
                  {isSelected && (
                    <span className="shrink-0 rounded-full bg-[#ecfabd] px-2 py-0.5 text-[11px] font-semibold text-[#485616]">
                      Selected
                    </span>
                  )}
                </div>
              </button>
            );
          })()}

          {/* Card 1: Apple Liquid Glass */}
          {(() => {
            const isSelected = adminThemePreset === 'apple_glass';
            return (
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => setAdminThemePreset('apple_glass')}
                className={`group flex flex-col overflow-hidden rounded-xl border-2 text-left transition ${
                  isSelected
                    ? 'border-[#0071EC] ring-2 ring-[#0071EC]/20'
                    : 'border-[var(--separator)] hover:border-[var(--label-3)]'
                }`}
              >
                <div className="w-full bg-[#F2F2F7] p-3">
                  <div className="flex items-center justify-between rounded-lg bg-white/80 px-2.5 py-1.5 backdrop-blur-md">
                    <span className="flex items-center gap-1.5">
                      <span className="h-3.5 w-3.5 rounded-md bg-[#0071EC]" />
                      <span className="h-2 w-14 rounded-full bg-zinc-400" />
                    </span>
                    <span className="h-3.5 w-10 rounded-md bg-zinc-200" />
                  </div>
                  <div className="mt-2.5 grid grid-cols-4 gap-2">
                    <div className="col-span-1 space-y-1.5 rounded-lg bg-white/75 p-2">
                      <span className="block h-2 w-full rounded-full bg-[#0071EC]/30" />
                      <span className="block h-2 w-3/4 rounded-full bg-zinc-200" />
                      <span className="block h-2 w-4/5 rounded-full bg-zinc-200" />
                    </div>
                    <div className="col-span-3 space-y-2">
                      <div className="grid grid-cols-3 gap-1.5">
                        <div className="h-9 rounded-lg bg-white shadow-xs" />
                        <div className="h-9 rounded-lg bg-white shadow-xs" />
                        <div className="h-9 rounded-lg bg-white shadow-xs" />
                      </div>
                      <div className="h-12 rounded-lg bg-white shadow-xs" />
                    </div>
                  </div>
                </div>
                <div className="flex flex-1 items-start justify-between gap-2 bg-[var(--bg-cell)] p-3.5">
                  <div>
                    <p className="text-sm font-semibold text-[var(--label)]">Apple Liquid Glass</p>
                    <p className="mt-0.5 text-xs text-[var(--label-2)]">
                      Translucent macOS toolbar &amp; sidebar with Light, Dark &amp; System modes.
                    </p>
                  </div>
                  {isSelected && (
                    <span className="shrink-0 rounded-full bg-[#0071EC]/15 px-2 py-0.5 text-[11px] font-semibold text-[#0071EC]">
                      Selected
                    </span>
                  )}
                </div>
              </button>
            );
          })()}

          {/* Card 2: Emerald Bento (Donezo) */}
          {(() => {
            const isSelected = adminThemePreset === 'emerald_bento';
            return (
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => setAdminThemePreset('emerald_bento')}
                className={`group flex flex-col overflow-hidden rounded-xl border-2 text-left transition ${
                  isSelected
                    ? 'border-[#1C6340] ring-2 ring-[#1C6340]/20'
                    : 'border-[var(--separator)] hover:border-[var(--label-3)]'
                }`}
              >
                <div className="w-full bg-white p-2.5">
                  <div className="flex gap-2">
                    {/* Sidebar mini panel */}
                    <div className="flex w-14 flex-col justify-between rounded-lg bg-[#F7F7F7] p-1.5">
                      <div className="space-y-1.5">
                        <span className="block h-2.5 w-2.5 rounded-full bg-[#1C6340]" />
                        <span className="flex items-center gap-1">
                          <span className="h-3 w-1 rounded-r bg-[#226649]" />
                          <span className="h-1.5 flex-1 rounded-full bg-[#111814]" />
                        </span>
                        <span className="block h-1.5 w-4/5 rounded-full bg-zinc-300" />
                        <span className="block h-1.5 w-3/4 rounded-full bg-zinc-300" />
                      </div>
                      <span className="block h-5 w-full rounded-md bg-[#06180C]" />
                    </div>
                    {/* Right column */}
                    <div className="flex-1 space-y-2">
                      <div className="flex items-center justify-between rounded-lg bg-[#F7F7F7] px-2 py-1.5">
                        <span className="h-3 w-16 rounded-full bg-white" />
                        <span className="h-3 w-8 rounded-full bg-[#164F36]" />
                      </div>
                      <div className="rounded-lg bg-[#F7F7F7] p-2">
                        <div className="grid grid-cols-3 gap-1.5">
                          <div
                            className="h-8 rounded-md"
                            style={{ background: 'linear-gradient(155deg, #13452E 0%, #217D52 100%)' }}
                          />
                          <div className="h-8 rounded-md bg-white" />
                          <div className="h-8 rounded-md bg-white" />
                        </div>
                        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                          <div className="col-span-2 flex h-9 items-end gap-1 rounded-md bg-white p-1.5">
                            <span className="h-3 w-2 rounded-full bg-[#76827E]/40" />
                            <span className="h-5 w-2 rounded-full bg-[#227D52]" />
                            <span className="h-6 w-2 rounded-full bg-[#60BD91]" />
                            <span className="h-4 w-2 rounded-full bg-[#14442E]" />
                          </div>
                          <div className="h-9 rounded-md bg-[#06180C]" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex flex-1 items-start justify-between gap-2 bg-[var(--bg-cell)] p-3.5">
                  <div>
                    <p className="text-sm font-semibold text-[var(--label)]">
                      Emerald Bento (Donezo)
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--label-2)]">
                      Crisp light bento panels, deep emerald hero KPI, hatched charts &amp; dark live widget.
                    </p>
                  </div>
                  {isSelected && (
                    <span className="shrink-0 rounded-full bg-[#EAF4EC] px-2 py-0.5 text-[11px] font-semibold text-[#1C6340]">
                      Selected
                    </span>
                  )}
                </div>
              </button>
            );
          })()}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={adminThemeFb.busy}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60"
          >
            {adminThemeFb.busy ? 'Saving...' : 'Save Admin Theme'}
          </button>
        </div>
      </form>

      {/* Section B: Menu Theme & Layout */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void patchSettings(
            {
              mode: 'theme',
              themePreset,
              menuLayout,
              accentColor,
              backgroundColor,
              textColor,
              publishTheme,
            },
            setThemeFb,
            publishTheme ? 'Theme published to public menu.' : 'Theme saved as draft.'
          );
        }}
        className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] pb-4">
          <div className="flex items-center gap-2.5">
            <Palette className="h-4 w-4 text-[var(--accent-text)]" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--label)]">Menu Theme &amp; Layout</h2>
              <p className="text-xs text-[var(--label-2)]">Controls how your digital QR menu looks on guest phones.</p>
            </div>
          </div>
          <FeedbackBar fb={themeFb} />
        </div>

        {/* Visual Customer Frontend Theme Picker */}
        <div className="mt-5">
          <p className={LABEL_CLASS}>Customer Frontend Theme</p>
          <p className="mt-0.5 text-xs text-[var(--label-2)]">
            Choose the storefront look guests see when they scan your table QR code.
          </p>

          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Theme 1: Bold Food-Pop (Chili Maroon) */}
            {(() => {
              const isSelected =
                themePreset !== 'fresh_market_green' && themePreset !== 'crispy_flame_cream';
              return (
                <button
                  type="button"
                  onClick={() => {
                    setThemePreset('food_pop_maroon');
                    setAccentColor('#FF943B');
                    setBackgroundColor('#6D0D02');
                    setTextColor('#FFFFFF');
                  }}
                  aria-pressed={isSelected}
                  className={`group flex flex-col overflow-hidden rounded-xl border-2 text-left transition ${
                    isSelected
                      ? 'border-[#FF943B] ring-2 ring-[#FF943B]/25'
                      : 'border-[var(--separator)] hover:border-[var(--label-3)]'
                  }`}
                >
                  {/* Mini Visual Mockup */}
                  <div className="relative w-full bg-[#6D0D02] p-3.5 text-white">
                    <div className="flex items-center justify-between">
                      <span className="h-2.5 w-16 rounded-full bg-[#FF943B]" />
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#7F2A20]">
                        {isSelected ? <Check className="h-3 w-3 text-[#FF943B]" strokeWidth={3} /> : null}
                      </span>
                    </div>
                    <div className="mt-2.5 h-6 w-full rounded-full bg-[#7F2A20]" />
                    <div className="mt-2.5 flex gap-1.5">
                      <span className="h-5 w-14 rounded-full bg-[#FF943B]" />
                      <span className="h-5 w-12 rounded-full bg-[#7F2A20]" />
                      <span className="h-5 w-12 rounded-full bg-[#7F2A20]" />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-[#DE950C] p-2.5 text-black">
                        <div className="h-2 w-12 rounded-full bg-black/75" />
                        <div className="mt-2 flex items-center justify-between">
                          <span className="h-2 w-6 rounded-full bg-black/50" />
                          <span className="h-4 w-10 rounded-full bg-white" />
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#0C8FDE] p-2.5 text-black">
                        <div className="h-2 w-12 rounded-full bg-black/75" />
                        <div className="mt-2 flex items-center justify-between">
                          <span className="h-2 w-6 rounded-full bg-black/50" />
                          <span className="h-4 w-10 rounded-full bg-white" />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-1 items-start justify-between gap-2 bg-[var(--bg-cell)] p-3.5">
                    <div>
                      <p className="text-sm font-semibold text-[var(--label)]">
                        Bold Food-Pop (Chili Maroon)
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--label-2)]">
                        Poster headlines, chili-maroon backdrop, alternating gold &amp; cobalt dish cards.
                      </p>
                    </div>
                    {isSelected && (
                      <span className="shrink-0 rounded-full bg-[#FF943B]/20 px-2 py-0.5 text-[11px] font-semibold text-[#FF943B]">
                        Selected
                      </span>
                    )}
                  </div>
                </button>
              );
            })()}

            {/* Theme 2: Fresh Market (Mint & Emerald Green) */}
            {(() => {
              const isSelected = themePreset === 'fresh_market_green';
              return (
                <button
                  type="button"
                  onClick={() => {
                    setThemePreset('fresh_market_green');
                    setAccentColor('#03A601');
                    setBackgroundColor('#F6F6F6');
                    setTextColor('#1C1C1C');
                  }}
                  aria-pressed={isSelected}
                  className={`group flex flex-col overflow-hidden rounded-xl border-2 text-left transition ${
                    isSelected
                      ? 'border-[#03A601] ring-2 ring-[#03A601]/25'
                      : 'border-[var(--separator)] hover:border-[var(--label-3)]'
                  }`}
                >
                  {/* Mini Visual Mockup */}
                  <div
                    className="relative w-full p-3.5 text-[#1C1C1C]"
                    style={{
                      background: 'linear-gradient(180deg, #E4F7E3 0%, #EDF5EE 38%, #F6F6F6 100%)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="h-5 w-5 rounded-full bg-[#DCEDD9]" />
                        <span className="h-2.5 w-16 rounded-full bg-[#1C1C1C]/75" />
                      </div>
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-sm">
                        {isSelected ? <Check className="h-3 w-3 text-[#03A601]" strokeWidth={3} /> : null}
                      </span>
                    </div>
                    <div className="mt-2.5 flex gap-1.5">
                      <span className="h-6 flex-1 rounded-full bg-white shadow-sm" />
                      <span
                        className="h-6 w-6 rounded-full"
                        style={{ background: 'linear-gradient(180deg, #05CA01 0%, #019A00 100%)' }}
                      />
                    </div>
                    <div
                      className="mt-2.5 flex items-center justify-between rounded-xl px-2.5 py-2 text-white"
                      style={{ background: 'linear-gradient(135deg, #1D4E1E 0%, #061D07 100%)' }}
                    >
                      <span className="h-2 w-20 rounded-full bg-white/85" />
                      <span className="h-3.5 w-9 rounded-full bg-white" />
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-white p-1.5 shadow-sm">
                        <div className="h-6 rounded-lg bg-[#E6F3E5]" />
                        <div className="mt-1.5 flex items-center justify-between">
                          <span className="h-2 w-8 rounded-full bg-[#1C1C1C]/70" />
                          <span
                            className="h-3.5 w-3.5 rounded-full"
                            style={{ background: 'linear-gradient(180deg, #05CA01 0%, #019A00 100%)' }}
                          />
                        </div>
                      </div>
                      <div className="rounded-xl bg-white p-1.5 shadow-sm">
                        <div className="h-6 rounded-lg bg-[#DCEDD9]" />
                        <div className="mt-1.5 flex items-center justify-between">
                          <span className="h-2 w-8 rounded-full bg-[#1C1C1C]/70" />
                          <span
                            className="h-3.5 w-3.5 rounded-full"
                            style={{ background: 'linear-gradient(180deg, #05CA01 0%, #019A00 100%)' }}
                          />
                        </div>
                      </div>
                    </div>
                    <div className="mx-auto mt-2.5 flex h-5 w-32 items-center justify-between rounded-full bg-white px-1.5 shadow-md">
                      <span
                        className="h-3.5 w-10 rounded-full"
                        style={{ background: 'linear-gradient(180deg, #05CA01 0%, #019A00 100%)' }}
                      />
                      <span className="h-2 w-2 rounded-full bg-[#8A8A8A]" />
                      <span className="h-2 w-2 rounded-full bg-[#8A8A8A]" />
                      <span className="h-2 w-2 rounded-full bg-[#8A8A8A]" />
                    </div>
                  </div>
                  <div className="flex flex-1 items-start justify-between gap-2 bg-[var(--bg-cell)] p-3.5">
                    <div>
                      <p className="text-sm font-semibold text-[var(--label)]">
                        Fresh Market (Emerald Green)
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--label-2)]">
                        Soft mint header wash, clean white dish cards, forest promo banner &amp; floating nav pill.
                      </p>
                    </div>
                    {isSelected && (
                      <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        Selected
                      </span>
                    )}
                  </div>
                </button>
              );
            })()}

            {/* Theme 3: Crispy Flame (Warm Cream & Flame Red) */}
            {(() => {
              const isSelected = themePreset === 'crispy_flame_cream';
              return (
                <button
                  type="button"
                  onClick={() => {
                    setThemePreset('crispy_flame_cream');
                    setAccentColor('#E3430C');
                    setBackgroundColor('#FDEFE2');
                    setTextColor('#140905');
                  }}
                  aria-pressed={isSelected}
                  className={`group flex flex-col overflow-hidden rounded-xl border-2 text-left transition ${
                    isSelected
                      ? 'border-[#E3430C] ring-2 ring-[#E3430C]/25'
                      : 'border-[var(--separator)] hover:border-[var(--label-3)]'
                  }`}
                >
                  {/* Mini Visual Mockup */}
                  <div className="relative w-full bg-[#FDEFE2] p-3.5 text-[#140905]">
                    <div className="flex items-center justify-between">
                      <span className="h-5 w-5 rounded-md bg-[#FDF9F6] shadow-xs" />
                      <span className="h-2.5 w-16 rounded-full bg-[#140905]/75" />
                      <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#FDF9F6] shadow-xs">
                        {isSelected ? <Check className="h-3 w-3 text-[#E3430C]" strokeWidth={3} /> : null}
                      </span>
                    </div>
                    <div
                      className="mt-2.5 flex items-center justify-between rounded-xl px-2.5 py-2.5 text-white"
                      style={{ background: 'linear-gradient(110deg, #360202 0%, #6F0705 58%, #830A03 100%)' }}
                    >
                      <div className="space-y-1">
                        <span className="block h-1.5 w-8 rounded-full bg-white/40" />
                        <span className="block h-2 w-16 rounded-full bg-white" />
                        <span className="inline-flex h-3 w-10 rounded-full bg-[#E3430C]" />
                      </div>
                      <span className="h-8 w-8 rounded-full bg-[#F6AE39]/35" />
                    </div>
                    <div className="mt-2.5 flex items-center gap-2">
                      <span className="h-5 w-5 rounded-full bg-[#FEC28E]" />
                      <span className="h-5 w-5 rounded-full bg-[#FDF9F5] shadow-xs" />
                      <span className="h-5 w-5 rounded-full bg-[#FDF9F5] shadow-xs" />
                      <span className="h-5 w-5 rounded-full bg-[#FDF9F5] shadow-xs" />
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-[#FDF9F5] p-1.5 shadow-xs">
                        <div className="relative h-6 rounded-lg bg-[#FAE6D2]">
                          <span className="absolute left-1 top-1 h-2 w-6 rounded-full bg-[#A41305]" />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between">
                          <span className="h-2 w-8 rounded-full bg-[#140905]/80" />
                          <span className="h-3.5 w-3.5 rounded-full bg-[#E3430C]" />
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#FDF9F5] p-1.5 shadow-xs">
                        <div className="relative h-6 rounded-lg bg-[#FAE6D2]">
                          <span className="absolute left-1 top-1 h-2 w-6 rounded-full bg-[#F6AE39]" />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between">
                          <span className="h-2 w-8 rounded-full bg-[#140905]/80" />
                          <span className="h-3.5 w-3.5 rounded-full bg-[#E3430C]" />
                        </div>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between rounded-xl bg-[#FAE6D2] px-2.5 py-1.5">
                      <span className="h-2 w-14 rounded-full bg-[#733F32]/75" />
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#BB1D03] text-[7px] font-bold text-white">
                        %
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-1 items-start justify-between gap-2 bg-[var(--bg-cell)] p-3.5">
                    <div>
                      <p className="text-sm font-semibold text-[var(--label)]">
                        Crispy Flame (Warm Cream)
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--label-2)]">
                        Warm peach-cream canvas, crimson hero banner, apricot category chips &amp; flame-red CTAs.
                      </p>
                    </div>
                    {isSelected && (
                      <span className="shrink-0 rounded-full bg-[#E3430C]/15 px-2 py-0.5 text-[11px] font-semibold text-[#E3430C]">
                        Selected
                      </span>
                    )}
                  </div>
                </button>
              );
            })()}
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className={LABEL_CLASS}>Menu Layout</label>
            <select
              value={menuLayout}
              onChange={(e) => setMenuLayout(e.target.value as 'grid' | 'list' | 'compact')}
              className={INPUT_CLASS}
            >
              <option value="grid">Card Grid</option>
              <option value="list">Editorial List</option>
              <option value="compact">Compact Rows</option>
            </select>
          </div>
          <div>
            <label className={LABEL_CLASS}>Accent Color</label>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="color"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="h-10 w-10 cursor-pointer rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] p-0.5"
              />
              <input
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="h-10 w-full rounded-lg border border-[var(--separator)] px-2.5 font-mono text-xs"
              />
            </div>
          </div>
          <div>
            <label className={LABEL_CLASS}>Background</label>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="color"
                value={backgroundColor}
                onChange={(e) => setBackgroundColor(e.target.value)}
                className="h-10 w-10 cursor-pointer rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] p-0.5"
              />
              <input
                value={backgroundColor}
                onChange={(e) => setBackgroundColor(e.target.value)}
                className="h-10 w-full rounded-lg border border-[var(--separator)] px-2.5 font-mono text-xs"
              />
            </div>
          </div>
          <div>
            <label className={LABEL_CLASS}>Text Ink</label>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="color"
                value={textColor}
                onChange={(e) => setTextColor(e.target.value)}
                className="h-10 w-10 cursor-pointer rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] p-0.5"
              />
              <input
                value={textColor}
                onChange={(e) => setTextColor(e.target.value)}
                className="h-10 w-full rounded-lg border border-[var(--separator)] px-2.5 font-mono text-xs"
              />
            </div>
          </div>
        </div>

        {/* Live swatch preview */}
        <div
          className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--separator)] p-4"
          style={{ backgroundColor, color: textColor }}
        >
          <div>
            <p className="text-xs opacity-70">Live Preview · {menuLayout.toUpperCase()}</p>
            <p className="text-base font-bold">{name || 'Your Restaurant'}</p>
            <p className="text-xs opacity-80">Signature Kacchi Biryani · ৳350</p>
          </div>
          <span
            className="rounded-lg px-3.5 py-2 text-xs font-semibold text-white"
            style={{ backgroundColor: accentColor }}
          >
            Add to Order
          </span>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--label)]">
            <input
              type="checkbox"
              checked={publishTheme}
              onChange={(e) => setPublishTheme(e.target.checked)}
              className="h-4 w-4 rounded border-[var(--separator)] accent-[#C2410C]"
            />
            Publish immediately to live QR menu
          </label>
          <div className="flex flex-wrap items-center gap-2.5">
            {slug && (
              <a
                href={`${APP_URLS.customer}/r/${slug}?theme=${themePreset === 'fresh_market_green' ? 'fresh_market_green' : 'food_pop_maroon'}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-3.5 text-xs font-semibold text-[var(--label)] transition hover:bg-[var(--fill-2)]"
              >
                Preview Theme
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <button
              type="submit"
              disabled={themeFb.busy}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60"
            >
              {themeFb.busy ? 'Saving...' : 'Save Theme'}
            </button>
          </div>
        </div>
      </form>

      {/* Section C: Tax, Service Charge & Checkout Rules */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void patchSettings(
            {
              mode: 'checkout_rules',
              taxRateBps: Math.max(0, Math.min(5000, Math.round(Number(taxRatePct || 0) * 100))),
              taxInclusive,
              serviceChargeBps: Math.max(0, Math.min(3000, Math.round(Number(serviceChargePct || 0) * 100))),
              defaultPrepMinutes: Math.max(1, Math.min(180, Math.round(Number(defaultPrepMinutes || 15)))),
              defaultServingMode,
              allowCashPayment,
              allowOnlinePayment,
              allowPayAfterMeal,
              cashAutoAccept,
            },
            setCheckoutFb,
            'Checkout & tax rules saved.'
          );
        }}
        className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] pb-4">
          <div className="flex items-center gap-2.5">
            <Receipt className="h-4 w-4 text-[var(--accent-text)]" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--label)]">Tax, Service Charge &amp; Checkout Rules</h2>
              <p className="text-xs text-[var(--label-2)]">Enforced server-side for every QR and POS order.</p>
            </div>
          </div>
          <FeedbackBar fb={checkoutFb} />
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className={LABEL_CLASS}>VAT / Tax Rate (%)</label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="50"
              value={taxRatePct}
              onChange={(e) => setTaxRatePct(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Service Charge (%)</label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="30"
              value={serviceChargePct}
              onChange={(e) => setServiceChargePct(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Default Prep Time (min)</label>
            <input
              type="number"
              min="1"
              max="180"
              value={defaultPrepMinutes}
              onChange={(e) => setDefaultPrepMinutes(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Default Serving Mode</label>
            <select
              value={defaultServingMode}
              onChange={(e) => setDefaultServingMode(e.target.value as 'self_pickup' | 'dine_in_serve')}
              className={INPUT_CLASS}
            >
              <option value="dine_in_serve">Dine-in Table Service</option>
              <option value="self_pickup">Counter Self-Pickup</option>
            </select>
          </div>
        </div>

        <div className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { label: 'Tax-inclusive menu prices', checked: taxInclusive, set: setTaxInclusive },
            { label: 'Allow Cash at counter', checked: allowCashPayment, set: setAllowCashPayment },
            { label: 'Allow Online payment (SSLCommerz)', checked: allowOnlinePayment, set: setAllowOnlinePayment },
            { label: 'Allow Pay After Meal', checked: allowPayAfterMeal, set: setAllowPayAfterMeal },
            { label: 'Auto-accept Cash orders', checked: cashAutoAccept, set: setCashAutoAccept },
          ].map((opt) => (
            <label
              key={opt.label}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--separator)] px-3 py-2.5 text-xs font-medium text-[var(--label)] hover:bg-[var(--fill-2)]/55"
            >
              <input
                type="checkbox"
                checked={opt.checked}
                onChange={(e) => opt.set(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--separator)] accent-[#C2410C]"
              />
              {opt.label}
            </label>
          ))}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={checkoutFb.busy}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60"
          >
            {checkoutFb.busy ? 'Saving...' : 'Save Checkout Rules'}
          </button>
        </div>
      </form>

      {/* Section D: Busy Mode & Queue Guardrails */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void patchSettings(
            {
              mode: 'operational_status',
              operationalStatus,
              busyExtraPrepMinutes: Math.max(0, Math.min(120, Math.round(Number(busyExtraPrepMinutes || 0)))),
              busyMaxActiveOrders: busyMaxActiveOrders.trim() ? Number(busyMaxActiveOrders) : null,
              manualApprovalMode,
              pauseReason: pauseReason.trim() || null,
            },
            setOpsFb,
            'Queue guardrails updated.'
          );
        }}
        className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] pb-4">
          <div className="flex items-center gap-2.5">
            <Gauge className="h-4 w-4 text-[var(--accent-text)]" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--label)]">Busy Mode &amp; Queue Guardrails</h2>
              <p className="text-xs text-[var(--label-2)]">Protect kitchen SLA during peak dinner rushes.</p>
            </div>
          </div>
          <FeedbackBar fb={opsFb} />
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className={LABEL_CLASS}>Current Status</label>
            <select
              value={operationalStatus}
              onChange={(e) => setOperationalStatus(e.target.value as 'open' | 'busy' | 'paused' | 'closed')}
              className={INPUT_CLASS}
            >
              <option value="open">Open — Accepting Orders</option>
              <option value="busy">Busy — Extended ETA</option>
              <option value="paused">Paused — Temporary Hold</option>
              <option value="closed">Closed</option>
            </select>
          </div>
          <div>
            <label className={LABEL_CLASS}>Busy Extra Prep (min)</label>
            <input
              type="number"
              min="0"
              max="120"
              value={busyExtraPrepMinutes}
              onChange={(e) => setBusyExtraPrepMinutes(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Max Active Orders Cap</label>
            <input
              type="number"
              min="1"
              max="500"
              placeholder="Unlimited"
              value={busyMaxActiveOrders}
              onChange={(e) => setBusyMaxActiveOrders(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Pause / Closed Notice</label>
            <input
              value={pauseReason}
              onChange={(e) => setPauseReason(e.target.value)}
              placeholder="e.g. Back at 5:00 PM"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--label)]">
            <input
              type="checkbox"
              checked={manualApprovalMode}
              onChange={(e) => setManualApprovalMode(e.target.checked)}
              className="h-4 w-4 rounded border-[var(--separator)] accent-[#C2410C]"
            />
            Require manual manager approval before orders reach KDS
          </label>
          <button
            type="submit"
            disabled={opsFb.busy}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60"
          >
            {opsFb.busy ? 'Saving...' : 'Save Guardrails'}
          </button>
        </div>
      </form>

      {/* Section E: Branches */}
      <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] pb-4">
          <div className="flex items-center gap-2.5">
            <GitBranch className="h-4 w-4 text-[var(--accent-text)]" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--label)]">
                Branches <span className="ml-1 font-mono text-xs text-[var(--label-2)] tabular-nums">({branches.length}/{maxBranches})</span>
              </h2>
              <p className="text-xs text-[var(--label-2)]">Manage locations included in your current plan.</p>
            </div>
          </div>
          <FeedbackBar fb={branchFb} />
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-xs">
            <thead className="border-b border-[var(--separator)] text-[12px] font-semibold uppercase tracking-wide text-[var(--label-2)]">
              <tr>
                <th className="py-2 pr-4">Code</th>
                <th className="py-2 pr-4">Branch Name</th>
                <th className="py-2 pr-4">City / Address</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--separator)]">
              {branches.map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 pr-4 font-mono font-semibold text-[var(--label)]">{b.code}</td>
                  <td className="py-2.5 pr-4 font-medium text-[var(--label)]">
                    {b.name}
                    {b.is_main && <span className="ml-2 rounded bg-[var(--fill-2)] px-1.5 py-0.5 text-[12px] font-semibold text-[var(--label-2)]">MAIN</span>}
                  </td>
                  <td className="py-2.5 pr-4 text-[var(--label-2)]">{[b.city, b.address].filter(Boolean).join(' · ') || '—'}</td>
                  <td className="py-2.5">
                    <StatusBadge tone={b.is_active ? 'success' : 'neutral'}>
                      {b.is_active ? 'active' : 'inactive'}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
              {branches.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-[var(--label-3)]">
                    No branches configured yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <form onSubmit={createBranch} className="mt-5 grid gap-2.5 border-t border-[var(--separator)] pt-4 sm:grid-cols-2 lg:grid-cols-6">
          <input
            required
            placeholder="Code (e.g. GULSHAN)"
            value={branchCode}
            onChange={(e) => setBranchCode(e.target.value)}
            className="h-9 rounded-lg border border-[var(--separator)] px-3 text-xs font-mono uppercase focus:border-[var(--accent)] focus:outline-none"
          />
          <input
            required
            placeholder="Branch name"
            value={branchName}
            onChange={(e) => setBranchName(e.target.value)}
            className="h-9 rounded-lg border border-[var(--separator)] px-3 text-xs focus:border-[var(--accent)] focus:outline-none"
          />
          <input
            placeholder="City"
            value={branchCity}
            onChange={(e) => setBranchCity(e.target.value)}
            className="h-9 rounded-lg border border-[var(--separator)] px-3 text-xs focus:border-[var(--accent)] focus:outline-none"
          />
          <input
            placeholder="Address"
            value={branchAddress}
            onChange={(e) => setBranchAddress(e.target.value)}
            className="h-9 rounded-lg border border-[var(--separator)] px-3 text-xs focus:border-[var(--accent)] focus:outline-none"
          />
          <input
            placeholder="Phone"
            value={branchPhone}
            onChange={(e) => setBranchPhone(e.target.value)}
            className="h-9 rounded-lg border border-[var(--separator)] px-3 text-xs focus:border-[var(--accent)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={branchFb.busy}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-fill)] px-3 text-xs font-semibold text-white transition hover:brightness-105 disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Branch
          </button>
        </form>
      </div>
    </div>
  );
}
