'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Search,
  Loader2,
  Plus,
  Copy,
  Check,
  Image as ImageIcon,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';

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

interface FacetCount {
  name: string;
  count: number;
}

export interface AssignableDish {
  id: string;
  name: string;
  category_id: string;
  image_url: string | null;
}

interface MenuImageLibraryProps {
  mode: 'browse' | 'picker';
  initialQuery?: string;
  selectedImageUrl?: string | null;
  dishes?: AssignableDish[];
  onPickImage?: (item: MenuLibraryItem) => void;
  onCreateDishWithImage?: (item: MenuLibraryItem) => void;
  onAssignToDish?: (dishId: string, item: MenuLibraryItem) => Promise<boolean>;
}

const PAGE_SIZE = 48;

export function MenuImageLibrary({
  mode,
  initialQuery = '',
  selectedImageUrl = null,
  dishes = [],
  onPickImage,
  onCreateDishWithImage,
  onAssignToDish,
}: MenuImageLibraryProps) {
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [debouncedQ, setDebouncedQ] = useState(initialQuery);
  const [category, setCategory] = useState('all');
  const [cuisine, setCuisine] = useState('all');
  const [halalOnly, setHalalOnly] = useState(false);
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<MenuLibraryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalLibraryCount, setTotalLibraryCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [categories, setCategories] = useState<FacetCount[]>([]);
  const [cuisines, setCuisines] = useState<FacetCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [assigningItem, setAssigningItem] = useState<MenuLibraryItem | null>(null);
  const [assignBusyId, setAssignBusyId] = useState<string | null>(null);
  const [assignSearch, setAssignSearch] = useState('');
  const [toast, setToast] = useState('');

  const reqSeqRef = useRef(0);

  // Debounce search query
  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQ(queryInput.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(t);
  }, [queryInput]);

  const fetchLibrary = useCallback(
    async (targetPage: number, append: boolean) => {
      const seq = ++reqSeqRef.current;
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError('');

      try {
        const sp = new URLSearchParams();
        if (debouncedQ) sp.set('q', debouncedQ);
        if (category !== 'all') sp.set('category', category);
        if (cuisine !== 'all') sp.set('cuisine', cuisine);
        if (halalOnly) sp.set('halalOnly', 'true');
        sp.set('page', String(targetPage));
        sp.set('limit', String(PAGE_SIZE));

        const res = await fetch(`/api/restaurant/menu-library?${sp.toString()}`, {
          credentials: 'include',
          cache: 'no-store',
        });
        if (seq !== reqSeqRef.current) return;
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(d.error || 'Could not load menu image library.');
          return;
        }
        const incoming: MenuLibraryItem[] = Array.isArray(d.items) ? d.items : [];
        setItems((prev) => (append ? [...prev, ...incoming] : incoming));
        setTotal(Number(d.total ?? 0));
        setTotalLibraryCount(Number(d.totalLibraryCount ?? 0));
        setTotalPages(Number(d.totalPages ?? 1));
        setCategories(Array.isArray(d.categories) ? d.categories : []);
        setCuisines(Array.isArray(d.cuisines) ? d.cuisines : []);
      } catch {
        if (seq === reqSeqRef.current) setError('Network error loading image library.');
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [debouncedQ, category, cuisine, halalOnly]
  );

  useEffect(() => {
    void fetchLibrary(1, false);
  }, [fetchLibrary]);

  function copyUrl(item: MenuLibraryItem) {
    void navigator.clipboard?.writeText(item.imageUrl);
    setCopiedId(item.id);
    window.setTimeout(() => setCopiedId((p) => (p === item.id ? null : p)), 1600);
  }

  async function handleAssign(dish: AssignableDish) {
    if (!assigningItem || !onAssignToDish) return;
    setAssignBusyId(dish.id);
    try {
      const ok = await onAssignToDish(dish.id, assigningItem);
      if (ok) {
        setToast(`Applied photo to "${dish.name}".`);
        window.setTimeout(() => setToast(''), 2600);
        setAssigningItem(null);
        setAssignSearch('');
      }
    } finally {
      setAssignBusyId(null);
    }
  }

  const filteredDishes = dishes.filter((d) =>
    d.name.toLowerCase().includes(assignSearch.trim().toLowerCase())
  );

  return (
    <div className={mode === 'picker' ? 'space-y-3' : 'space-y-4'}>
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--label-3)]" />
            <input
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder={`Search ${totalLibraryCount > 0 ? totalLibraryCount.toLocaleString() : '1,200+'} real food & drink photos...`}
              className="h-9 w-full rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/40 pr-8 pl-9 text-[13px] text-[var(--label)] placeholder:text-[var(--label-3)] focus:border-[var(--accent)] focus:outline-none"
            />
            {queryInput && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQueryInput('')}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[var(--label-3)] hover:text-[var(--label)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={cuisine}
            onChange={(e) => {
              setCuisine(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by cuisine"
            className="h-9 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-xs font-medium text-[var(--label)]"
          >
            <option value="all">All Cuisines</option>
            {cuisines.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.count})
              </option>
            ))}
          </select>

          <button
            type="button"
            aria-pressed={halalOnly}
            onClick={() => {
              setHalalOnly((v) => !v);
              setCategory('all');
              setPage(1);
            }}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
              halalOnly
                ? 'border-emerald-600 bg-[var(--badge-success-bg)] text-[var(--badge-success-text)] dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-[var(--separator)] bg-[var(--bg-cell)] text-[var(--label-2)] hover:text-[var(--label)]'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Halal / No Alcohol
          </button>

          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-[var(--fill-2)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--label-2)] tabular-nums">
            <ImageIcon className="h-3 w-3" />
            {total.toLocaleString()} shown · {totalLibraryCount.toLocaleString()} total
          </span>
        </div>

        {/* Category Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setPage(1);
            }}
            className={`h-7 shrink-0 rounded-full px-3 text-[11.5px] font-semibold transition ${
              category === 'all'
                ? 'bg-[var(--accent-fill)] text-[var(--accent-fill-text)]'
                : 'bg-[var(--fill-2)] text-[var(--label-2)] hover:text-[var(--label)]'
            }`}
          >
            All ({halalOnly ? categories.reduce((s, c) => s + c.count, 0) : totalLibraryCount})
          </button>
          {categories.map((cat) => {
            const active = category === cat.name;
            return (
              <button
                key={cat.name}
                type="button"
                onClick={() => {
                  setCategory(cat.name);
                  setPage(1);
                }}
                className={`h-7 shrink-0 rounded-full px-3 text-[11.5px] font-semibold transition ${
                  active
                    ? 'bg-[var(--accent-fill)] text-[var(--accent-fill-text)]'
                    : 'bg-[var(--fill-2)] text-[var(--label-2)] hover:text-[var(--label)]'
                }`}
              >
                {cat.name}{' '}
                <span className={active ? 'opacity-80' : 'text-[var(--label-3)]'}>{cat.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--badge-success-border)] bg-[var(--badge-success-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--badge-success-text)]">
          <Check className="h-3.5 w-3.5" />
          {toast}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-[var(--badge-danger-text)] dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="flex min-h-[260px] items-center justify-center rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)]">
          <div className="flex items-center gap-2 text-sm text-[var(--label-2)]">
            <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-text)]" />
            Loading real menu photographs...
          </div>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--separator)] bg-[var(--bg-cell)] p-10 text-center">
          <ImageIcon className="mx-auto h-8 w-8 text-[var(--label-3)]" />
          <p className="mt-2 text-sm font-semibold text-[var(--label)]">No photos match your filter</p>
          <p className="mt-1 text-xs text-[var(--label-2)]">Try clearing your search or switching category/cuisine.</p>
          <button
            type="button"
            onClick={() => {
              setQueryInput('');
              setCategory('all');
              setCuisine('all');
              setHalalOnly(false);
            }}
            className="mt-3 h-8 rounded-lg bg-[var(--accent-fill)] px-3.5 text-xs font-semibold text-[var(--accent-fill-text)]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div
          className={
            mode === 'picker'
              ? 'grid max-h-[54vh] grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4'
              : 'grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6'
          }
        >
          {items.map((item) => {
            const isSelected = selectedImageUrl === item.imageUrl;
            if (mode === 'picker') {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onPickImage?.(item)}
                  className={`group overflow-hidden rounded-xl border-2 bg-[var(--bg-cell)] text-left transition hover:shadow-md ${
                    isSelected ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/25' : 'border-[var(--separator)]'
                  }`}
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--fill-2)]">
                    <img
                      src={item.thumbUrl}
                      alt={item.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    <span className="absolute top-1.5 right-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {item.category}
                    </span>
                    {isSelected && (
                      <span className="absolute inset-0 flex items-center justify-center bg-[var(--accent)]/35 text-white">
                        <Check className="h-6 w-6 rounded-full bg-[var(--accent)] p-1" />
                      </span>
                    )}
                  </div>
                  <div className="p-2">
                    <p className="line-clamp-1 text-xs font-semibold text-[var(--label)]">{item.title}</p>
                    <p className="truncate text-[10.5px] text-[var(--label-3)]">{item.cuisine}</p>
                  </div>
                </button>
              );
            }

            return (
              <div
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] transition hover:shadow-md"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--fill-2)]">
                  <img
                    src={item.thumbUrl}
                    alt={item.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <span className="absolute top-1.5 left-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {item.category}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyUrl(item)}
                    title="Copy full-resolution image URL"
                    aria-label="Copy image URL"
                    className="absolute top-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-lg bg-black/65 text-white opacity-90 transition hover:bg-black/85"
                  >
                    {copiedId === item.id ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>

                <div className="flex flex-1 flex-col justify-between p-2.5">
                  <div>
                    <p className="line-clamp-1 text-[12.5px] font-bold text-[var(--label)]" title={item.title}>
                      {item.title}
                    </p>
                    <p className="truncate text-[11px] text-[var(--label-3)]">
                      {item.cuisine} · {item.source}
                    </p>
                  </div>

                  <div className="mt-2.5 flex gap-1.5">
                    {onCreateDishWithImage && (
                      <button
                        type="button"
                        onClick={() => onCreateDishWithImage(item)}
                        className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-lg bg-[var(--accent-fill)] px-2 text-[11px] font-semibold text-[var(--accent-fill-text)] hover:brightness-105"
                      >
                        <Plus className="h-3 w-3" />
                        New Dish
                      </button>
                    )}
                    {onAssignToDish && dishes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAssigningItem(item);
                          setAssignSearch('');
                        }}
                        className="inline-flex h-7 items-center justify-center rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/60 px-2 text-[11px] font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]"
                      >
                        Assign
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination / Load More */}
      {!loading && totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] px-3.5 py-2.5 text-xs">
          <span className="font-mono text-[var(--label-2)] tabular-nums">
            Showing {items.length.toLocaleString()} of {total.toLocaleString()} · Page {page}/{totalPages}
          </span>
          <div className="flex items-center gap-2">
            {mode === 'browse' && page < totalPages && (
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => {
                  const next = page + 1;
                  setPage(next);
                  void fetchLibrary(next, true);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent-fill)] px-3.5 font-semibold text-[var(--accent-fill-text)] hover:brightness-105 disabled:opacity-60"
              >
                {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Load More ({Math.min(PAGE_SIZE, total - items.length)})
              </button>
            )}
            {mode === 'picker' && (
              <>
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => {
                    const prev = Math.max(1, page - 1);
                    setPage(prev);
                    void fetchLibrary(prev, false);
                  }}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--separator)] px-2 font-semibold text-[var(--label)] disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => {
                    const next = Math.min(totalPages, page + 1);
                    setPage(next);
                    void fetchLibrary(next, false);
                  }}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--separator)] px-2 font-semibold text-[var(--label)] disabled:opacity-40"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Assign Photo to Existing Dish Dialog */}
      {assigningItem && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setAssigningItem(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-[var(--separator)] p-4">
              <img
                src={assigningItem.thumbUrl}
                alt={assigningItem.title}
                className="h-12 w-12 shrink-0 rounded-lg object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[var(--label)]">Assign Photo to Dish</p>
                <p className="truncate text-xs text-[var(--label-2)]">{assigningItem.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setAssigningItem(null)}
                className="rounded-lg p-1 text-[var(--label-3)] hover:bg-[var(--fill-2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-3">
              <input
                autoFocus
                value={assignSearch}
                onChange={(e) => setAssignSearch(e.target.value)}
                placeholder="Search your dishes..."
                className="h-9 w-full rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/40 px-3 text-xs focus:border-[var(--accent)] focus:outline-none"
              />
              <div className="mt-2 max-h-64 space-y-1 overflow-y-auto overscroll-contain">
                {filteredDishes.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    disabled={assignBusyId === d.id}
                    onClick={() => void handleAssign(d)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--separator)] px-3 py-2 text-left text-xs font-medium text-[var(--label)] transition hover:bg-[var(--fill-2)]/60 disabled:opacity-50"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {d.image_url ? (
                        <img src={d.image_url} alt={d.name} className="h-7 w-7 shrink-0 rounded object-cover" />
                      ) : (
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-[var(--fill-2)] text-[var(--label-3)]">
                          <ImageIcon className="h-3.5 w-3.5" />
                        </span>
                      )}
                      <span className="truncate">{d.name}</span>
                    </span>
                    <span className="shrink-0 text-[11px] font-semibold text-[var(--accent-text)]">
                      {assignBusyId === d.id ? 'Saving...' : 'Apply'}
                    </span>
                  </button>
                ))}
                {filteredDishes.length === 0 && (
                  <p className="py-6 text-center text-xs text-[var(--label-3)]">No dishes match.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
