import { NextRequest, NextResponse } from 'next/server';
import { rawQuery, withTenantContext } from '@/lib/db';
import { handleApiError, DomainError } from '@/lib/api-helpers';
import { appCache, CACHE_KEYS } from '@/lib/cache/cache-store';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const payload = await appCache.getOrSet(CACHE_KEYS.publicMenu(slug), 60_000, async () => {
      const { rows: restRows } = await rawQuery<{
        id: string;
        slug: string;
        name: string;
        address: string | null;
        city: string | null;
        phone: string | null;
        currency: string;
        timezone: string;
        onboarding_status: string;
        operational_status: string;
        pause_reason: string | null;
        pause_resume_at: string | null;
        busy_extra_prep_minutes: number;
        suspended_menu_visible: boolean;
        logo_url: string | null;
        banner_url: string | null;
      }>(
        `SELECT id, slug, name, address, city, phone, currency, timezone, onboarding_status,
                operational_status, pause_reason, pause_resume_at, busy_extra_prep_minutes,
                suspended_menu_visible, logo_url, banner_url
         FROM restaurants WHERE slug = $1 LIMIT 1`,
        [slug]
      );

      if (restRows.length === 0) {
        throw new DomainError('Restaurant not found', 404, 'RESTAURANT_NOT_FOUND');
      }
      const rest = restRows[0];

      if (rest.onboarding_status === 'suspended' && !rest.suspended_menu_visible) {
        return {
          status: 403 as const,
          body: {
            unavailable: true,
            reason: 'This restaurant is currently suspended and not accepting orders.',
            restaurant: { id: rest.id, name: rest.name, slug: rest.slug },
          },
        };
      }
      if (rest.onboarding_status === 'rejected') {
        throw new DomainError('Restaurant is unavailable', 404, 'RESTAURANT_UNAVAILABLE');
      }

      const menuData = await withTenantContext(rest.id, async (db) => {
        const { rows: settingsRows } = await db.query(
          `SELECT theme_preset, accent_color, background_color, text_color, typography_preset,
                  menu_layout, item_card_style, default_serving_mode, tax_rate_bps, tax_inclusive,
                  service_charge_bps, allow_cash_payment, allow_online_payment, allow_pay_after_meal,
                  default_prep_minutes
           FROM restaurant_settings WHERE restaurant_id = $1`,
          [rest.id]
        );

        const { rows: categories } = await db.query(
          `SELECT id, name, slug, description, sort_order
           FROM menu_categories
           WHERE restaurant_id = $1 AND is_active = TRUE AND deleted_at IS NULL
           ORDER BY sort_order ASC, name ASC`,
          [rest.id]
        );

        const { rows: items } = await db.query<{
          id: string;
          category_id: string;
          name: string;
          slug: string;
          description: string | null;
          price_poisha: string;
          image_url: string | null;
          availability_status: string;
          preparation_minutes: number;
          station_code: string;
          tags: string[];
          allergens: string[];
          dietary_labels: string[];
          spicy_level: number;
        }>(
          `SELECT id, category_id, name, slug, description, price_poisha, image_url,
                  availability_status, preparation_minutes, station_code, tags, allergens,
                  dietary_labels, spicy_level
           FROM menu_items
           WHERE restaurant_id = $1 AND is_published = TRUE AND deleted_at IS NULL
           ORDER BY sort_order ASC, name ASC`,
          [rest.id]
        );

        const { rows: variants } = await db.query<{
          id: string;
          menu_item_id: string;
          name: string;
          price_delta_poisha: string;
          is_default: boolean;
        }>(
          `SELECT id, menu_item_id, name, price_delta_poisha, is_default
           FROM item_variants
           WHERE restaurant_id = $1 AND is_available = TRUE
           ORDER BY sort_order ASC`,
          [rest.id]
        );

        const { rows: addons } = await db.query<{
          id: string;
          menu_item_id: string;
          name: string;
          price_poisha: string;
          max_quantity: number;
        }>(
          `SELECT id, menu_item_id, name, price_poisha, max_quantity
           FROM item_addons
           WHERE restaurant_id = $1 AND is_available = TRUE
           ORDER BY sort_order ASC`,
          [rest.id]
        );

        const { rows: activeCoupons } = await db.query(
          `SELECT code, title, discount_type, discount_value, min_order_poisha
           FROM restaurant_coupons
           WHERE restaurant_id = $1 AND is_active = TRUE
             AND valid_from <= NOW() AND (valid_until IS NULL OR valid_until >= NOW())
           ORDER BY created_at DESC LIMIT 5`,
          [rest.id]
        );

        const variantsByItem = new Map<string, Array<{ id: string; menu_item_id: string; name: string; price_delta_poisha: number; is_default: boolean }>>();
        for (const v of variants) {
          const list = variantsByItem.get(v.menu_item_id) ?? [];
          list.push({ ...v, price_delta_poisha: Number(v.price_delta_poisha) });
          variantsByItem.set(v.menu_item_id, list);
        }

        const addonsByItem = new Map<string, Array<{ id: string; menu_item_id: string; name: string; price_poisha: number; max_quantity: number }>>();
        for (const a of addons) {
          const list = addonsByItem.get(a.menu_item_id) ?? [];
          list.push({ ...a, price_poisha: Number(a.price_poisha) });
          addonsByItem.set(a.menu_item_id, list);
        }

        return {
          settings: settingsRows[0] ?? null,
          categories,
          items: items.map((it) => ({
            ...it,
            price_poisha: Number(it.price_poisha),
            variants: variantsByItem.get(it.id) ?? [],
            addons: addonsByItem.get(it.id) ?? [],
          })),
          activeCoupons,
        };
      });

      return {
        status: 200 as const,
        body: {
          restaurant: {
            ...rest,
            orderingEnabled:
              rest.onboarding_status === 'approved' &&
              (rest.operational_status === 'open' || rest.operational_status === 'busy'),
          },
          ...menuData,
        },
      };
    });

    return NextResponse.json(payload.body, {
      status: payload.status,
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
