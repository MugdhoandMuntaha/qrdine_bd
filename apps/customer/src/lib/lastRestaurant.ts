export interface StoredRestaurantContext {
  restaurantId?: string | null;
  slug: string;
  name?: string;
  tableId?: string | null;
  tableNumber?: string | null;
  themePreset?: string | null;
}

export function buildRestaurantMenuHref(rest: StoredRestaurantContext): string {
  const qs = new URLSearchParams();
  if (rest.tableId) qs.set('tableId', rest.tableId);
  if (rest.tableNumber) qs.set('tableNumber', rest.tableNumber);
  if (rest.themePreset === 'fresh_market_green' || rest.themePreset === 'crispy_flame_cream') {
    qs.set('theme', rest.themePreset);
  }
  const query = qs.toString();
  const base = `/r/${encodeURIComponent(rest.slug)}`;
  return query ? `${base}?${query}` : base;
}

export function readLastRestaurantContext(): StoredRestaurantContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem('qrdine_last_restaurant');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredRestaurantContext | null;
    if (parsed?.slug) return parsed;
  } catch {
    // ignore storage failures
  }
  return null;
}

export function readLastRestaurantMenuHref(fallback = '/'): string {
  const rest = readLastRestaurantContext();
  return rest ? buildRestaurantMenuHref(rest) : fallback;
}
