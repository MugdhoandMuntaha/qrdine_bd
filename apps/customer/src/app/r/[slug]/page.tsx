import { RestaurantMenuClient, type CustomerThemeKey } from './RestaurantMenuClient';

export const dynamic = 'force-dynamic';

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
