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
} from 'lucide-react';
import { StatusBadge } from '@qrdine/ui/Badge';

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

export function RestaurantSetupTab({ onSaved }: { onSaved?: () => void }) {
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');

  // Section A: Profile & Contact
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
  const [themePreset, setThemePreset] = useState<'minimal_editorial' | 'vibrant_fastfood' | 'cafe_modern'>('minimal_editorial');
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

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className={LABEL_CLASS}>Theme Preset</label>
            <select
              value={themePreset}
              onChange={(e) => setThemePreset(e.target.value as 'minimal_editorial' | 'vibrant_fastfood' | 'cafe_modern')}
              className={INPUT_CLASS}
            >
              <option value="minimal_editorial">Minimal Editorial</option>
              <option value="vibrant_fastfood">Vibrant Fastfood</option>
              <option value="cafe_modern">Cafe Modern</option>
            </select>
          </div>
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
          <button
            type="submit"
            disabled={themeFb.busy}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60"
          >
            {themeFb.busy ? 'Saving...' : 'Save Theme'}
          </button>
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
