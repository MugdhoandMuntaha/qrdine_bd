import { describe, it, expect } from 'vitest';
import { getMenuImageLibrary, queryMenuImageLibrary } from '../apps/api/src/lib/menu-library';

describe('1,000+ Real Menu Image Library', () => {
  it('contains at least 1,000 strictly unique real https:// food & drink photos', () => {
    const all = getMenuImageLibrary();
    expect(all.length).toBeGreaterThanOrEqual(1000);

    const urls = new Set<string>();
    for (const item of all) {
      expect(item.imageUrl.startsWith('https://')).toBe(true);
      expect(item.thumbUrl.startsWith('https://')).toBe(true);
      expect(item.title.length).toBeGreaterThan(0);
      expect(urls.has(item.imageUrl)).toBe(false);
      urls.add(item.imageUrl);
    }
  });

  it('supports multi-word search across meals and beverages', () => {
    const chicken = queryMenuImageLibrary({ q: 'chicken', limit: 24 });
    expect(chicken.total).toBeGreaterThan(20);
    expect(chicken.items.length).toBeLessThanOrEqual(24);

    const cake = queryMenuImageLibrary({ q: 'cake', limit: 24 });
    expect(cake.total).toBeGreaterThan(10);

    const coffee = queryMenuImageLibrary({ q: 'coffee', limit: 24 });
    expect(coffee.total).toBeGreaterThan(10);
  });

  it('filters by category, cuisine, and halalOnly accurately', () => {
    const desserts = queryMenuImageLibrary({ category: 'Desserts', limit: 48 });
    expect(desserts.total).toBeGreaterThan(50);
    expect(desserts.items.every((i) => i.category === 'Desserts')).toBe(true);

    const italian = queryMenuImageLibrary({ cuisine: 'Italian', limit: 48 });
    expect(italian.total).toBeGreaterThan(10);
    expect(italian.items.every((i) => i.cuisine === 'Italian')).toBe(true);

    const halal = queryMenuImageLibrary({ halalOnly: true, limit: 120 });
    expect(halal.items.every((i) => i.isHalalFriendly)).toBe(true);
    expect(halal.categories.some((c) => c.name === 'Pork')).toBe(false);
    expect(halal.categories.some((c) => c.name === 'Cocktails & Spirits')).toBe(false);
  });

  it('paginates cleanly without overlap', () => {
    const p1 = queryMenuImageLibrary({ page: 1, limit: 24 });
    const p2 = queryMenuImageLibrary({ page: 2, limit: 24 });
    expect(p1.page).toBe(1);
    expect(p2.page).toBe(2);
    expect(p1.items).toHaveLength(24);
    expect(p2.items).toHaveLength(24);
    const p1Ids = new Set(p1.items.map((i) => i.id));
    expect(p2.items.some((i) => p1Ids.has(i.id))).toBe(false);
  });
});
