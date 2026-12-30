import libraryData from '../data/menu-image-library.json';

export interface MenuLibraryItem {
  id: string;
  title: string;
  category: string;
  cuisine: string;
  imageUrl: string;
  thumbUrl: string;
  source: string;
  isHalalFriendly: boolean;
  keywords: string[];
  assetId?: string | null;
}

export interface MenuLibraryQuery {
  q?: string;
  category?: string;
  cuisine?: string;
  halalOnly?: boolean;
  page?: number;
  limit?: number;
}

export interface FacetCount {
  name: string;
  count: number;
}

export interface MenuLibraryResult {
  items: MenuLibraryItem[];
  total: number;
  totalLibraryCount: number;
  page: number;
  limit: number;
  totalPages: number;
  categories: FacetCount[];
  cuisines: FacetCount[];
}

const CATALOG: MenuLibraryItem[] = libraryData as MenuLibraryItem[];

export function getMenuImageLibrary(): MenuLibraryItem[] {
  return CATALOG;
}

export function queryMenuImageLibrary(
  params: MenuLibraryQuery = {},
  extraItems: MenuLibraryItem[] = []
): MenuLibraryResult {
  const seen = new Set<string>();
  const merged: MenuLibraryItem[] = [];
  for (const item of [...extraItems, ...CATALOG]) {
    if (!item.imageUrl || seen.has(item.imageUrl)) continue;
    seen.add(item.imageUrl);
    merged.push(item);
  }

  const halalOnly = Boolean(params.halalOnly);
  const category = (params.category ?? '').trim();
  const cuisine = (params.cuisine ?? '').trim();
  const q = (params.q ?? '').trim().toLowerCase();
  const terms = q
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  // Facets respect halalOnly so counts match what the admin can browse
  const facetBase = halalOnly ? merged.filter((it) => it.isHalalFriendly) : merged;
  const catMap = new Map<string, number>();
  const cuiMap = new Map<string, number>();
  for (const it of facetBase) {
    catMap.set(it.category, (catMap.get(it.category) ?? 0) + 1);
    cuiMap.set(it.cuisine, (cuiMap.get(it.cuisine) ?? 0) + 1);
  }

  const filtered = facetBase.filter((it) => {
    if (category && category !== 'all' && it.category.toLowerCase() !== category.toLowerCase()) {
      return false;
    }
    if (cuisine && cuisine !== 'all' && it.cuisine.toLowerCase() !== cuisine.toLowerCase()) {
      return false;
    }
    if (terms.length > 0) {
      const hay = `${it.title} ${it.category} ${it.cuisine} ${(it.keywords || []).join(' ')}`.toLowerCase();
      for (const term of terms) {
        if (!hay.includes(term)) return false;
      }
    }
    return true;
  });

  const limit = Math.min(120, Math.max(12, Math.floor(Number(params.limit) || 48)));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(totalPages, Math.max(1, Math.floor(Number(params.page) || 1)));
  const start = (page - 1) * limit;

  const categories = Array.from(catMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const cuisines = Array.from(cuiMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  return {
    items: filtered.slice(start, start + limit),
    total,
    totalLibraryCount: merged.length,
    page,
    limit,
    totalPages,
    categories,
    cuisines,
  };
}
