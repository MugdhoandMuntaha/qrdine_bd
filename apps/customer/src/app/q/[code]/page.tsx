import { QrResolverClient, type CustomerThemeKey } from './QrResolverClient';

export const dynamic = 'force-dynamic';

async function fetchQrThemePreview(code: string): Promise<{
  theme: CustomerThemeKey;
  restaurantName?: string;
}> {
  const apiUrl = process.env.API_INTERNAL_URL || 'http://localhost:3000';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `${apiUrl}/api/public/qr/${encodeURIComponent(code)}?preview=1`,
      { cache: 'no-store', signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      return {
        theme:
          data?.themePreset === 'fresh_market_green'
            ? 'fresh_market_green'
            : data?.themePreset === 'crispy_flame_cream'
              ? 'crispy_flame_cream'
              : 'food_pop_maroon',
        restaurantName: data?.restaurantName || undefined,
      };
    }
    const data = await res.json();
    return {
      theme:
        data?.themePreset === 'fresh_market_green'
          ? 'fresh_market_green'
          : data?.themePreset === 'crispy_flame_cream'
            ? 'crispy_flame_cream'
            : 'food_pop_maroon',
      restaurantName: data?.restaurantName || undefined,
    };
  } catch {
    return { theme: 'food_pop_maroon' };
  }
}

export default async function QrResolverPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const preview = await fetchQrThemePreview(code);
  return (
    <QrResolverClient
      code={code}
      initialTheme={preview.theme}
      initialRestaurantName={preview.restaurantName}
    />
  );
}
