import { NextRequest, NextResponse } from 'next/server';
import { requireTenantAuth } from '@/lib/auth/session';
import { withTenantContext } from '@/lib/db';
import { handleApiError } from '@/lib/api-helpers';
import { queryMenuImageLibrary, type MenuLibraryItem } from '@/lib/menu-library';
import { appCache } from '@/lib/cache/cache-store';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantAuth(['menu.read']);
    const sp = req.nextUrl.searchParams;
    const q = sp.get('q') ?? '';
    const category = sp.get('category') ?? '';
    const cuisine = sp.get('cuisine') ?? '';
    const halalOnly = sp.get('halalOnly') === 'true' || sp.get('halalOnly') === '1';
    const page = Number(sp.get('page') ?? 1) || 1;
    const limit = Number(sp.get('limit') ?? 48) || 48;

    const customItems = await appCache.getOrSet(
      `menu:assets:${ctx.restaurantId}`,
      300_000,
      () =>
        withTenantContext(ctx.restaurantId, async (db) => {
          const { rows } = await db.query<{
            id: string;
            title: string;
            category_hint: string | null;
            image_url: string;
            normalized_keywords: string[] | null;
          }>(
            `SELECT id, title, category_hint, image_url, normalized_keywords
             FROM food_image_assets
             WHERE (restaurant_id IS NULL OR restaurant_id = $1) AND is_approved = TRUE
             ORDER BY created_at DESC
             LIMIT 200`,
            [ctx.restaurantId]
          );
          return rows.map<MenuLibraryItem>((r) => ({
            id: `asset-${r.id}`,
            assetId: r.id,
            title: r.title,
            category: r.category_hint?.trim() || 'Restaurant Uploads',
            cuisine: 'House',
            imageUrl: r.image_url,
            thumbUrl: r.image_url,
            source: 'Restaurant Upload',
            isHalalFriendly: true,
            keywords: Array.isArray(r.normalized_keywords) ? r.normalized_keywords : [],
          }));
        })
    );

    const result = queryMenuImageLibrary(
      { q, category, cuisine, halalOnly, page, limit },
      customItems
    );

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
