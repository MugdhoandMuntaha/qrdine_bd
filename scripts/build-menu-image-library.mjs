import fs from 'node:fs';
import path from 'node:path';

const MEAL_BASE = 'https://www.themealdb.com/api/json/v1/1';
const DRINK_BASE = 'https://www.thecocktaildb.com/api/json/v1/1';
const OUT_FILE = path.resolve('e:/qrdinebd/apps/api/src/data/menu-image-library.json');

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'QRDineMenuLibraryBuilder/1.0' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

function normalizeMealCategory(raw) {
  const map = {
    Miscellaneous: 'Specialty Mains',
    Starter: 'Starters',
    Side: 'Sides',
    Dessert: 'Desserts',
    Breakfast: 'Breakfast',
    Chicken: 'Chicken',
    Beef: 'Beef',
    Lamb: 'Lamb',
    Goat: 'Goat',
    Seafood: 'Seafood',
    Pasta: 'Pasta',
    Vegetarian: 'Vegetarian',
    Vegan: 'Vegan',
    Pork: 'Pork',
  };
  return map[raw] || raw;
}

function normalizeDrinkCategory(raw, isNonAlcoholic) {
  const low = raw.toLowerCase();
  if (low.includes('coffee') || low.includes('tea')) return 'Coffee & Tea';
  if (low.includes('shake')) return 'Shakes';
  if (low.includes('cocoa')) return 'Coffee & Tea';
  if (isNonAlcoholic || low.includes('soft drink')) return 'Soft Drinks & Mocktails';
  return 'Cocktails & Spirits';
}

function extractKeywords(title, category, cuisine, extra = []) {
  const raw = [title, category, cuisine, ...extra]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ');
  const stop = new Set(['the', 'and', 'with', 'for', 'from', 'style', 'alla', 'van', 'der', 'les', 'des', 'une']);
  const tokens = raw.split(/\s+/).filter((t) => t.length >= 2 && !stop.has(t));
  return Array.from(new Set(tokens)).slice(0, 14);
}

function ensureHttps(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim().replace(/^http:\/\//i, 'https://');
  if (!trimmed.startsWith('https://')) return null;
  return trimmed;
}

async function main() {
  console.log('Fetching TheMealDB categories & cuisines...');
  const [mealCatsData, mealAreasData] = await Promise.all([
    fetchJson(`${MEAL_BASE}/categories.php`),
    fetchJson(`${MEAL_BASE}/list.php?a=list`),
  ]);

  const mealCategories = (mealCatsData.categories || []).map((c) => c.strCategory).filter(Boolean);
  const mealAreas = (mealAreasData.meals || []).map((a) => a.strArea).filter(Boolean);

  // Build mealId -> cuisine/area map
  const mealAreaById = new Map();
  for (const area of mealAreas) {
    try {
      const data = await fetchJson(`${MEAL_BASE}/filter.php?a=${encodeURIComponent(area)}`);
      for (const m of data.meals || []) {
        if (m.idMeal) mealAreaById.set(m.idMeal, area);
      }
    } catch (err) {
      console.warn(`Skipped area ${area}:`, err.message);
    }
  }

  const byUrl = new Map();

  for (const rawCat of mealCategories) {
    const data = await fetchJson(`${MEAL_BASE}/filter.php?c=${encodeURIComponent(rawCat)}`);
    const category = normalizeMealCategory(rawCat);
    const isPork = rawCat.toLowerCase() === 'pork';
    for (const m of data.meals || []) {
      const imageUrl = ensureHttps(m.strMealThumb);
      if (!imageUrl || byUrl.has(imageUrl)) continue;
      const title = (m.strMeal || '').trim();
      if (!title) continue;
      const cuisine = mealAreaById.get(m.idMeal) || 'International';
      const keywords = extractKeywords(title, category, cuisine, [rawCat, 'food', 'dish', 'meal']);
      byUrl.set(imageUrl, {
        id: `meal-${m.idMeal}`,
        title,
        category,
        cuisine,
        imageUrl,
        thumbUrl: `${imageUrl}/preview`,
        source: 'TheMealDB',
        isHalalFriendly: !isPork,
        keywords,
      });
    }
  }
  const mealCount = byUrl.size;
  console.log(`Collected ${mealCount} unique real meal photos.`);

  console.log('Fetching TheCocktailDB categories & non-alcoholic list...');
  const [drinkCatsData, nonAlcData] = await Promise.all([
    fetchJson(`${DRINK_BASE}/list.php?c=list`),
    fetchJson(`${DRINK_BASE}/filter.php?a=Non_Alcoholic`),
  ]);

  const nonAlcIds = new Set((nonAlcData.drinks || []).map((d) => d.idDrink).filter(Boolean));
  const drinkCategories = (drinkCatsData.drinks || []).map((c) => c.strCategory).filter(Boolean);

  for (const rawCat of drinkCategories) {
    const data = await fetchJson(`${DRINK_BASE}/filter.php?c=${encodeURIComponent(rawCat)}`);
    for (const d of data.drinks || []) {
      const imageUrl = ensureHttps(d.strDrinkThumb);
      if (!imageUrl || byUrl.has(imageUrl)) continue;
      const title = (d.strDrink || '').trim();
      if (!title) continue;
      const isNonAlc =
        nonAlcIds.has(d.idDrink) ||
        rawCat.toLowerCase().includes('coffee') ||
        rawCat.toLowerCase().includes('cocoa');
      const category = normalizeDrinkCategory(rawCat, isNonAlc);
      const isAlcoholicDrink = category === 'Cocktails & Spirits' && !isNonAlc;
      const keywords = extractKeywords(title, category, 'Beverages', [
        rawCat,
        'drink',
        'beverage',
        isNonAlc ? 'non-alcoholic' : 'cocktail',
        isNonAlc ? 'mocktail' : '',
      ]);
      byUrl.set(imageUrl, {
        id: `drink-${d.idDrink}`,
        title,
        category,
        cuisine: 'Beverages',
        imageUrl,
        thumbUrl: `${imageUrl}/preview`,
        source: 'TheCocktailDB',
        isHalalFriendly: !isAlcoholicDrink,
        keywords,
      });
    }
  }

  const items = Array.from(byUrl.values()).sort((a, b) => a.title.localeCompare(b.title));
  if (items.length < 1000) {
    throw new Error(`Expected >= 1000 unique menu images, got ${items.length}`);
  }

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(items), 'utf8');

  const sizeKb = Math.round(fs.statSync(OUT_FILE).size / 1024);
  const catCounts = {};
  for (const it of items) {
    catCounts[it.category] = (catCounts[it.category] || 0) + 1;
  }
  const halalCount = items.filter((i) => i.isHalalFriendly).length;
  console.log(`SUCCESS: Wrote ${items.length} unique real menu images (${sizeKb} KB) to ${OUT_FILE}`);
  console.log(`Meals: ${mealCount}, Drinks: ${items.length - mealCount}, Halal-friendly: ${halalCount}`);
  console.log('Category breakdown:', catCounts);
}

main().catch((err) => {
  console.error('FAILED:', err);
  process.exit(1);
});
