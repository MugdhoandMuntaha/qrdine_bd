import { NextResponse } from 'next/server';
import { ensureBootstrapped, rawQuery } from '@/lib/db';
import { appCache, CACHE_KEYS } from '@/lib/cache/cache-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const restaurants = await appCache.getOrSet(
      CACHE_KEYS.publicRestaurants(),
      120_000,
      async () => {
        await ensureBootstrapped();
        const { rows } = await rawQuery<{
          id: string;
          slug: string;
          name: string;
          city: string | null;
          operational_status: string;
          onboarding_status: string;
        }>(
          `SELECT id, slug, name, city, operational_status, onboarding_status
           FROM restaurants
           WHERE onboarding_status = 'approved'
           ORDER BY created_at ASC
           LIMIT 6`
        );
        return rows;
      }
    );
    return NextResponse.json(
      { restaurants },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
        },
      }
    );
  } catch (err) {
    console.error('[GET /api/public/restaurants]', err);
    return NextResponse.json({ restaurants: [] }, { status: 500 });
  }
}
