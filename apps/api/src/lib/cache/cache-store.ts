/**
 * SOLID Cache-Aside Abstraction
 * - Interface Segregation (ICacheStore): minimal get/set/delete/invalidatePrefix/getOrSet contract.
 * - Dependency Inversion: callers depend on ICacheStore, not a concrete Map/Redis implementation.
 * - Request Coalescing (Singleflight): prevents cache stampedes on concurrent cold reads.
 */

export interface ICacheStore {
  get<T>(key: string): T | null;
  set<T>(key: string, value: T, ttlMs: number): void;
  delete(key: string): void;
  invalidatePrefix(prefix: string): void;
  getOrSet<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T>;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class InMemoryTtlCacheStore implements ICacheStore {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private readonly maxEntries: number;

  constructor(maxEntries = 500) {
    this.maxEntries = maxEntries;
  }

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number): void {
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + Math.max(1000, ttlMs),
    });
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  invalidatePrefix(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  async getOrSet<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
    const cached = this.get<T>(key);
    if (cached !== null) return cached;

    const existing = this.inflight.get(key);
    if (existing) {
      return existing as Promise<T>;
    }

    const promise = loader()
      .then((value) => {
        this.set(key, value, ttlMs);
        return value;
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, promise);
    return promise;
  }
}

export const appCache: ICacheStore = new InMemoryTtlCacheStore(800);

export const CACHE_KEYS = {
  publicMenu: (slug: string) => `public:menu:${slug}`,
  publicRestaurants: () => 'public:restaurants:list',
  menuLibrary: (q: string) => `menu:library:${q}`,
} as const;

export function invalidatePublicMenuCaches(slug?: string): void {
  if (slug) {
    appCache.delete(CACHE_KEYS.publicMenu(slug));
  } else {
    appCache.invalidatePrefix('public:menu:');
  }
  appCache.delete(CACHE_KEYS.publicRestaurants());
}
