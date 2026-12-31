import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireTenantAuth } from '@/lib/auth/session';
import { withTenantContext } from '@/lib/db';
import { handleApiError, DomainError } from '@/lib/api-helpers';
import { invalidatePublicMenuCaches } from '@/lib/cache/cache-store';
import { assertMenuItemLimit } from '@/lib/entitlements';
import { slugify } from '@/lib/utils';
import { sanitizeImageUrl } from '@/lib/security';
import { queryMenuImageLibrary } from '@/lib/menu-library';

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantAuth(['menu.read']);
    const suggestQuery = req.nextUrl.searchParams.get('suggestImage');

    const data = await withTenantContext(ctx.restaurantId, async (db) => {
      if (suggestQuery !== null) {
        const kw = suggestQuery.trim().toLowerCase();
        const { rows: dbImages } = await db.query<{
          id: string;
          title: string;
          category_hint: string | null;
          image_url: string;
          source_name: string | null;
          license_type: string | null;
          alt_text: string | null;
        }>(
          `SELECT id, title, category_hint, image_url, source_name, license_type, alt_text
           FROM food_image_assets
           WHERE (restaurant_id IS NULL OR restaurant_id = $1) AND is_approved = TRUE
             AND ($2 = '' OR LOWER(title) LIKE '%' || $2 || '%' OR EXISTS (
               SELECT 1 FROM unnest(normalized_keywords) k WHERE LOWER(k) LIKE '%' || $2 || '%'
             ))
           ORDER BY created_at DESC LIMIT 12`,
          [ctx.restaurantId, kw]
        );
        const libMatches = queryMenuImageLibrary({ q: kw, halalOnly: false, limit: 24 }).items;
        const seen = new Set(dbImages.map((img) => img.image_url));
        const merged = [
          ...dbImages,
          ...libMatches
            .filter((it) => !seen.has(it.imageUrl))
            .slice(0, 24)
            .map((it) => ({
              id: it.id,
              title: it.title,
              category_hint: it.category,
              image_url: it.imageUrl,
              thumb_url: it.thumbUrl,
              source_name: it.source,
              license_type: 'public_api_catalog',
              alt_text: it.title,
            })),
        ];
        return { suggestions: merged };
      }

      const canSeeCost = ctx.permissions.has('reports.cost_view') || ctx.roleCode === 'owner' || ctx.roleCode === 'manager';
      const [
        { rows: [restaurant] },
        { rows: [settings] },
        { rows: categories },
        { rows: items },
        { rows: variants },
        { rows: addons },
      ] = await Promise.all([
        db.query(
          `SELECT id, slug, name, city, operational_status, logo_url, banner_url
           FROM restaurants WHERE id = $1 LIMIT 1`,
          [ctx.restaurantId]
        ),
        db.query(
          `SELECT theme_preset, accent_color, background_color, text_color, menu_layout, tax_rate_bps, tax_inclusive
           FROM restaurant_settings WHERE restaurant_id = $1 LIMIT 1`,
          [ctx.restaurantId]
        ),
        db.query(
          `SELECT * FROM menu_categories WHERE restaurant_id = $1 AND deleted_at IS NULL ORDER BY sort_order ASC, name ASC`,
          [ctx.restaurantId]
        ),
        db.query(
          `SELECT id, category_id, name, slug, description, price_poisha,
                  ${canSeeCost ? 'cost_poisha' : 'NULL::bigint AS cost_poisha'},
                  image_url, image_asset_id, availability_status, preparation_minutes,
                  station_code, dietary_labels, tags, allergens, sku, tax_exempt,
                  spicy_level, is_published, sort_order
           FROM menu_items
           WHERE restaurant_id = $1 AND deleted_at IS NULL
           ORDER BY sort_order ASC, name ASC`,
          [ctx.restaurantId]
        ),
        db.query(
          `SELECT * FROM item_variants WHERE restaurant_id = $1 ORDER BY sort_order ASC`,
          [ctx.restaurantId]
        ),
        db.query(
          `SELECT * FROM item_addons WHERE restaurant_id = $1 ORDER BY sort_order ASC`,
          [ctx.restaurantId]
        ),
      ]);
      return { restaurant: restaurant ?? null, settings: settings ?? null, categories, items, variants, addons };
    });

    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

const CreateMenuSchema = z.discriminatedUnion('entity', [
  z.object({
    entity: z.literal('category'),
    name: z.string().min(2).max(80),
    description: z.string().max(240).optional(),
    sortOrder: z.number().int().default(0),
  }),
  z.object({
    entity: z.literal('item'),
    categoryId: z.string().uuid(),
    name: z.string().min(2).max(120),
    description: z.string().max(500).optional(),
    pricePoisha: z.number().int().min(0),
    costPoisha: z.number().int().min(0).nullable().optional(),
    preparationMinutes: z.number().int().min(1).max(180).default(15),
    stationCode: z.string().trim().min(1).max(40).default('kitchen'),
    spicyLevel: z.number().int().min(0).max(3).default(0),
    dietaryLabels: z.array(z.string()).default([]),
    tags: z.array(z.string().trim().min(1).max(50)).default([]),
    allergens: z.array(z.string().trim().min(1).max(50)).default([]),
    sku: z.string().trim().max(40).nullable().optional(),
    taxExempt: z.boolean().default(false),
    availabilityStatus: z.enum(['in_stock', 'low_stock', 'sold_out', 'temporarily_unavailable']).default('in_stock'),
    imageUrl: z.string().nullable().optional(),
    imageAssetId: z.string().uuid().nullable().optional(),
    approveImage: z.boolean().default(false),
    variants: z.array(z.object({ name: z.string().min(1), priceDeltaPoisha: z.number().int() })).optional(),
    addons: z.array(z.object({ name: z.string().min(1), pricePoisha: z.number().int().min(0) })).optional(),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantAuth(['menu.write']);
    const body = CreateMenuSchema.parse(await req.json());

    const created = await withTenantContext(ctx.restaurantId, async (db) => {
      if (body.entity === 'category') {
        const slug = `${slugify(body.name) || 'cat'}-${Math.floor(100 + Math.random() * 900)}`;
        const { rows: [cat] } = await db.query(
          `INSERT INTO menu_categories (restaurant_id, name, slug, description, sort_order)
           VALUES ($1, $2, $3, $4, $5) RETURNING *`,
          [ctx.restaurantId, body.name.trim(), slug, body.description ?? null, body.sortOrder]
        );
        return cat;
      }

      await assertMenuItemLimit(db, ctx.restaurantId);
      const slug = `${slugify(body.name) || 'item'}-${Math.floor(100 + Math.random() * 900)}`;

      let resolvedImageUrl: string | null = null;
      let resolvedAssetId: string | null = null;
      // Non-negotiable rule: never auto-publish image suggestion without owner/staff approval
      if (body.approveImage) {
        resolvedImageUrl = body.imageUrl ? sanitizeImageUrl(body.imageUrl) : null;
        resolvedAssetId = body.imageAssetId ?? null;
      }

      const { rows: [item] } = await db.query<{ id: string }>(
        `INSERT INTO menu_items (
           restaurant_id, category_id, name, slug, description, price_poisha, cost_poisha,
           image_url, image_asset_id, image_approved_by, availability_status, preparation_minutes,
           station_code, dietary_labels, tags, allergens, sku, tax_exempt, spicy_level
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19) RETURNING *`,
        [
          ctx.restaurantId,
          body.categoryId,
          body.name.trim(),
          slug,
          body.description ?? null,
          body.pricePoisha,
          body.costPoisha ?? null,
          resolvedImageUrl,
          resolvedAssetId,
          body.approveImage ? ctx.userId : null,
          body.availabilityStatus,
          body.preparationMinutes,
          body.stationCode,
          body.dietaryLabels,
          body.tags,
          body.allergens,
          body.sku ? body.sku.trim() : null,
          body.taxExempt,
          body.spicyLevel,
        ]
      );

      for (const [idx, v] of (body.variants ?? []).entries()) {
        await db.query(
          `INSERT INTO item_variants (restaurant_id, menu_item_id, name, price_delta_poisha, is_default, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [ctx.restaurantId, item.id, v.name, v.priceDeltaPoisha, idx === 0, idx]
        );
      }

      for (const [idx, a] of (body.addons ?? []).entries()) {
        await db.query(
          `INSERT INTO item_addons (restaurant_id, menu_item_id, name, price_poisha, sort_order)
           VALUES ($1, $2, $3, $4, $5)`,
          [ctx.restaurantId, item.id, a.name, a.pricePoisha, idx]
        );
      }

      return item;
    });

    invalidatePublicMenuCaches();
    return NextResponse.json({ ok: true, created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

const PatchMenuSchema = z.object({
  entity: z.enum(['item', 'category']).optional(),
  action: z.enum(['update', 'delete']).optional(),
  id: z.string().uuid(),
  categoryId: z.string().uuid().optional(),
  availabilityStatus: z.enum(['in_stock', 'low_stock', 'sold_out', 'temporarily_unavailable']).optional(),
  pricePoisha: z.number().int().min(0).optional(),
  costPoisha: z.number().int().min(0).nullable().optional(),
  name: z.string().min(2).max(120).optional(),
  description: z.string().max(500).nullable().optional(),
  preparationMinutes: z.number().int().min(1).max(180).optional(),
  stationCode: z.string().trim().min(1).max(40).optional(),
  spicyLevel: z.number().int().min(0).max(3).optional(),
  dietaryLabels: z.array(z.string()).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).optional(),
  allergens: z.array(z.string().trim().min(1).max(50)).optional(),
  sku: z.string().trim().max(40).nullable().optional(),
  taxExempt: z.boolean().optional(),
  isPublished: z.boolean().optional(),
  imageUrl: z.string().nullable().optional(),
  imageAssetId: z.string().uuid().nullable().optional(),
  approveImage: z.boolean().optional(),
  deleteItem: z.boolean().optional(),
  variants: z.array(z.object({ name: z.string().min(1), priceDeltaPoisha: z.number().int() })).optional(),
  addons: z.array(z.object({ name: z.string().min(1), pricePoisha: z.number().int().min(0) })).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requireTenantAuth(['menu.write']);
    const body = PatchMenuSchema.parse(await req.json());

    await withTenantContext(ctx.restaurantId, async (db) => {
      // Category update / delete
      if (body.entity === 'category') {
        const { rows: catRows } = await db.query<{ id: string }>(
          `SELECT id FROM menu_categories WHERE restaurant_id = $1 AND id = $2 AND deleted_at IS NULL LIMIT 1`,
          [ctx.restaurantId, body.id]
        );
        if (catRows.length === 0) throw new DomainError('Category not found', 404, 'CATEGORY_NOT_FOUND');

        if (body.action === 'delete') {
          const { rows: itemCount } = await db.query<{ count: string }>(
            `SELECT COUNT(*)::text AS count FROM menu_items WHERE restaurant_id = $1 AND category_id = $2 AND deleted_at IS NULL`,
            [ctx.restaurantId, body.id]
          );
          if (Number(itemCount[0]?.count ?? 0) > 0) {
            throw new DomainError(
              'Cannot delete category while it still has dishes. Move or remove its dishes first.',
              409,
              'CATEGORY_NOT_EMPTY'
            );
          }
          await db.query(
            `UPDATE menu_categories SET deleted_at = NOW() WHERE restaurant_id = $1 AND id = $2`,
            [ctx.restaurantId, body.id]
          );
          return;
        }

        await db.query(
          `UPDATE menu_categories
           SET name = COALESCE($1, name),
               description = CASE WHEN $2::boolean THEN $3 ELSE description END
           WHERE restaurant_id = $4 AND id = $5`,
          [
            body.name ? body.name.trim() : null,
            body.description !== undefined,
            body.description ?? null,
            ctx.restaurantId,
            body.id,
          ]
        );
        return;
      }

      // Item update / delete
      const { rows: curRows } = await db.query<{ availability_status: string }>(
        `SELECT availability_status FROM menu_items WHERE restaurant_id = $1 AND id = $2 AND deleted_at IS NULL LIMIT 1`,
        [ctx.restaurantId, body.id]
      );
      if (curRows.length === 0) throw new DomainError('Menu item not found', 404, 'NOT_FOUND');

      if (body.deleteItem || body.action === 'delete') {
        await db.query(`UPDATE menu_items SET deleted_at = NOW() WHERE restaurant_id = $1 AND id = $2`, [
          ctx.restaurantId,
          body.id,
        ]);
        return;
      }

      if (body.availabilityStatus && body.availabilityStatus !== curRows[0].availability_status) {
        await db.query(
          `INSERT INTO menu_item_availability (restaurant_id, menu_item_id, previous_status, new_status, changed_by)
           VALUES ($1, $2, $3, $4, $5)`,
          [ctx.restaurantId, body.id, curRows[0].availability_status, body.availabilityStatus, ctx.userId]
        );
      }

      await db.query(
        `UPDATE menu_items SET
           category_id = COALESCE($1, category_id),
           availability_status = COALESCE($2, availability_status),
           price_poisha = COALESCE($3, price_poisha),
           cost_poisha = CASE WHEN $4::boolean THEN $5 ELSE cost_poisha END,
           name = COALESCE($6, name),
           description = CASE WHEN $7::boolean THEN $8 ELSE description END,
           preparation_minutes = COALESCE($9, preparation_minutes),
           station_code = COALESCE($10, station_code),
           spicy_level = COALESCE($11, spicy_level),
           dietary_labels = CASE WHEN $12::boolean THEN $13 ELSE dietary_labels END,
           tags = CASE WHEN $14::boolean THEN $15 ELSE tags END,
           allergens = CASE WHEN $16::boolean THEN $17 ELSE allergens END,
           sku = CASE WHEN $18::boolean THEN $19 ELSE sku END,
           tax_exempt = COALESCE($20, tax_exempt),
           is_published = COALESCE($21, is_published),
           image_url = CASE WHEN $22::boolean THEN $23 ELSE image_url END,
           image_asset_id = CASE WHEN $22::boolean THEN $24 ELSE image_asset_id END,
           image_approved_by = CASE WHEN $22::boolean THEN $25 ELSE image_approved_by END,
           updated_at = NOW()
         WHERE restaurant_id = $26 AND id = $27`,
        [
          body.categoryId ?? null,
          body.availabilityStatus ?? null,
          body.pricePoisha ?? null,
          body.costPoisha !== undefined,
          body.costPoisha ?? null,
          body.name ? body.name.trim() : null,
          body.description !== undefined,
          body.description ?? null,
          body.preparationMinutes ?? null,
          body.stationCode ?? null,
          body.spicyLevel ?? null,
          body.dietaryLabels !== undefined,
          body.dietaryLabels ?? [],
          body.tags !== undefined,
          body.tags ?? [],
          body.allergens !== undefined,
          body.allergens ?? [],
          body.sku !== undefined,
          body.sku ? body.sku.trim() : null,
          body.taxExempt ?? null,
          body.isPublished ?? null,
          Boolean(body.approveImage),
          body.imageUrl ? sanitizeImageUrl(body.imageUrl) : null,
          body.imageAssetId ?? null,
          ctx.userId,
          ctx.restaurantId,
          body.id,
        ]
      );

      if (body.variants !== undefined) {
        await db.query(
          `DELETE FROM item_variants WHERE restaurant_id = $1 AND menu_item_id = $2`,
          [ctx.restaurantId, body.id]
        );
        for (const [idx, v] of body.variants.entries()) {
          await db.query(
            `INSERT INTO item_variants (restaurant_id, menu_item_id, name, price_delta_poisha, is_default, sort_order)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [ctx.restaurantId, body.id, v.name.trim(), v.priceDeltaPoisha, idx === 0, idx]
          );
        }
      }

      if (body.addons !== undefined) {
        await db.query(
          `DELETE FROM item_addons WHERE restaurant_id = $1 AND menu_item_id = $2`,
          [ctx.restaurantId, body.id]
        );
        for (const [idx, a] of body.addons.entries()) {
          await db.query(
            `INSERT INTO item_addons (restaurant_id, menu_item_id, name, price_poisha, sort_order)
             VALUES ($1, $2, $3, $4, $5)`,
            [ctx.restaurantId, body.id, a.name.trim(), a.pricePoisha, idx]
          );
        }
      }
    });

    invalidatePublicMenuCaches();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
