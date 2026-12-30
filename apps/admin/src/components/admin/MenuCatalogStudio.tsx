'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Copy,
  Eye,
  EyeOff,
  Smartphone,
  LayoutGrid,
  List,
  Upload,
  Image as ImageIcon,
  Loader2,
  ExternalLink,
  Check,
  Clock,
  Flame,
  UtensilsCrossed,
  X,
  ChefHat,
} from 'lucide-react';
import { StatusBadge, orderStatusTone } from '@qrdine/ui/Badge';
import { Modal } from '@qrdine/ui/Modal';
import { APP_URLS } from '@qrdine/ui/urls';
import { MenuImageLibrary, type MenuLibraryItem } from './MenuImageLibrary';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fmt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
}

interface RestaurantMeta {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  operational_status: string;
  logo_url: string | null;
  banner_url: string | null;
}

interface RestaurantTheme {
  theme_preset: string;
  accent_color: string;
  background_color: string;
  text_color: string;
  menu_layout: 'grid' | 'list' | 'compact';
  tax_rate_bps: number;
  tax_inclusive: boolean;
}

interface Category {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
}

interface MenuItem {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  price_poisha: number;
  cost_poisha: number | null;
  image_url: string | null;
  image_asset_id: string | null;
  availability_status: 'in_stock' | 'low_stock' | 'sold_out' | 'temporarily_unavailable' | string;
  preparation_minutes: number;
  station_code: string;
  dietary_labels: string[];
  tags?: string[];
  allergens?: string[];
  sku?: string | null;
  tax_exempt?: boolean;
  spicy_level: number;
  is_published: boolean;
}

interface VariantRow {
  id: string;
  menu_item_id: string;
  name: string;
  price_delta_poisha: number;
  is_default: boolean;
}

interface AddonRow {
  id: string;
  menu_item_id: string;
  name: string;
  price_poisha: number;
}

interface ImageSuggestion {
  id: string;
  title: string;
  image_url: string;
  alt_text: string;
}

const DIETARY_PRESETS = ['Halal', 'Vegetarian', 'Vegan', 'Gluten-Free', 'Chef Special', 'Bestseller'];
const STATION_OPTIONS = ['kitchen', 'grill', 'fryer', 'bar', 'dessert'];
const ALLERGEN_PRESETS = ['Nuts', 'Dairy', 'Gluten', 'Shellfish', 'Eggs', 'Soy'];
const SPICE_PRESETS: Array<{ label: string; level: number }> = [
  { label: 'Mild', level: 0 },
  { label: 'Hot 1', level: 1 },
  { label: 'Hot 2', level: 2 },
  { label: 'Hot 3', level: 3 },
];
const CUSTOM_OPTS_KEY = 'qrdine_menu_custom_options';

interface CustomMenuOptions {
  stations: string[];
  badges: string[];
  spiceLevels: Array<{ label: string; level: number }>;
  allergens: string[];
}

function getSpiceTag(tags?: string[] | null): string | null {
  if (!tags) return null;
  const hit = tags.find((t) => t.startsWith('spice:') && t.length > 6);
  return hit ? hit.slice(6).trim() : null;
}

function stripSpiceTags(tags?: string[] | null): string[] {
  if (!tags) return [];
  return tags.filter((t) => !t.startsWith('spice:'));
}

function uniqCI(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const v = raw.trim();
    if (!v) continue;
    const key = v.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(v);
    }
  }
  return out;
}

const DEFAULT_THEME: RestaurantTheme = {
  theme_preset: 'minimal_editorial',
  accent_color: '#C2410C',
  background_color: '#FAF8F5',
  text_color: '#18181B',
  menu_layout: 'grid',
  tax_rate_bps: 0,
  tax_inclusive: false,
};

function availabilityLabel(status: string) {
  if (status === 'in_stock') return 'Available';
  if (status === 'low_stock') return 'Low Stock';
  if (status === 'sold_out') return 'Sold Out';
  if (status === 'temporarily_unavailable') return 'Paused';
  return status;
}

function calcMarginPct(pricePoisha: number, costPoisha: number | null | undefined): number | null {
  if (costPoisha == null || costPoisha <= 0 || pricePoisha <= 0) return null;
  return Math.round(((pricePoisha - costPoisha) / pricePoisha) * 100);
}

export function MenuCatalogStudio() {
  const [restaurant, setRestaurant] = useState<RestaurantMeta | null>(null);
  const [theme, setTheme] = useState<RestaurantTheme>(DEFAULT_THEME);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [addons, setAddons] = useState<AddonRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ ok?: string; err?: string }>({});

  // View & Filter state
  const [studioTab, setStudioTab] = useState<'menu' | 'library'>('menu');
  const [libraryPickerOpen, setLibraryPickerOpen] = useState(false);
  const [activeCatId, setActiveCatId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'sold_out' | 'hidden'>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [showPreview, setShowPreview] = useState(true);
  const [previewLayout, setPreviewLayout] = useState<'grid' | 'list' | 'compact'>('grid');
  const [previewCatId, setPreviewCatId] = useState<string>('all');
  const [previewSearch, setPreviewSearch] = useState('');
  const [previewItem, setPreviewItem] = useState<MenuItem | null>(null);
  const [previewVariantIdx, setPreviewVariantIdx] = useState(0);
  const [previewAddonIds, setPreviewAddonIds] = useState<Set<number>>(new Set());

  // Category inline CRUD
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [renamingCat, setRenamingCat] = useState(false);
  const [renameCatName, setRenameCatName] = useState('');
  const [confirmDeleteCat, setConfirmDeleteCat] = useState(false);
  const [confirmDeleteItemId, setConfirmDeleteItemId] = useState<string | null>(null);

  // Dish Create / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [dName, setDName] = useState('');
  const [dCatId, setDCatId] = useState('');
  const [dDesc, setDDesc] = useState('');
  const [dPriceBdt, setDPriceBdt] = useState('250');
  const [dCostBdt, setDCostBdt] = useState('');
  const [dPrepMins, setDPrepMins] = useState('15');
  const [dStation, setDStation] = useState('kitchen');
  const [dSpicy, setDSpicy] = useState(0);
  const [dSpiceLabel, setDSpiceLabel] = useState('');
  const [dDietary, setDDietary] = useState<string[]>([]);
  const [dAllergens, setDAllergens] = useState<string[]>([]);
  const [dCustomTag, setDCustomTag] = useState('');
  const [dAvailability, setDAvailability] = useState<'in_stock' | 'low_stock' | 'sold_out' | 'temporarily_unavailable'>('in_stock');
  const [dSku, setDSku] = useState('');
  const [dTaxExempt, setDTaxExempt] = useState(false);
  const [dImageUrl, setDImageUrl] = useState<string | null>(null);
  const [dImageUrlInput, setDImageUrlInput] = useState('');
  const [dImageAssetId, setDImageAssetId] = useState<string | null>(null);
  const [dImageDirty, setDImageDirty] = useState(false);
  const [dVariants, setDVariants] = useState<Array<{ name: string; deltaBdt: string }>>([]);
  const [dAddons, setDAddons] = useState<Array<{ name: string; priceBdt: string }>>([]);
  const [dSaving, setDSaving] = useState(false);
  const [dUploading, setDUploading] = useState(false);
  const [imgQuery, setImgQuery] = useState('');
  const [imgSuggestions, setImgSuggestions] = useState<ImageSuggestion[]>([]);

  // Custom option pools (persisted locally + merged with items from DB)
  const [customOpts, setCustomOpts] = useState<CustomMenuOptions>({
    stations: [],
    badges: [],
    spiceLevels: [],
    allergens: [],
  });
  const [modalAddingCat, setModalAddingCat] = useState(false);
  const [modalNewCatName, setModalNewCatName] = useState('');
  const [modalSavingCat, setModalSavingCat] = useState(false);
  const [addingStation, setAddingStation] = useState(false);
  const [newStationName, setNewStationName] = useState('');
  const [addingSpice, setAddingSpice] = useState(false);
  const [newSpiceLabel, setNewSpiceLabel] = useState('');
  const [newSpiceLevel, setNewSpiceLevel] = useState(1);
  const [newBadgeInput, setNewBadgeInput] = useState('');
  const [newAllergenInput, setNewAllergenInput] = useState('');

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CUSTOM_OPTS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<CustomMenuOptions>;
      setCustomOpts({
        stations: Array.isArray(parsed.stations) ? parsed.stations : [],
        badges: Array.isArray(parsed.badges) ? parsed.badges : [],
        spiceLevels: Array.isArray(parsed.spiceLevels) ? parsed.spiceLevels : [],
        allergens: Array.isArray(parsed.allergens) ? parsed.allergens : [],
      });
    } catch {
      // ignore corrupted localStorage
    }
  }, []);

  const persistCustomOpts = useCallback((updater: (prev: CustomMenuOptions) => CustomMenuOptions) => {
    setCustomOpts((prev) => {
      const next = updater(prev);
      try {
        window.localStorage.setItem(CUSTOM_OPTS_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/restaurant/menu');
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setFeedback({ err: d.error || 'Could not load menu catalog.' });
        return;
      }
      const d = await res.json();
      setRestaurant(d.restaurant || null);
      if (d.settings) {
        const merged: RestaurantTheme = {
          theme_preset: d.settings.theme_preset || DEFAULT_THEME.theme_preset,
          accent_color: d.settings.accent_color || DEFAULT_THEME.accent_color,
          background_color: d.settings.background_color || DEFAULT_THEME.background_color,
          text_color: d.settings.text_color || DEFAULT_THEME.text_color,
          menu_layout: d.settings.menu_layout || 'grid',
          tax_rate_bps: Number(d.settings.tax_rate_bps ?? 0),
          tax_inclusive: Boolean(d.settings.tax_inclusive),
        };
        setTheme(merged);
        setPreviewLayout(merged.menu_layout);
      }
      setCategories(d.categories || []);
      setItems(d.items || []);
      setVariants(d.variants || []);
      setAddons(d.addons || []);
    } catch {
      setFeedback({ err: 'Network error loading menu.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  const variantsByItem = useMemo(() => {
    const map = new Map<string, VariantRow[]>();
    for (const v of variants) {
      const list = map.get(v.menu_item_id) ?? [];
      list.push(v);
      map.set(v.menu_item_id, list);
    }
    return map;
  }, [variants]);

  const addonsByItem = useMemo(() => {
    const map = new Map<string, AddonRow[]>();
    for (const a of addons) {
      const list = map.get(a.menu_item_id) ?? [];
      list.push(a);
      map.set(a.menu_item_id, list);
    }
    return map;
  }, [addons]);

  const stationPool = useMemo(
    () => uniqCI([...STATION_OPTIONS, ...items.map((i) => i.station_code || ''), ...customOpts.stations]),
    [items, customOpts.stations]
  );

  const badgePool = useMemo(
    () => uniqCI([...DIETARY_PRESETS, ...items.flatMap((i) => i.dietary_labels || []), ...customOpts.badges]),
    [items, customOpts.badges]
  );

  const allergenPool = useMemo(
    () => uniqCI([...ALLERGEN_PRESETS, ...items.flatMap((i) => i.allergens || []), ...customOpts.allergens]),
    [items, customOpts.allergens]
  );

  const spicePool = useMemo(() => {
    const map = new Map<string, { label: string; level: number; isCustom: boolean }>();
    for (const sp of SPICE_PRESETS) map.set(sp.label.toLowerCase(), { ...sp, isCustom: false });
    for (const it of items) {
      const lbl = getSpiceTag(it.tags);
      if (lbl && !map.has(lbl.toLowerCase())) {
        map.set(lbl.toLowerCase(), { label: lbl, level: it.spicy_level || 0, isCustom: true });
      }
    }
    for (const sp of customOpts.spiceLevels) {
      if (sp?.label?.trim() && !map.has(sp.label.trim().toLowerCase())) {
        map.set(sp.label.trim().toLowerCase(), {
          label: sp.label.trim(),
          level: Math.max(0, Math.min(3, Number(sp.level) || 0)),
          isCustom: true,
        });
      }
    }
    return Array.from(map.values());
  }, [items, customOpts.spiceLevels]);

  const flashOk = (msg: string) => {
    setFeedback({ ok: msg });
    setTimeout(() => setFeedback((prev) => (prev.ok === msg ? {} : prev)), 2800);
  };

  function resetInlineCreators() {
    setModalAddingCat(false);
    setModalNewCatName('');
    setAddingStation(false);
    setNewStationName('');
    setAddingSpice(false);
    setNewSpiceLabel('');
    setNewSpiceLevel(1);
    setNewBadgeInput('');
    setNewAllergenInput('');
  }

  function openCreateDishWithLibraryImage(item: MenuLibraryItem) {
    setEditingItemId(null);
    setDName(item.title);
    const matchCat = categories.find(
      (c) =>
        c.name.toLowerCase() === item.category.toLowerCase() ||
        c.name.toLowerCase().includes(item.category.toLowerCase()) ||
        item.category.toLowerCase().includes(c.name.toLowerCase())
    );
    setDCatId(matchCat?.id || (activeCatId !== 'all' ? activeCatId : categories[0]?.id || ''));
    setDDesc(`${item.cuisine} · ${item.category}`);
    setDPriceBdt('250');
    setDCostBdt('');
    setDPrepMins('15');
    setDStation(item.category === 'Coffee & Tea' || item.category === 'Shakes' || item.category === 'Soft Drinks & Mocktails' || item.category === 'Cocktails & Spirits' ? 'bar' : item.category === 'Desserts' ? 'dessert' : 'kitchen');
    setDSpicy(0);
    setDSpiceLabel('');
    setDDietary(item.isHalalFriendly ? ['Halal'] : []);
    setDAllergens([]);
    setDCustomTag(item.cuisine);
    setDAvailability('in_stock');
    setDSku('');
    setDTaxExempt(false);
    setDImageUrl(item.imageUrl);
    setDImageUrlInput(item.imageUrl);
    setDImageAssetId(item.assetId && UUID_RE.test(item.assetId) ? item.assetId : null);
    setDImageDirty(true);
    setDVariants([]);
    setDAddons([]);
    setImgSuggestions([]);
    setImgQuery(item.title);
    resetInlineCreators();
    setStudioTab('menu');
    setModalOpen(true);
  }

  async function assignLibraryImageToDish(dishId: string, item: MenuLibraryItem): Promise<boolean> {
    setFeedback({});
    const res = await fetch('/api/restaurant/menu', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: dishId,
        imageUrl: item.imageUrl,
        imageAssetId: item.assetId && UUID_RE.test(item.assetId) ? item.assetId : null,
        approveImage: true,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setFeedback({ err: d.error || 'Could not apply image to dish.' });
      return false;
    }
    setItems((prev) =>
      prev.map((it) => (it.id === dishId ? { ...it, image_url: item.imageUrl } : it))
    );
    flashOk('Applied real photo to dish.');
    return true;
  }

  function openCreateDish() {
    setEditingItemId(null);
    setDName('');
    setDCatId(activeCatId !== 'all' ? activeCatId : categories[0]?.id || '');
    setDDesc('');
    setDPriceBdt('250');
    setDCostBdt('');
    setDPrepMins('15');
    setDStation('kitchen');
    setDSpicy(0);
    setDSpiceLabel('');
    setDDietary([]);
    setDAllergens([]);
    setDCustomTag('');
    setDAvailability('in_stock');
    setDSku('');
    setDTaxExempt(false);
    setDImageUrl(null);
    setDImageUrlInput('');
    setDImageAssetId(null);
    setDImageDirty(false);
    setDVariants([]);
    setDAddons([]);
    setImgSuggestions([]);
    setImgQuery('');
    resetInlineCreators();
    setModalOpen(true);
  }

  function openEditDish(item: MenuItem) {
    setEditingItemId(item.id);
    setDName(item.name);
    setDCatId(item.category_id);
    setDDesc(item.description || '');
    setDPriceBdt(String(item.price_poisha / 100));
    setDCostBdt(item.cost_poisha != null ? String(item.cost_poisha / 100) : '');
    setDPrepMins(String(item.preparation_minutes));
    setDStation(item.station_code || 'kitchen');
    setDSpicy(item.spicy_level || 0);
    setDSpiceLabel(getSpiceTag(item.tags) || '');
    setDDietary(item.dietary_labels || []);
    setDAllergens(item.allergens || []);
    setDCustomTag(stripSpiceTags(item.tags).join(', '));
    setDAvailability(
      item.availability_status === 'low_stock' ||
        item.availability_status === 'sold_out' ||
        item.availability_status === 'temporarily_unavailable'
        ? item.availability_status
        : 'in_stock'
    );
    setDSku(item.sku || '');
    setDTaxExempt(Boolean(item.tax_exempt));
    setDImageUrl(item.image_url);
    setDImageUrlInput(item.image_url || '');
    setDImageAssetId(item.image_asset_id);
    setDImageDirty(false);
    setDVariants(
      (variantsByItem.get(item.id) ?? []).map((v) => ({
        name: v.name,
        deltaBdt: String(v.price_delta_poisha / 100),
      }))
    );
    setDAddons(
      (addonsByItem.get(item.id) ?? []).map((a) => ({
        name: a.name,
        priceBdt: String(a.price_poisha / 100),
      }))
    );
    setImgSuggestions([]);
    setImgQuery(item.name);
    resetInlineCreators();
    setModalOpen(true);
  }

  async function createCategoryInModal() {
    const name = modalNewCatName.trim();
    if (name.length < 2) return;
    setModalSavingCat(true);
    setFeedback({});
    try {
      const res = await fetch('/api/restaurant/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity: 'category', name }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ err: d.error || 'Could not create category.' });
        return;
      }
      if (d.created?.id) {
        setCategories((prev) => [...prev, d.created as Category]);
        setDCatId(d.created.id);
      }
      setModalNewCatName('');
      setModalAddingCat(false);
      flashOk(`Category "${name}" created.`);
    } finally {
      setModalSavingCat(false);
    }
  }

  function addCustomStation() {
    const st = newStationName.trim().toLowerCase();
    if (!st) return;
    persistCustomOpts((prev) => ({ ...prev, stations: uniqCI([...prev.stations, st]) }));
    setDStation(st);
    setNewStationName('');
    setAddingStation(false);
  }

  function addCustomSpice() {
    const lbl = newSpiceLabel.trim();
    if (!lbl) return;
    const lvl = Math.max(0, Math.min(3, newSpiceLevel));
    persistCustomOpts((prev) => {
      const exists = prev.spiceLevels.some((s) => s.label.toLowerCase() === lbl.toLowerCase());
      return exists ? prev : { ...prev, spiceLevels: [...prev.spiceLevels, { label: lbl, level: lvl }] };
    });
    setDSpiceLabel(lbl);
    setDSpicy(lvl);
    setNewSpiceLabel('');
    setNewSpiceLevel(1);
    setAddingSpice(false);
  }

  function addCustomBadge() {
    const badge = newBadgeInput.trim();
    if (!badge) return;
    persistCustomOpts((prev) => ({ ...prev, badges: uniqCI([...prev.badges, badge]) }));
    setDDietary((prev) => uniqCI([...prev, badge]));
    setNewBadgeInput('');
  }

  function removeCustomBadge(badge: string) {
    persistCustomOpts((prev) => ({
      ...prev,
      badges: prev.badges.filter((b) => b.toLowerCase() !== badge.toLowerCase()),
    }));
  }

  function addCustomAllergen() {
    const al = newAllergenInput.trim();
    if (!al) return;
    persistCustomOpts((prev) => ({ ...prev, allergens: uniqCI([...prev.allergens, al]) }));
    setDAllergens((prev) => uniqCI([...prev, al]));
    setNewAllergenInput('');
  }

  function removeCustomAllergen(al: string) {
    persistCustomOpts((prev) => ({
      ...prev,
      allergens: prev.allergens.filter((x) => x.toLowerCase() !== al.toLowerCase()),
    }));
  }

  function applyDirectImageUrl() {
    const url = dImageUrlInput.trim();
    if (!url) return;
    setDImageUrl(url);
    setDImageAssetId(null);
    setDImageDirty(true);
  }

  async function duplicateDish(item: MenuItem) {
    setFeedback({});
    const itemVars = (variantsByItem.get(item.id) ?? []).map((v) => ({
      name: v.name,
      priceDeltaPoisha: v.price_delta_poisha,
    }));
    const itemAdds = (addonsByItem.get(item.id) ?? []).map((a) => ({
      name: a.name,
      pricePoisha: a.price_poisha,
    }));
    const res = await fetch('/api/restaurant/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entity: 'item',
        categoryId: item.category_id,
        name: `${item.name} (Copy)`,
        description: item.description || undefined,
        pricePoisha: item.price_poisha,
        costPoisha: item.cost_poisha,
        preparationMinutes: item.preparation_minutes,
        stationCode: item.station_code,
        spicyLevel: item.spicy_level,
        dietaryLabels: item.dietary_labels || [],
        tags: item.tags || [],
        allergens: item.allergens || [],
        sku: item.sku || null,
        taxExempt: Boolean(item.tax_exempt),
        imageUrl: item.image_url,
        imageAssetId: item.image_asset_id,
        approveImage: Boolean(item.image_url),
        variants: itemVars,
        addons: itemAdds,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setFeedback({ err: d.error || 'Could not duplicate dish.' });
      return;
    }
    await load();
    flashOk(`Duplicated "${item.name}".`);
  }

  async function uploadPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setDUploading(true);
    setFeedback({});
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/restaurant/upload', { method: 'POST', body: fd });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ err: d.error || 'Photo upload failed.' });
        return;
      }
      setDImageUrl(d.url);
      setDImageAssetId(null);
      setDImageDirty(true);
    } finally {
      setDUploading(false);
      e.target.value = '';
    }
  }

  async function searchStockPhotos() {
    const res = await fetch(`/api/restaurant/menu?suggestImage=${encodeURIComponent(imgQuery)}`);
    if (res.ok) {
      const d = await res.json();
      setImgSuggestions(d.suggestions || []);
    }
  }

  async function saveDish(e: React.FormEvent) {
    e.preventDefault();
    if (!dCatId) {
      setFeedback({ err: 'Please create or select a category first.' });
      return;
    }
    setDSaving(true);
    setFeedback({});
    try {
      const extraTags = dCustomTag
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const combinedTags = uniqCI([
        ...(dSpiceLabel.trim() ? [`spice:${dSpiceLabel.trim()}`] : []),
        ...extraTags,
      ]);
      const combinedBadges = uniqCI(dDietary);
      const combinedAllergens = uniqCI(dAllergens);
      const pricePoisha = Math.max(0, Math.round(Number(dPriceBdt || 0) * 100));
      const costPoisha = dCostBdt.trim() !== '' ? Math.max(0, Math.round(Number(dCostBdt) * 100)) : null;
      const cleanVariants = dVariants
        .filter((v) => v.name.trim())
        .map((v) => ({ name: v.name.trim(), priceDeltaPoisha: Math.round((Number(v.deltaBdt) || 0) * 100) }));
      const cleanAddons = dAddons
        .filter((a) => a.name.trim())
        .map((a) => ({ name: a.name.trim(), pricePoisha: Math.max(0, Math.round((Number(a.priceBdt) || 0) * 100)) }));

      if (editingItemId) {
        const res = await fetch('/api/restaurant/menu', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            entity: 'item',
            id: editingItemId,
            categoryId: dCatId,
            name: dName.trim(),
            description: dDesc.trim() || null,
            pricePoisha,
            costPoisha,
            preparationMinutes: Math.max(1, Math.min(180, Math.round(Number(dPrepMins || 15)))),
            stationCode: dStation.trim() || 'kitchen',
            spicyLevel: dSpicy,
            dietaryLabels: combinedBadges,
            tags: combinedTags,
            allergens: combinedAllergens,
            availabilityStatus: dAvailability,
            sku: dSku.trim() || null,
            taxExempt: dTaxExempt,
            approveImage: dImageDirty,
            imageUrl: dImageDirty ? dImageUrl : undefined,
            imageAssetId: dImageDirty ? dImageAssetId : undefined,
            variants: cleanVariants,
            addons: cleanAddons,
          }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFeedback({ err: d.error || 'Could not update dish.' });
          return;
        }
        setModalOpen(false);
        await load();
        flashOk(`Updated "${dName.trim()}".`);
      } else {
        const res = await fetch('/api/restaurant/menu', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            entity: 'item',
            categoryId: dCatId,
            name: dName.trim(),
            description: dDesc.trim() || undefined,
            pricePoisha,
            costPoisha,
            preparationMinutes: Math.max(1, Math.min(180, Math.round(Number(dPrepMins || 15)))),
            stationCode: dStation.trim() || 'kitchen',
            spicyLevel: dSpicy,
            dietaryLabels: combinedBadges,
            tags: combinedTags,
            allergens: combinedAllergens,
            availabilityStatus: dAvailability,
            sku: dSku.trim() || null,
            taxExempt: dTaxExempt,
            approveImage: Boolean(dImageUrl),
            imageUrl: dImageUrl,
            imageAssetId: dImageAssetId,
            variants: cleanVariants,
            addons: cleanAddons,
          }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFeedback({ err: d.error || 'Could not create dish.' });
          return;
        }
        setModalOpen(false);
        await load();
        flashOk(`Added "${dName.trim()}" to menu.`);
      }
    } finally {
      setDSaving(false);
    }
  }

  async function patchQuick(id: string, payload: Record<string, unknown>, okMsg?: string) {
    const isItemQuick = payload.entity !== 'category';
    let prevItems: MenuItem[] | null = null;
    if (isItemQuick && (payload.availabilityStatus !== undefined || payload.isPublished !== undefined || payload.deleteItem)) {
      prevItems = items;
      if (payload.deleteItem) {
        setItems((cur) => cur.filter((it) => it.id !== id));
      } else {
        setItems((cur) =>
          cur.map((it) =>
            it.id === id
              ? {
                  ...it,
                  ...(payload.availabilityStatus !== undefined
                    ? { availability_status: String(payload.availabilityStatus) }
                    : {}),
                  ...(payload.isPublished !== undefined
                    ? { is_published: Boolean(payload.isPublished) }
                    : {}),
                }
              : it
          )
        );
      }
    }

    const res = await fetch('/api/restaurant/menu', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...payload }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (prevItems) setItems(prevItems);
      setFeedback({ err: d.error || 'Update failed.' });
      return;
    }
    if (!isItemQuick) {
      await load();
    }
    if (okMsg) flashOk(okMsg);
  }

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const res = await fetch('/api/restaurant/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entity: 'category', name: newCatName.trim() }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setFeedback({ err: d.error || 'Could not create category.' });
      return;
    }
    setNewCatName('');
    setAddingCat(false);
    await load();
    if (d.created?.id) setActiveCatId(d.created.id);
    flashOk('Category added.');
  }

  async function renameCategory(e: React.FormEvent) {
    e.preventDefault();
    if (activeCatId === 'all' || !renameCatName.trim()) return;
    await patchQuick(activeCatId, { entity: 'category', action: 'update', name: renameCatName.trim() }, 'Category renamed.');
    setRenamingCat(false);
  }

  async function deleteCategory() {
    if (activeCatId === 'all') return;
    const res = await fetch('/api/restaurant/menu', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entity: 'category', action: 'delete', id: activeCatId }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setFeedback({ err: d.error || 'Could not delete category.' });
      setConfirmDeleteCat(false);
      return;
    }
    setConfirmDeleteCat(false);
    setActiveCatId('all');
    await load();
    flashOk('Category deleted.');
  }

  // Filtered catalog items
  const normSearch = searchQuery.trim().toLowerCase();
  const filteredItems = useMemo(() => {
    return items.filter((it) => {
      if (activeCatId !== 'all' && it.category_id !== activeCatId) return false;
      if (statusFilter === 'hidden' && it.is_published) return false;
      if (statusFilter !== 'all' && statusFilter !== 'hidden' && it.availability_status !== statusFilter) return false;
      if (
        normSearch &&
        !it.name.toLowerCase().includes(normSearch) &&
        !(it.description || '').toLowerCase().includes(normSearch) &&
        !(it.dietary_labels || []).some((l) => l.toLowerCase().includes(normSearch))
      ) {
        return false;
      }
      return true;
    });
  }, [items, activeCatId, statusFilter, normSearch]);

  // Live Customer Preview items (merges modal draft live!)
  const livePreviewItems = useMemo(() => {
    const base = items.filter((it) => it.is_published);
    let merged = base;
    if (modalOpen && dName.trim()) {
      const draftObj: MenuItem = {
        id: editingItemId || '__draft__',
        category_id: dCatId || categories[0]?.id || '',
        name: dName.trim(),
        description: dDesc.trim() || null,
        price_poisha: Math.max(0, Math.round(Number(dPriceBdt || 0) * 100)),
        cost_poisha: null,
        image_url: dImageUrl,
        image_asset_id: dImageAssetId,
        availability_status: dAvailability,
        preparation_minutes: Math.max(1, Math.round(Number(dPrepMins || 15))),
        station_code: dStation,
        dietary_labels: dDietary,
        tags: uniqCI([
          ...(dSpiceLabel.trim() ? [`spice:${dSpiceLabel.trim()}`] : []),
          ...dCustomTag.split(',').map((s) => s.trim()).filter(Boolean),
        ]),
        allergens: dAllergens,
        sku: dSku.trim() || null,
        tax_exempt: dTaxExempt,
        spicy_level: dSpicy,
        is_published: true,
      };
      if (editingItemId) {
        merged = base.map((it) => (it.id === editingItemId ? draftObj : it));
      } else {
        merged = [draftObj, ...base];
      }
    }
    const q = previewSearch.trim().toLowerCase();
    return merged.filter((it) => {
      if (previewCatId !== 'all' && it.category_id !== previewCatId) return false;
      if (q && !it.name.toLowerCase().includes(q) && !(it.description || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, modalOpen, editingItemId, dName, dCatId, dDesc, dPriceBdt, dImageUrl, dImageAssetId, dAvailability, dPrepMins, dStation, dDietary, dSpiceLabel, dCustomTag, dAllergens, dSku, dTaxExempt, dSpicy, categories, previewCatId, previewSearch]);

  const liveCount = items.filter((i) => i.is_published && i.availability_status !== 'sold_out').length;
  const alertCount = items.filter((i) => i.availability_status === 'low_stock' || i.availability_status === 'sold_out').length;
  const draftMargin = calcMarginPct(
    Math.round(Number(dPriceBdt || 0) * 100),
    dCostBdt.trim() !== '' ? Math.round(Number(dCostBdt) * 100) : null
  );

  // Preview item detail math
  const activePreviewVariants = previewItem ? variantsByItem.get(previewItem.id) ?? [] : [];
  const activePreviewAddons = previewItem ? addonsByItem.get(previewItem.id) ?? [] : [];
  const previewTotalPoisha = useMemo(() => {
    if (!previewItem) return 0;
    const varDelta = activePreviewVariants[previewVariantIdx]?.price_delta_poisha ?? 0;
    const addonsSum = activePreviewAddons.reduce(
      (acc, a, idx) => (previewAddonIds.has(idx) ? acc + Number(a.price_poisha) : acc),
      0
    );
    return Math.max(0, Number(previewItem.price_poisha) + Number(varDelta) + addonsSum);
  }, [previewItem, activePreviewVariants, previewVariantIdx, activePreviewAddons, previewAddonIds]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-[var(--label-2)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-text)]" />
        Loading menu catalog...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Studio Mode Switch: My Menu | 1,200+ Real Image Library */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-1">
          <button
            type="button"
            onClick={() => setStudioTab('menu')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition ${
              studioTab === 'menu'
                ? 'bg-[var(--accent-fill)] text-[var(--accent-fill-text)] shadow-xs'
                : 'text-[var(--label-2)] hover:text-[var(--label)]'
            }`}
          >
            <UtensilsCrossed className="h-3.5 w-3.5" />
            My Menu ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setStudioTab('library')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition ${
              studioTab === 'library'
                ? 'bg-[var(--accent-fill)] text-[var(--accent-fill-text)] shadow-xs'
                : 'text-[var(--label-2)] hover:text-[var(--label)]'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Menu Image Library (1,200+)
          </button>
        </div>

        {studioTab === 'library' && (
          <button
            type="button"
            onClick={() => {
              setStudioTab('menu');
              openCreateDish();
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-3.5 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
          >
            <Plus className="h-3.5 w-3.5" />
            Blank Dish
          </button>
        )}
      </div>

      {studioTab === 'library' ? (
        <MenuImageLibrary
          mode="browse"
          dishes={items.map((it) => ({
            id: it.id,
            name: it.name,
            category_id: it.category_id,
            image_url: it.image_url,
          }))}
          onCreateDishWithImage={openCreateDishWithLibraryImage}
          onAssignToDish={assignLibraryImageToDish}
        />
      ) : (
      <>
      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] px-4 py-3.5">
          <p className="text-[12px] font-medium text-[var(--label-2)]">Total Dishes</p>
          <p className="mt-0.5 font-mono text-xl font-bold text-[var(--label)] tabular-nums">{items.length}</p>
        </div>
        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] px-4 py-3.5">
          <p className="text-[12px] font-medium text-[var(--label-2)]">Live on Menu</p>
          <p className="mt-0.5 font-mono text-xl font-bold text-[var(--green)] tabular-nums">{liveCount}</p>
        </div>
        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] px-4 py-3.5">
          <p className="text-[12px] font-medium text-[var(--label-2)]">Low / Sold Out</p>
          <p className="mt-0.5 font-mono text-xl font-bold text-[var(--orange)] tabular-nums">{alertCount}</p>
        </div>
        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] px-4 py-3.5">
          <p className="text-[12px] font-medium text-[var(--label-2)]">Categories</p>
          <p className="mt-0.5 font-mono text-xl font-bold text-[var(--label)] tabular-nums">{categories.length}</p>
        </div>
      </div>

      {/* Inline Feedback */}
      {(feedback.ok || feedback.err) && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium ${
            feedback.err
              ? 'border-[var(--badge-danger-border)] bg-[var(--badge-danger-bg)] text-[var(--badge-danger-text)]'
              : 'border-[var(--badge-success-border)] bg-[var(--badge-success-bg)] text-[var(--badge-success-text)]'
          }`}
        >
          {!feedback.err && <Check className="h-3.5 w-3.5" />}
          <span>{feedback.err || feedback.ok}</span>
        </div>
      )}

      {/* Main Split: Catalog Editor + Live Phone Preview */}
      <div className={`grid gap-6 ${showPreview ? 'xl:grid-cols-[1fr_360px]' : ''}`}>
        {/* Left: Catalog Editor */}
        <div className="min-w-0 space-y-4">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-3">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1 max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--label-3)]" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search dishes, tags..."
                  className="h-9 w-full rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/55 pl-8 pr-3 text-xs text-[var(--label)] placeholder:text-[var(--label-3)] focus:border-[var(--accent)] focus:bg-[var(--bg-cell)] focus:outline-none"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                aria-label="Filter availability"
                className="h-9 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-xs font-medium text-[var(--label)]"
              >
                <option value="all">All Status</option>
                <option value="in_stock">Available</option>
                <option value="low_stock">Low Stock</option>
                <option value="sold_out">Sold Out</option>
                <option value="hidden">Hidden</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/55 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  title="Card Grid"
                  className={`flex h-7 w-7 items-center justify-center rounded-md ${
                    viewMode === 'cards' ? 'bg-[var(--bg-cell)] text-[var(--label)] shadow-xs' : 'text-[var(--label-2)]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  title="Compact Table"
                  className={`flex h-7 w-7 items-center justify-center rounded-md ${
                    viewMode === 'table' ? 'bg-[var(--bg-cell)] text-[var(--label)] shadow-xs' : 'text-[var(--label-2)]'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
                  showPreview
                    ? 'border-[var(--accent-fill)] bg-[var(--accent-fill)] text-[var(--accent-fill-text)]'
                    : 'border-[var(--separator)] bg-[var(--bg-cell)] text-[var(--label)] hover:bg-[var(--fill-2)]/55'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Preview
              </button>

              <button
                type="button"
                onClick={openCreateDish}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-fill)] px-3.5 text-xs font-semibold text-[var(--accent-fill-text)] transition hover:brightness-105"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Dish
              </button>
            </div>
          </div>

          {/* Category Rail with Inline CRUD */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveCatId('all')}
              className={`h-8 rounded-full border px-3 text-xs font-semibold transition ${
                activeCatId === 'all'
                  ? 'border-[var(--accent-fill)] bg-[var(--accent-fill)] text-[var(--accent-fill-text)]'
                  : 'border-[var(--separator)] bg-[var(--bg-cell)] text-[var(--label)] hover:bg-[var(--fill-2)]/55'
              }`}
            >
              All <span className="ml-1 opacity-70 tabular-nums">{items.length}</span>
            </button>
            {categories.map((c) => {
              const cnt = items.filter((i) => i.category_id === c.id).length;
              const active = activeCatId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setActiveCatId(c.id);
                    setRenamingCat(false);
                    setConfirmDeleteCat(false);
                  }}
                  className={`h-8 rounded-full border px-3 text-xs font-semibold transition ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-fill)] text-[var(--accent-fill-text)]'
                      : 'border-[var(--separator)] bg-[var(--bg-cell)] text-[var(--label)] hover:bg-[var(--fill-2)]/55'
                  }`}
                >
                  {c.name} <span className="ml-1 opacity-75 tabular-nums">{cnt}</span>
                </button>
              );
            })}

            {addingCat ? (
              <form onSubmit={createCategory} className="inline-flex items-center gap-1">
                <input
                  autoFocus
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Category name"
                  className="h-8 w-36 rounded-full border border-[var(--separator)] bg-[var(--bg-cell)] px-3 text-xs focus:border-[var(--accent)] focus:outline-none"
                />
                <button type="submit" className="h-8 rounded-full bg-[var(--accent-fill)] px-3 text-xs font-semibold text-[var(--accent-fill-text)]">
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => setAddingCat(false)}
                  className="h-8 rounded-full px-2 text-xs text-[var(--label-2)] hover:bg-[var(--fill-2)]"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAddingCat(true)}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-[var(--separator)] px-3 text-xs font-medium text-[var(--label-2)] hover:border-zinc-500 hover:text-[var(--label)]"
              >
                <Plus className="h-3.5 w-3.5" />
                Category
              </button>
            )}

            {activeCatId !== 'all' && !addingCat && (
              <div className="ml-1 inline-flex items-center gap-1 border-l border-[var(--separator)] pl-2">
                {renamingCat ? (
                  <form onSubmit={renameCategory} className="inline-flex items-center gap-1">
                    <input
                      autoFocus
                      value={renameCatName}
                      onChange={(e) => setRenameCatName(e.target.value)}
                      className="h-7 w-32 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2 text-xs"
                    />
                    <button type="submit" className="h-7 rounded-lg bg-[var(--accent-fill)] px-2.5 text-[12px] font-semibold text-[var(--accent-fill-text)]">
                      Save
                    </button>
                    <button type="button" onClick={() => setRenamingCat(false)} className="h-7 px-2 text-[12px] text-[var(--label-2)]">
                      Cancel
                    </button>
                  </form>
                ) : confirmDeleteCat ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void deleteCategory()}
                      className="h-7 rounded-lg bg-rose-700 px-2.5 text-[12px] font-semibold text-white"
                    >
                      Confirm Delete
                    </button>
                    <button type="button" onClick={() => setConfirmDeleteCat(false)} className="h-7 px-2 text-[12px] text-[var(--label-2)]">
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const cur = categories.find((x) => x.id === activeCatId);
                        setRenameCatName(cur?.name || '');
                        setRenamingCat(true);
                      }}
                      title="Rename category"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] text-[var(--label-2)] hover:bg-[var(--fill-2)]/55"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCat(true)}
                      title="Delete empty category"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--badge-danger-border)] bg-[var(--badge-danger-bg)] text-[var(--badge-danger-text)] hover:brightness-95"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Dishes: Card Grid View */}
          {viewMode === 'cards' ? (
            <div className="grid gap-3.5 sm:grid-cols-2">
              {filteredItems.map((it) => {
                const cat = categories.find((c) => c.id === it.category_id);
                const vCount = (variantsByItem.get(it.id) ?? []).length;
                const aCount = (addonsByItem.get(it.id) ?? []).length;
                const margin = calcMarginPct(it.price_poisha, it.cost_poisha);
                const isConfirming = confirmDeleteItemId === it.id;

                return (
                  <article
                    key={it.id}
                    className={`flex flex-col justify-between rounded-xl border bg-[var(--bg-cell)] p-4 transition hover:border-[var(--separator)] ${
                      !it.is_published ? 'border-dashed border-[var(--separator)] opacity-75' : 'border-[var(--separator)]'
                    }`}
                  >
                    <div>
                      <div className="flex gap-3">
                        {it.image_url ? (
                          <img
                            src={it.image_url}
                            alt={it.name}
                            className="h-18 w-18 shrink-0 rounded-lg border border-[var(--separator)] object-cover"
                          />
                        ) : (
                          <div className="flex h-18 w-18 shrink-0 items-center justify-center rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/55 text-zinc-300">
                            <UtensilsCrossed className="h-6 w-6" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="truncate text-sm font-bold text-[var(--label)]">{it.name}</h3>
                            <span className="shrink-0 font-mono text-sm font-bold text-[var(--label)] tabular-nums">
                              {fmt(it.price_poisha)}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[var(--label-2)]">
                            {it.description || 'No description yet.'}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]">
                            <span className="rounded bg-[var(--fill-2)] px-1.5 py-0.5 font-medium text-[var(--label)]">
                              {cat?.name || 'Uncategorized'}
                            </span>
                            <span className="inline-flex items-center gap-0.5 rounded bg-[var(--fill-2)]/55 px-1.5 py-0.5 text-[var(--label-2)]">
                              <Clock className="h-2.5 w-2.5" />
                              {it.preparation_minutes}m
                            </span>
                            <span className="inline-flex items-center gap-0.5 rounded bg-[var(--fill-2)]/55 px-1.5 py-0.5 capitalize text-[var(--label-2)]">
                              <ChefHat className="h-2.5 w-2.5" />
                              {it.station_code}
                            </span>
                            {(getSpiceTag(it.tags) || it.spicy_level > 0) && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-[var(--badge-danger-bg)] px-1.5 py-0.5 font-medium text-[var(--badge-danger-text)]">
                                <Flame className="h-2.5 w-2.5" />
                                {getSpiceTag(it.tags) || it.spicy_level}
                              </span>
                            )}
                            {it.tax_exempt && (
                              <span className="rounded bg-violet-50 px-1.5 py-0.5 font-medium text-violet-700">
                                Tax-free
                              </span>
                            )}
                            {it.sku && (
                              <span className="rounded bg-[var(--fill-2)] px-1.5 py-0.5 font-mono text-[var(--label-2)]">
                                {it.sku}
                              </span>
                            )}
                            {margin !== null && (
                              <span className="rounded bg-[var(--badge-success-bg)] px-1.5 py-0.5 font-mono font-semibold text-[var(--badge-success-text)] tabular-nums">
                                {margin}% margin
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {(vCount > 0 || aCount > 0 || (it.dietary_labels || []).length > 0 || (it.allergens || []).length > 0) && (
                        <div className="mt-2.5 flex flex-wrap gap-1 border-t border-[var(--separator)] pt-2.5 text-[12px]">
                          {(it.dietary_labels || []).map((tag) => (
                            <span key={tag} className="rounded-full border border-[var(--separator)] px-2 py-0.5 font-medium text-[var(--label-2)]">
                              {tag}
                            </span>
                          ))}
                          {(it.allergens || []).length > 0 && (
                            <span className="rounded-full bg-[var(--badge-warning-bg)] px-2 py-0.5 font-medium text-[var(--badge-warning-text)]">
                              Contains: {(it.allergens || []).join(', ')}
                            </span>
                          )}
                          {vCount > 0 && (
                            <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-medium text-[var(--accent-text)]">
                              {vCount} variant{vCount > 1 ? 's' : ''}
                            </span>
                          )}
                          {aCount > 0 && (
                            <span className="rounded-full bg-sky-50 px-2 py-0.5 font-medium text-sky-800">
                              {aCount} add-on{aCount > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Quick Actions */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--separator)] pt-3">
                      <div className="flex items-center gap-1.5">
                        <select
                          value={it.availability_status}
                          onChange={(e) => void patchQuick(it.id, { availabilityStatus: e.target.value })}
                          aria-label={`Availability for ${it.name}`}
                          className="h-7 rounded-md border border-[var(--separator)] bg-[var(--fill-2)]/55 px-1.5 text-[12px] font-medium text-[var(--label)]"
                        >
                          <option value="in_stock">Available</option>
                          <option value="low_stock">Low Stock</option>
                          <option value="temporarily_unavailable">Paused</option>
                          <option value="sold_out">Sold Out</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => void patchQuick(it.id, { isPublished: !it.is_published })}
                          title={it.is_published ? 'Hide from customer menu' : 'Publish to customer menu'}
                          className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[12px] font-semibold transition ${
                            it.is_published
                              ? 'border-[var(--badge-success-border)] bg-[var(--badge-success-bg)] text-[var(--badge-success-text)]'
                              : 'border-[var(--separator)] bg-[var(--fill-2)] text-[var(--label-2)]'
                          }`}
                        >
                          {it.is_published ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                          {it.is_published ? 'Live' : 'Hidden'}
                        </button>
                      </div>

                      {isConfirming ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteItemId(null);
                              void patchQuick(it.id, { deleteItem: true }, `Removed "${it.name}".`);
                            }}
                            className="h-7 rounded-md bg-rose-700 px-2 text-[12px] font-semibold text-white"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteItemId(null)}
                            className="h-7 rounded-md border border-[var(--separator)] px-2 text-[12px] text-[var(--label-2)]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditDish(it)}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--separator)] bg-[var(--bg-cell)] px-2 text-[12px] font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void duplicateDish(it)}
                            title="Duplicate dish"
                            className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--separator)] bg-[var(--bg-cell)] text-[var(--label-2)] hover:bg-[var(--fill-2)]/55"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteItemId(it.id)}
                            title="Remove dish"
                            className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--badge-danger-border)] bg-[var(--badge-danger-bg)] text-[var(--badge-danger-text)] hover:brightness-95"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}

              {filteredItems.length === 0 && (
                <div className="col-span-full rounded-xl border border-dashed border-[var(--separator)] bg-[var(--bg-cell)] p-12 text-center">
                  <p className="text-sm font-semibold text-[var(--label)]">No dishes found</p>
                  <p className="mt-1 text-xs text-[var(--label-2)]">Adjust your filters or add a new dish to your menu.</p>
                </div>
              )}
            </div>
          ) : (
            /* Compact Table View */
            <div className="overflow-hidden rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[660px] text-left text-xs">
                  <thead className="border-b border-[var(--separator)] bg-[var(--fill-2)]/55 text-[12px] font-semibold uppercase tracking-wide text-[var(--label-2)]">
                    <tr>
                      <th className="px-4 py-2.5">Dish</th>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5 text-right">Price</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Live</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--separator)]">
                    {filteredItems.map((it) => {
                      const cat = categories.find((c) => c.id === it.category_id);
                      const margin = calcMarginPct(it.price_poisha, it.cost_poisha);
                      return (
                        <tr key={it.id} className={!it.is_published ? 'bg-[var(--fill-2)]/55 opacity-75' : 'hover:bg-[var(--fill-2)]/55'}>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2.5">
                              {it.image_url ? (
                                <img src={it.image_url} alt={it.name} className="h-9 w-9 rounded-md border border-[var(--separator)] object-cover" />
                              ) : (
                                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[var(--fill-2)] text-[var(--label-3)]">
                                  <UtensilsCrossed className="h-4 w-4" />
                                </div>
                              )}
                              <div>
                                <p className="font-semibold text-[var(--label)]">{it.name}</p>
                                <p className="text-[12px] text-[var(--label-2)]">
                                  {it.preparation_minutes}m · {it.station_code}
                                  {margin !== null ? ` · ${margin}% margin` : ''}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-[var(--label-2)]">{cat?.name || '—'}</td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold text-[var(--label)] tabular-nums">
                            {fmt(it.price_poisha)}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge tone={orderStatusTone(it.availability_status)}>
                              {availabilityLabel(it.availability_status)}
                            </StatusBadge>
                          </td>
                          <td className="px-4 py-2.5">
                            <button
                              type="button"
                              onClick={() => void patchQuick(it.id, { isPublished: !it.is_published })}
                              className={`inline-flex h-6 items-center gap-1 rounded px-2 text-[12px] font-semibold ${
                                it.is_published ? 'bg-[var(--badge-success-bg)] text-[var(--badge-success-text)]' : 'bg-[var(--fill-2)] text-[var(--label-2)]'
                              }`}
                            >
                              {it.is_published ? 'Live' : 'Hidden'}
                            </button>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex gap-1">
                              <button
                                type="button"
                                onClick={() => openEditDish(it)}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--separator)] px-2 font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => void duplicateDish(it)}
                                className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--separator)] text-[var(--label-2)] hover:bg-[var(--fill-2)]/55"
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right: Sticky Live Customer Phone Preview */}
        {showPreview && (
          <aside className="xl:sticky xl:top-[76px] xl:self-start">
            <div className="mb-2 flex items-center justify-between px-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--label)]">
                <Smartphone className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                Live Customer Preview
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  value={previewLayout}
                  onChange={(e) => setPreviewLayout(e.target.value as 'grid' | 'list' | 'compact')}
                  aria-label="Preview layout"
                  className="h-6 rounded border border-[var(--separator)] bg-[var(--bg-cell)] px-1.5 text-[12px] font-medium text-[var(--label-2)]"
                >
                  <option value="grid">Grid</option>
                  <option value="list">List</option>
                  <option value="compact">Compact</option>
                </select>
                {restaurant?.slug && (
                  <a
                    href={`${APP_URLS.customer}/r/${restaurant.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-6 items-center gap-0.5 rounded border border-[var(--separator)] bg-[var(--bg-cell)] px-2 text-[12px] font-semibold text-[var(--accent-text)] hover:bg-[var(--fill-2)]/55"
                  >
                    Open
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                )}
              </div>
            </div>

            {/* Phone Bezel */}
            <div data-keep-dark="true" className="mx-auto w-full max-w-[344px] rounded-[28px] border-[6px] border-zinc-900 bg-zinc-900 p-1 shadow-lg">
              <div data-keep-dark="true" className="mx-auto mb-1.5 h-3.5 w-24 rounded-b-xl bg-zinc-900" />
              <div
                style={{
                  backgroundColor: theme.background_color,
                  color: theme.text_color,
                }}
                className="relative flex h-[600px] flex-col overflow-hidden rounded-[22px]"
              >
                {/* Guest Menu Header */}
                <div className="relative shrink-0 border-b border-black/10">
                  {restaurant?.banner_url ? (
                    <div className="h-20 w-full overflow-hidden">
                      <img src={restaurant.banner_url} alt="" className="h-full w-full object-cover" />
                    </div>
                  ) : (
                    <div className="h-12 w-full" style={{ backgroundColor: theme.accent_color, opacity: 0.14 }} />
                  )}
                  <div className="px-3.5 pb-3 pt-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {restaurant?.logo_url ? (
                          <img src={restaurant.logo_url} alt="" className="h-8 w-8 rounded-lg border border-black/10 object-cover" />
                        ) : (
                          <div
                            style={{ backgroundColor: theme.accent_color }}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold text-white"
                          >
                            {(restaurant?.name || 'QR').slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold leading-tight">
                            {restaurant?.name || 'Your Restaurant'}
                          </p>
                          <p className="text-[12px] opacity-65">
                            {restaurant?.city || 'Table QR Menu'} · Table T1
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-semibold capitalize text-emerald-800">
                        {restaurant?.operational_status || 'open'}
                      </span>
                    </div>

                    {/* Preview search */}
                    <div className="relative mt-2.5">
                      <Search className="pointer-events-none absolute left-2.5 top-2 h-3 w-3 opacity-45" />
                      <input
                        value={previewSearch}
                        onChange={(e) => setPreviewSearch(e.target.value)}
                        placeholder="Search menu..."
                        className="h-7 w-full rounded-lg border border-black/10 bg-[var(--bg-cell)] pl-7 pr-2 text-[12px] text-[var(--label)] placeholder:text-[var(--label-3)] focus:outline-none"
                      />
                    </div>

                    {/* Preview categories */}
                    <div className="mt-2 flex gap-1 overflow-x-auto pb-0.5">
                      <button
                        type="button"
                        onClick={() => setPreviewCatId('all')}
                        style={
                          previewCatId === 'all'
                            ? { backgroundColor: theme.accent_color, color: '#FFFFFF' }
                            : undefined
                        }
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                          previewCatId === 'all' ? '' : 'bg-black/5 opacity-75'
                        }`}
                      >
                        All
                      </button>
                      {categories.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setPreviewCatId(c.id)}
                          style={
                            previewCatId === c.id
                              ? { backgroundColor: theme.accent_color, color: '#FFFFFF' }
                              : undefined
                          }
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                            previewCatId === c.id ? '' : 'bg-black/5 opacity-75'
                          }`}
                        >
                          {c.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Guest Menu Body */}
                <div className="flex-1 overflow-y-auto p-3">
                  {modalOpen && dName.trim() && (
                    <div className="mb-2 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2.5 py-1 text-[12px] font-semibold text-orange-900">
                      Showing live unsaved draft for &ldquo;{dName.trim()}&rdquo;
                    </div>
                  )}

                  {livePreviewItems.length === 0 ? (
                    <div className="py-12 text-center text-[12px] opacity-55">
                      No published dishes in this view.
                    </div>
                  ) : previewLayout === 'grid' ? (
                    <div className="grid grid-cols-2 gap-2">
                      {livePreviewItems.map((it) => {
                        const soldOut = it.availability_status === 'sold_out' || it.availability_status === 'temporarily_unavailable';
                        return (
                          <button
                            key={it.id}
                            type="button"
                            onClick={() => {
                              setPreviewItem(it);
                              setPreviewVariantIdx(0);
                              setPreviewAddonIds(new Set());
                            }}
                            className={`overflow-hidden rounded-xl border border-black/10 bg-[var(--bg-cell)] text-left text-[var(--label)] transition hover:shadow-sm ${
                              soldOut ? 'opacity-55' : ''
                            }`}
                          >
                            <div className="relative h-20 w-full bg-[var(--fill-2)]">
                              {it.image_url ? (
                                <img src={it.image_url} alt={it.name} className="h-full w-full object-cover" />
                              ) : (
                                <div className="flex h-full items-center justify-center text-zinc-300">
                                  <UtensilsCrossed className="h-5 w-5" />
                                </div>
                              )}
                              {soldOut && (
                                <span className="absolute inset-x-1 bottom-1 rounded bg-zinc-900/80 py-0.5 text-center text-[9px] font-semibold text-white">
                                  {availabilityLabel(it.availability_status)}
                                </span>
                              )}
                            </div>
                            <div className="p-2">
                              <p className="line-clamp-1 text-[12px] font-bold">{it.name}</p>
                              <div className="mt-1 flex items-center justify-between">
                                <span className="font-mono text-[12px] font-bold tabular-nums">
                                  {fmt(it.price_poisha)}
                                </span>
                                <span
                                  style={{ backgroundColor: theme.accent_color }}
                                  className="flex h-5 w-5 items-center justify-center rounded-md text-xs font-bold text-white"
                                >
                                  +
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {livePreviewItems.map((it) => {
                        const soldOut = it.availability_status === 'sold_out' || it.availability_status === 'temporarily_unavailable';
                        return (
                          <button
                            key={it.id}
                            type="button"
                            onClick={() => {
                              setPreviewItem(it);
                              setPreviewVariantIdx(0);
                              setPreviewAddonIds(new Set());
                            }}
                            className={`flex w-full items-center gap-2.5 rounded-xl border border-black/10 bg-[var(--bg-cell)] p-2 text-left text-[var(--label)] ${
                              soldOut ? 'opacity-55' : ''
                            }`}
                          >
                            {previewLayout === 'list' && (
                              it.image_url ? (
                                <img src={it.image_url} alt={it.name} className="h-14 w-14 shrink-0 rounded-lg object-cover" />
                              ) : (
                                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[var(--fill-2)] text-zinc-300">
                                  <UtensilsCrossed className="h-4 w-4" />
                                </div>
                              )
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[12px] font-bold">{it.name}</p>
                              {previewLayout === 'list' && it.description && (
                                <p className="line-clamp-1 text-[12px] text-[var(--label-2)]">{it.description}</p>
                              )}
                              <p className="mt-0.5 font-mono text-[12px] font-bold tabular-nums">
                                {fmt(it.price_poisha)}
                              </p>
                            </div>
                            <span
                              style={{ backgroundColor: theme.accent_color }}
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                            >
                              +
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* In-phone Guest Item Detail Sheet */}
                {previewItem && (
                  <div className="absolute inset-0 z-20 flex flex-col justify-end bg-black/45">
                    <div className="max-h-[82%] overflow-y-auto rounded-t-2xl bg-[var(--bg-cell)] p-4 text-[var(--label)]">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold">{previewItem.name}</p>
                          <p className="mt-0.5 text-[12px] text-[var(--label-2)]">
                            {previewItem.description || 'Prepared fresh to order.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPreviewItem(null)}
                          className="rounded-full bg-[var(--fill-2)] p-1 text-[var(--label-2)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {((previewItem.dietary_labels || []).length > 0 || getSpiceTag(previewItem.tags) || previewItem.spicy_level > 0 || (previewItem.allergens || []).length > 0) && (
                        <div className="mt-2 flex flex-wrap gap-1 text-[9px]">
                          {(getSpiceTag(previewItem.tags) || previewItem.spicy_level > 0) && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--badge-danger-bg)] px-2 py-0.5 font-semibold text-[var(--badge-danger-text)]">
                              <Flame className="h-2.5 w-2.5" />
                              {getSpiceTag(previewItem.tags) || `Hot ${previewItem.spicy_level}`}
                            </span>
                          )}
                          {(previewItem.dietary_labels || []).map((b) => (
                            <span key={b} className="rounded-full border border-[var(--separator)] bg-[var(--fill-2)]/55 px-2 py-0.5 font-medium text-[var(--label)]">
                              {b}
                            </span>
                          ))}
                          {(previewItem.allergens || []).length > 0 && (
                            <span className="rounded-full bg-[var(--badge-warning-bg)] px-2 py-0.5 font-medium text-[var(--badge-warning-text)]">
                              Allergens: {(previewItem.allergens || []).join(', ')}
                            </span>
                          )}
                        </div>
                      )}

                      {activePreviewVariants.length > 0 && (
                        <div className="mt-3">
                          <p className="text-[12px] font-semibold uppercase tracking-wide text-[var(--label-2)]">
                            Choose Option
                          </p>
                          <div className="mt-1.5 space-y-1">
                            {activePreviewVariants.map((v, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setPreviewVariantIdx(idx)}
                                className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-[12px] ${
                                  previewVariantIdx === idx ? 'border-zinc-900 bg-[var(--fill-2)]/55 font-semibold' : 'border-[var(--separator)]'
                                }`}
                              >
                                <span>{v.name}</span>
                                <span className="font-mono tabular-nums">
                                  {v.price_delta_poisha >= 0 ? `+${fmt(v.price_delta_poisha)}` : fmt(v.price_delta_poisha)}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {activePreviewAddons.length > 0 && (
                        <div className="mt-3">
                          <p className="text-[12px] font-semibold uppercase tracking-wide text-[var(--label-2)]">
                            Add-ons
                          </p>
                          <div className="mt-1.5 space-y-1">
                            {activePreviewAddons.map((a, idx) => {
                              const checked = previewAddonIds.has(idx);
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => {
                                    setPreviewAddonIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(idx)) next.delete(idx);
                                      else next.add(idx);
                                      return next;
                                    });
                                  }}
                                  className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-[12px] ${
                                    checked ? 'border-zinc-900 bg-[var(--fill-2)]/55 font-semibold' : 'border-[var(--separator)]'
                                  }`}
                                >
                                  <span>{a.name}</span>
                                  <span className="font-mono tabular-nums">+{fmt(a.price_poisha)}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setPreviewItem(null)}
                        style={{ backgroundColor: theme.accent_color }}
                        className="mt-4 h-9 w-full rounded-xl text-xs font-semibold text-white tabular-nums"
                      >
                        Add to Order · {fmt(previewTotalPoisha)}
                      </button>
                    </div>
                  </div>
                )}

                {/* Subtle phone footer */}
                <div className="shrink-0 border-t border-black/10 bg-[var(--bg-cell)]/85 px-3 py-1.5 text-center text-[9px] font-medium text-[var(--label-2)]">
                  Tap any dish to preview variants &amp; add-ons
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Full Dish Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItemId ? 'Edit Dish' : 'Add New Dish'}
        subtitle="Changes preview live on the customer phone menu."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={saveDish} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-[var(--label-2)]">Dish Name</label>
              <input
                required
                value={dName}
                onChange={(e) => setDName(e.target.value)}
                placeholder="e.g. Old Dhaka Kacchi Biryani"
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[var(--label-2)]">Category</label>
                <button
                  type="button"
                  onClick={() => setModalAddingCat((v) => !v)}
                  className="text-[12px] font-semibold text-[var(--accent-text)] hover:underline"
                >
                  {modalAddingCat ? 'Close' : '+ New'}
                </button>
              </div>
              {modalAddingCat ? (
                <div className="mt-1 flex gap-1.5">
                  <input
                    autoFocus
                    value={modalNewCatName}
                    onChange={(e) => setModalNewCatName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void createCategoryInModal();
                      }
                    }}
                    placeholder="New category name"
                    className="h-9 flex-1 rounded-lg border border-[var(--separator)] px-2.5 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={modalSavingCat || modalNewCatName.trim().length < 2}
                    onClick={() => void createCategoryInModal()}
                    className="h-9 rounded-lg bg-[var(--accent-fill)] px-3 text-xs font-semibold text-[var(--accent-fill-text)] disabled:opacity-50"
                  >
                    {modalSavingCat ? '...' : 'Add'}
                  </button>
                </div>
              ) : (
                <select
                  required
                  value={dCatId}
                  onChange={(e) => setDCatId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-sm focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="">Select category...</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-[var(--label-2)]">Description</label>
            <textarea
              rows={2}
              value={dDesc}
              onChange={(e) => setDDesc(e.target.value)}
              placeholder="Short appetizing note for guests..."
              className="mt-1 w-full rounded-lg border border-[var(--separator)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="text-xs font-medium text-[var(--label-2)]">Price (BDT)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={dPriceBdt}
                onChange={(e) => setDPriceBdt(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-2.5 font-mono text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[var(--label-2)]">
                Cost (BDT) {draftMargin !== null && <span className="text-[var(--green)]">({draftMargin}%)</span>}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="Optional"
                value={dCostBdt}
                onChange={(e) => setDCostBdt(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-2.5 font-mono text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[var(--label-2)]">Prep (min)</label>
              <input
                type="number"
                min="1"
                max="180"
                required
                value={dPrepMins}
                onChange={(e) => setDPrepMins(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-2.5 font-mono text-sm tabular-nums"
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[var(--label-2)]">Station</label>
                <button
                  type="button"
                  onClick={() => setAddingStation((v) => !v)}
                  className="text-[12px] font-semibold text-[var(--accent-text)] hover:underline"
                >
                  {addingStation ? 'Close' : '+ Custom'}
                </button>
              </div>
              {addingStation ? (
                <div className="mt-1 flex gap-1">
                  <input
                    autoFocus
                    value={newStationName}
                    onChange={(e) => setNewStationName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomStation();
                      }
                    }}
                    placeholder="e.g. tandoor"
                    className="h-9 min-w-0 flex-1 rounded-lg border border-[var(--separator)] px-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={addCustomStation}
                    className="h-9 rounded-lg bg-[var(--accent-fill)] px-2.5 text-[12px] font-semibold text-[var(--accent-fill-text)]"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <select
                  value={dStation}
                  onChange={(e) => setDStation(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2 text-xs capitalize"
                >
                  {stationPool.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Availability, SKU & Tax Exempt */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="text-xs font-medium text-[var(--label-2)]">Availability</label>
              <select
                value={dAvailability}
                onChange={(e) => setDAvailability(e.target.value as typeof dAvailability)}
                className="mt-1 h-8 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2 text-xs"
              >
                <option value="in_stock">Available</option>
                <option value="low_stock">Low Stock</option>
                <option value="temporarily_unavailable">Paused</option>
                <option value="sold_out">Sold Out</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-[var(--label-2)]">SKU / Code</label>
              <input
                value={dSku}
                onChange={(e) => setDSku(e.target.value)}
                placeholder="e.g. BIR-01"
                className="mt-1 h-8 w-full rounded-lg border border-[var(--separator)] px-2.5 font-mono text-xs"
              />
            </div>
            <label className="col-span-2 flex h-8 cursor-pointer items-center gap-2 self-end rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/55 px-2.5 text-xs font-medium text-[var(--label)] sm:col-span-1">
              <input
                type="checkbox"
                checked={dTaxExempt}
                onChange={(e) => setDTaxExempt(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#C2410C]"
              />
              Tax Exempt
            </label>
          </div>

          {/* Spice Level (preset + custom creator) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--label-2)]">Spice Level</label>
              <button
                type="button"
                onClick={() => setAddingSpice((v) => !v)}
                className="text-[12px] font-semibold text-[var(--accent-text)] hover:underline"
              >
                {addingSpice ? 'Close' : '+ Custom'}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {spicePool.map((sp) => {
                const isPreset = !sp.isCustom;
                const active = dSpiceLabel
                  ? dSpiceLabel.toLowerCase() === sp.label.toLowerCase()
                  : isPreset && dSpicy === sp.level;
                return (
                  <button
                    key={sp.label}
                    type="button"
                    onClick={() => {
                      setDSpicy(sp.level);
                      setDSpiceLabel(isPreset ? '' : sp.label);
                    }}
                    className={`h-8 rounded-lg border px-3 text-xs font-semibold transition ${
                      active
                        ? 'border-[var(--badge-danger-border)] bg-[var(--badge-danger-bg)] text-[var(--badge-danger-text)]'
                        : 'border-[var(--separator)] bg-[var(--bg-cell)] text-[var(--label-2)] hover:bg-[var(--fill-2)]/55'
                    }`}
                  >
                    {sp.label}
                    {sp.isCustom && <span className="ml-1 opacity-60">({sp.level})</span>}
                  </button>
                );
              })}
            </div>
            {addingSpice && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/55 p-2">
                <input
                  autoFocus
                  value={newSpiceLabel}
                  onChange={(e) => setNewSpiceLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomSpice();
                    }
                  }}
                  placeholder="e.g. Naga Fire, Extra Mild"
                  className="h-8 min-w-[140px] flex-1 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-xs"
                />
                <select
                  value={newSpiceLevel}
                  onChange={(e) => setNewSpiceLevel(Number(e.target.value))}
                  aria-label="Heat intensity"
                  className="h-8 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2 text-xs"
                >
                  <option value={0}>Heat 0 (Mild)</option>
                  <option value={1}>Heat 1</option>
                  <option value={2}>Heat 2</option>
                  <option value={3}>Heat 3 (Max)</option>
                </select>
                <button
                  type="button"
                  onClick={addCustomSpice}
                  className="h-8 rounded-lg bg-[var(--accent-fill)] px-3 text-xs font-semibold text-[var(--accent-fill-text)]"
                >
                  Add
                </button>
              </div>
            )}
          </div>

          {/* Badges / Dietary Labels (preset + custom creator) */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-[var(--label-2)]">Badges &amp; Dietary Labels</label>
            <div className="flex flex-wrap gap-1.5">
              {badgePool.map((tag) => {
                const active = dDietary.some((x) => x.toLowerCase() === tag.toLowerCase());
                const isCustomPreset = customOpts.badges.some((b) => b.toLowerCase() === tag.toLowerCase());
                return (
                  <span
                    key={tag}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] font-semibold transition ${
                      active
                        ? 'border-[var(--accent-fill)] bg-[var(--accent-fill)] text-[var(--accent-fill-text)]'
                        : 'border-[var(--separator)] bg-[var(--bg-cell)] text-[var(--label-2)] hover:bg-[var(--fill-2)]/55'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setDDietary((prev) =>
                          active ? prev.filter((x) => x.toLowerCase() !== tag.toLowerCase()) : [...prev, tag]
                        )
                      }
                    >
                      {tag}
                    </button>
                    {isCustomPreset && (
                      <button
                        type="button"
                        onClick={() => removeCustomBadge(tag)}
                        title={`Remove "${tag}" preset`}
                        className="opacity-60 hover:opacity-100"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </span>
                );
              })}
            </div>
            <div className="flex gap-1.5">
              <input
                value={newBadgeInput}
                onChange={(e) => setNewBadgeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomBadge();
                  }
                }}
                placeholder="Create custom badge (e.g. Signature, Seasonal, Chef's Pick)..."
                className="h-8 flex-1 rounded-lg border border-[var(--separator)] px-2.5 text-xs"
              />
              <button
                type="button"
                onClick={addCustomBadge}
                className="h-8 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-3 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
              >
                + Add Badge
              </button>
            </div>
          </div>

          {/* Allergens + Extra Search Tags */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--label-2)]">Allergens</label>
              <div className="flex flex-wrap gap-1">
                {allergenPool.map((al) => {
                  const active = dAllergens.some((x) => x.toLowerCase() === al.toLowerCase());
                  const isCustomAl = customOpts.allergens.some((x) => x.toLowerCase() === al.toLowerCase());
                  return (
                    <span
                      key={al}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] font-semibold ${
                        active
                          ? 'border-[var(--badge-warning-border)] bg-[var(--badge-warning-bg)] text-[var(--badge-warning-text)]'
                          : 'border-[var(--separator)] bg-[var(--bg-cell)] text-[var(--label-2)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setDAllergens((prev) =>
                            active ? prev.filter((x) => x.toLowerCase() !== al.toLowerCase()) : [...prev, al]
                          )
                        }
                      >
                        {al}
                      </button>
                      {isCustomAl && (
                        <button type="button" onClick={() => removeCustomAllergen(al)} className="opacity-60 hover:opacity-100">
                          <X className="h-2.5 w-2.5" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
              <div className="flex gap-1">
                <input
                  value={newAllergenInput}
                  onChange={(e) => setNewAllergenInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomAllergen();
                    }
                  }}
                  placeholder="Add custom allergen..."
                  className="h-7 flex-1 rounded-lg border border-[var(--separator)] px-2 text-[12px]"
                />
                <button
                  type="button"
                  onClick={addCustomAllergen}
                  className="h-7 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2 text-[12px] font-semibold text-[var(--label)]"
                >
                  + Add
                </button>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-[var(--label-2)]">Extra Tags (comma separated)</label>
              <input
                value={dCustomTag}
                onChange={(e) => setDCustomTag(e.target.value)}
                placeholder="e.g. Weekend Special, Combo"
                className="mt-1 h-8 w-full rounded-lg border border-[var(--separator)] px-2.5 text-xs"
              />
              <p className="mt-1 text-[12px] text-[var(--label-3)]">Saved for filtering &amp; POS search.</p>
            </div>
          </div>

          {/* Photo Upload, Direct URL & Stock Library */}
          <div className="rounded-xl border border-[var(--separator)] bg-[var(--fill-2)]/55 p-3">
            <div className="flex flex-wrap items-center gap-3">
              {dImageUrl ? (
                <img src={dImageUrl} alt="Dish preview" className="h-14 w-14 rounded-lg border border-[var(--separator)] object-cover" />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-dashed border-[var(--separator)] bg-[var(--bg-cell)] text-zinc-300">
                  <ImageIcon className="h-5 w-5" />
                </div>
              )}
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-3 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55">
                  <Upload className="h-3.5 w-3.5" />
                  {dUploading ? 'Uploading...' : 'Upload Photo'}
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => void uploadPhoto(e)} />
                </label>
                {dImageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setDImageUrl(null);
                      setDImageUrlInput('');
                      setDImageAssetId(null);
                      setDImageDirty(true);
                    }}
                    className="h-8 rounded-lg px-2 text-xs font-medium text-[var(--badge-danger-text)] hover:bg-[var(--badge-danger-bg)]"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
            <div className="mt-2.5 flex gap-2">
              <input
                value={dImageUrlInput}
                onChange={(e) => setDImageUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    applyDirectImageUrl();
                  }
                }}
                placeholder="Or paste image URL (https://...)"
                className="h-8 flex-1 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-xs"
              />
              <button
                type="button"
                onClick={applyDirectImageUrl}
                className="h-8 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-3 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
              >
                Apply
              </button>
            </div>
            <div className="mt-2 flex gap-2">
              <input
                value={imgQuery}
                onChange={(e) => setImgQuery(e.target.value)}
                placeholder="Search 1,200+ real food & drink photos..."
                className="h-8 flex-1 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-xs"
              />
              <button
                type="button"
                onClick={() => void searchStockPhotos()}
                className="h-8 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-3 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
              >
                Suggest
              </button>
              <button
                type="button"
                onClick={() => setLibraryPickerOpen(true)}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[var(--accent-fill)] px-3 text-xs font-semibold text-[var(--accent-fill-text)] hover:brightness-105"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Browse 1,200+
              </button>
            </div>
            {imgSuggestions.length > 0 && (
              <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">
                {imgSuggestions.map((sg) => (
                  <button
                    key={sg.id}
                    type="button"
                    title={sg.title}
                    onClick={() => {
                      setDImageUrl(sg.image_url);
                      setDImageUrlInput(sg.image_url);
                      setDImageAssetId(UUID_RE.test(sg.id) ? sg.id : null);
                      setDImageDirty(true);
                    }}
                    className={`overflow-hidden rounded-lg border-2 ${
                      dImageUrl === sg.image_url ? 'border-[var(--accent)]' : 'border-transparent'
                    }`}
                  >
                    <img src={sg.image_url} alt={sg.alt_text} loading="lazy" className="h-12 w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Variants & Add-ons */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-[var(--separator)] p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--label)]">Variants (Sizes / Portions)</span>
                <button
                  type="button"
                  onClick={() => setDVariants((v) => [...v, { name: '', deltaBdt: '0' }])}
                  className="text-xs font-semibold text-[var(--accent-text)] hover:underline"
                >
                  + Add
                </button>
              </div>
              {dVariants.map((v, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <input
                    value={v.name}
                    onChange={(e) => setDVariants((arr) => arr.map((x, idx) => (idx === i ? { ...x, name: e.target.value } : x)))}
                    placeholder="e.g. Large"
                    className="h-8 flex-1 rounded-lg border border-[var(--separator)] px-2 text-xs"
                  />
                  <input
                    type="number"
                    value={v.deltaBdt}
                    onChange={(e) => setDVariants((arr) => arr.map((x, idx) => (idx === i ? { ...x, deltaBdt: e.target.value } : x)))}
                    placeholder="+/- ৳"
                    className="h-8 w-20 rounded-lg border border-[var(--separator)] px-2 font-mono text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => setDVariants((arr) => arr.filter((_, idx) => idx !== i))}
                    className="rounded p-1 text-[var(--label-3)] hover:text-rose-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {dVariants.length === 0 && <p className="text-[12px] text-[var(--label-3)]">No variants added.</p>}
            </div>

            <div className="space-y-2 rounded-xl border border-[var(--separator)] p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--label)]">Add-ons (Extras)</span>
                <button
                  type="button"
                  onClick={() => setDAddons((a) => [...a, { name: '', priceBdt: '50' }])}
                  className="text-xs font-semibold text-[var(--accent-text)] hover:underline"
                >
                  + Add
                </button>
              </div>
              {dAddons.map((a, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <input
                    value={a.name}
                    onChange={(e) => setDAddons((arr) => arr.map((x, idx) => (idx === i ? { ...x, name: e.target.value } : x)))}
                    placeholder="e.g. Extra Cheese"
                    className="h-8 flex-1 rounded-lg border border-[var(--separator)] px-2 text-xs"
                  />
                  <input
                    type="number"
                    min="0"
                    value={a.priceBdt}
                    onChange={(e) => setDAddons((arr) => arr.map((x, idx) => (idx === i ? { ...x, priceBdt: e.target.value } : x)))}
                    placeholder="৳"
                    className="h-8 w-20 rounded-lg border border-[var(--separator)] px-2 font-mono text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => setDAddons((arr) => arr.filter((_, idx) => idx !== i))}
                    className="rounded p-1 text-[var(--label-3)] hover:text-rose-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {dAddons.length === 0 && <p className="text-[12px] text-[var(--label-3)]">No add-ons added.</p>}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--separator)] pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="h-9 rounded-lg border border-[var(--separator)] px-4 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={dSaving}
              className="h-9 rounded-lg bg-[var(--accent-fill)] px-5 text-xs font-semibold text-[var(--accent-fill-text)] hover:brightness-105 disabled:opacity-60"
            >
              {dSaving ? 'Saving...' : editingItemId ? 'Save Dish' : 'Create Dish'}
            </button>
          </div>
        </form>
      </Modal>
      </>
      )}

      {/* 1,200+ Real Menu Photo Picker Modal */}
      <Modal
        open={libraryPickerOpen}
        onClose={() => setLibraryPickerOpen(false)}
        title="Menu Image Library (1,200+ Real Photos)"
        subtitle="Click any real dish or drink photo to apply it to this menu item."
        maxWidth="max-w-5xl"
      >
        <MenuImageLibrary
          mode="picker"
          initialQuery={dName.trim()}
          selectedImageUrl={dImageUrl}
          onPickImage={(item) => {
            setDImageUrl(item.imageUrl);
            setDImageUrlInput(item.imageUrl);
            setDImageAssetId(item.assetId && UUID_RE.test(item.assetId) ? item.assetId : null);
            setDImageDirty(true);
            setLibraryPickerOpen(false);
          }}
        />
      </Modal>
    </div>
  );
}
