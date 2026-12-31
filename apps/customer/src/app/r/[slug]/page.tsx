import type { Metadata } from 'next';
import { RestaurantMenuClient, type CustomerThemeKey } from './RestaurantMenuClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const fallbackName = slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  const apiUrl = process.env.API_INTERNAL_URL || 'http://localhost:3000';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(
      `${apiUrl}/api/public/restaurants/${encodeURIComponent(slug)}/menu`,
      { cache: 'no-store', signal: controller.signal }
    );
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      const name = data?.restaurant?.name || fallbackName;
      const city = data?.restaurant?.city ? ` in ${data.restaurant.city}` : '';
      return {
        title: `${name} Menu`,
        description: `Browse the live QR menu, customize dishes, and order directly from your table at ${name}${city}.`,
      };
    }
  } catch {
    // Fallback metadata below
  }
  return {
    title: `${fallbackName || 'Restaurant'} Menu`,
    description: `Browse the live QR menu and order directly from your table with QR Dine.`,
  };
}

async function resolveMenuTheme(
  slug: string,
  themeOverride?: string | string[]
): Promise<CustomerThemeKey> {
  const overrideVal = Array.isArray(themeOverride) ? themeOverride[0] : themeOverride;
  if (
    overrideVal === 'fresh_market_green' ||
    overrideVal === 'crispy_flame_cream' ||
    overrideVal === 'food_pop_maroon'
  ) {
    return overrideVal;
  }

  const apiUrl = process.env.API_INTERNAL_URL || 'http://localhost:3000';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `${apiUrl}/api/public/restaurants/${encodeURIComponent(slug)}/menu`,
      { cache: 'no-store', signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return 'food_pop_maroon';
    const data = await res.json();
    return data?.settings?.theme_preset === 'fresh_market_green'
      ? 'fresh_market_green'
      : data?.settings?.theme_preset === 'crispy_flame_cream'
        ? 'crispy_flame_cream'
        : 'food_pop_maroon';
  } catch {
    return 'food_pop_maroon';
  }
}

export default async function RestaurantMenuPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const initialTheme = await resolveMenuTheme(slug, sp.theme);

  return <RestaurantMenuClient initialTheme={initialTheme} />;
}
