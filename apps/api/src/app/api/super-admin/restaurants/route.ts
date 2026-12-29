import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { hashPassword, requireSuperAdmin } from '@/lib/auth/session';
import { withPlatformContext } from '@/lib/db';
import { handleApiError, DomainError } from '@/lib/api-helpers';
import { writeAuditLog } from '@/lib/audit';
import { slugify } from '@/lib/utils';
import { env } from '@/lib/env';
import { sendRestaurantApprovedEmail } from '@/lib/email/mailer';

const CreateTenantSchema = z.object({
  name: z.string().min(2).max(120),
  ownerName: z.string().min(2).max(100),
  ownerEmail: z.string().email(),
  ownerPhone: z.string().min(6).max(24),
  ownerPassword: z.string().min(8).max(128),
  city: z.string().default('Dhaka'),
  address: z.string().optional(),
  planCode: z.enum(['starter', 'growth', 'pro']).default('starter'),
  approveImmediately: z.boolean().default(true),
});

const ActionTenantSchema = z.object({
  restaurantId: z.string().uuid(),
  action: z.enum(['approve', 'reject', 'suspend', 'unsuspend', 'assign_plan', 'comp_account']),
  reason: z.string().min(3).max(400),
  planCode: z.enum(['starter', 'growth', 'pro']).optional(),
  compDays: z.number().int().min(1).max(365).optional(),
  suspendedMenuVisible: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  try {
    await requireSuperAdmin();
    const statusFilter = (req.nextUrl.searchParams.get('status') ?? '').trim();
    const search = (req.nextUrl.searchParams.get('search') ?? '').trim().toLowerCase();

    const data = await withPlatformContext(async (db) => {
      const { rows: [countsRow] } = await db.query<{
        total: string;
        approved: string;
        pending_verification: string;
        suspended: string;
        rejected: string;
      }>(`
        SELECT
          COUNT(*)::text AS total,
          COUNT(*) FILTER (WHERE onboarding_status = 'approved')::text AS approved,
          COUNT(*) FILTER (WHERE onboarding_status = 'pending_verification')::text AS pending_verification,
          COUNT(*) FILTER (WHERE onboarding_status = 'suspended')::text AS suspended,
          COUNT(*) FILTER (WHERE onboarding_status = 'rejected')::text AS rejected
        FROM restaurants
      `);

      const { rows: restaurants } = await db.query(
        `SELECT
           r.id, r.slug, r.name, r.legal_name, r.email, r.phone, r.address, r.city,
           r.country, r.currency, r.timezone, r.onboarding_status, r.operational_status,
           r.manual_approval_mode, r.logo_url, r.banner_url, r.created_at, r.updated_at,
           rs.theme_preset, rs.admin_theme_preset, rs.default_serving_mode,
           rs.allow_cash_payment, rs.allow_online_payment, rs.allow_pay_after_meal,
           sp.code AS plan_code, sp.name AS plan_name,
           s.status AS subscription_status, s.billing_cycle, s.is_comp, s.current_period_end,
           up.full_name AS owner_name, u.email AS owner_email, u.phone AS owner_phone,
           (SELECT COUNT(*)::int FROM orders o WHERE o.restaurant_id = r.id) AS order_count,
           (SELECT COALESCE(SUM(o.total_poisha), 0)::bigint FROM orders o WHERE o.restaurant_id = r.id AND o.status NOT IN ('cancelled','rejected')) AS gross_revenue_poisha,
           (SELECT COUNT(*)::int FROM restaurant_tables t WHERE t.restaurant_id = r.id) AS table_count,
           (SELECT COUNT(*)::int FROM menu_items mi WHERE mi.restaurant_id = r.id AND mi.deleted_at IS NULL) AS menu_item_count,
           (SELECT COUNT(*)::int FROM restaurant_branches b WHERE b.restaurant_id = r.id AND b.is_active = TRUE) AS branch_count,
           (SELECT COUNT(*)::int FROM restaurant_memberships m WHERE m.restaurant_id = r.id AND m.status != 'disabled') AS staff_count
         FROM restaurants r
         LEFT JOIN restaurant_settings rs ON rs.restaurant_id = r.id
         LEFT JOIN users u ON u.id = r.owner_user_id
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN LATERAL (
           SELECT * FROM subscriptions sub WHERE sub.restaurant_id = r.id ORDER BY sub.created_at DESC LIMIT 1
         ) s ON TRUE
         LEFT JOIN plan_versions pv ON pv.id = s.plan_version_id
         LEFT JOIN subscription_plans sp ON sp.id = pv.plan_id
         WHERE ($1 = '' OR r.onboarding_status = $1)
           AND ($2 = '' OR
                LOWER(r.name) LIKE '%' || $2 || '%' OR
                LOWER(COALESCE(r.legal_name, '')) LIKE '%' || $2 || '%' OR
                LOWER(r.slug) LIKE '%' || $2 || '%' OR
                LOWER(COALESCE(r.city, '')) LIKE '%' || $2 || '%' OR
                LOWER(COALESCE(r.address, '')) LIKE '%' || $2 || '%' OR
                LOWER(COALESCE(r.email, '')) LIKE '%' || $2 || '%' OR
                LOWER(COALESCE(r.phone, '')) LIKE '%' || $2 || '%' OR
                LOWER(COALESCE(up.full_name, '')) LIKE '%' || $2 || '%' OR
                LOWER(COALESCE(u.email, '')) LIKE '%' || $2 || '%')
         ORDER BY
           CASE r.onboarding_status WHEN 'pending_verification' THEN 0 WHEN 'approved' THEN 1 WHEN 'suspended' THEN 2 ELSE 3 END,
           r.created_at DESC`,
        [statusFilter, search]
      );

      return {
        restaurants,
        counts: {
          total: Number(countsRow?.total ?? 0),
          approved: Number(countsRow?.approved ?? 0),
          pending_verification: Number(countsRow?.pending_verification ?? 0),
          suspended: Number(countsRow?.suspended ?? 0),
          rejected: Number(countsRow?.rejected ?? 0),
        },
      };
    });

    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSuperAdmin();
    const body = CreateTenantSchema.parse(await req.json());

    const result = await withPlatformContext(async (db) => {
      const email = body.ownerEmail.trim().toLowerCase();
      const { rows: existing } = await db.query<{ id: string }>(
        `SELECT id FROM users WHERE LOWER(email) = $1 OR phone = $2 LIMIT 1`,
        [email, body.ownerPhone.trim()]
      );
      if (existing.length > 0) {
        throw new DomainError('User with this email or phone already exists', 409, 'USER_EXISTS');
      }

      const passHash = await hashPassword(body.ownerPassword);
      const { rows: [owner] } = await db.query<{ id: string }>(
        `INSERT INTO users (email, phone, password_hash, is_active) VALUES ($1, $2, $3, TRUE) RETURNING id`,
        [email, body.ownerPhone.trim(), passHash]
      );
      await db.query(`INSERT INTO user_profiles (user_id, full_name) VALUES ($1, $2)`, [owner.id, body.ownerName]);

      let slug = slugify(body.name) || 'restaurant';
      const { rows: slugCheck } = await db.query<{ id: string }>(`SELECT id FROM restaurants WHERE slug = $1`, [slug]);
      if (slugCheck.length > 0) slug = `${slug}-${Math.floor(1000 + Math.random() * 9000)}`;

      const { rows: [planVer] } = await db.query<{ id: string }>(
        `SELECT pv.id FROM plan_versions pv JOIN subscription_plans sp ON sp.id = pv.plan_id WHERE sp.code = $1 AND pv.is_current = TRUE LIMIT 1`,
        [body.planCode]
      );
      if (!planVer) throw new DomainError('Plan not found', 400, 'PLAN_NOT_FOUND');

      const onboardingStatus = body.approveImmediately ? 'approved' : 'pending_verification';
      const { rows: [rest] } = await db.query<{ id: string; slug: string }>(
        `INSERT INTO restaurants (slug, name, owner_user_id, email, phone, address, city, onboarding_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, slug`,
        [slug, body.name.trim(), owner.id, email, body.ownerPhone.trim(), body.address ?? null, body.city, onboardingStatus]
      );

      await db.query(`INSERT INTO restaurant_settings (restaurant_id) VALUES ($1)`, [rest.id]);
      await db.query(
        `INSERT INTO subscriptions (restaurant_id, plan_version_id, billing_cycle, status, current_period_end)
         VALUES ($1, $2, 'monthly', 'trial', NOW() + INTERVAL '14 days')`,
        [rest.id, planVer.id]
      );
      await db.query(
        `INSERT INTO restaurant_memberships (restaurant_id, user_id, role_code, status) VALUES ($1, $2, 'owner', 'active')`,
        [rest.id, owner.id]
      );
      await db.query(
        `INSERT INTO kitchen_stations (restaurant_id, code, name) VALUES ($1, 'kitchen', 'Main Kitchen'), ($1, 'drinks', 'Beverage Bar')`,
        [rest.id]
      );
      await db.query(
        `INSERT INTO restaurant_branches (restaurant_id, code, name, address, city, phone, is_main, is_active)
         VALUES ($1, 'MAIN', $2, $3, $4, $5, TRUE, TRUE)`,
        [rest.id, `${body.name.trim()} - Main Branch`, body.address ?? null, body.city, body.ownerPhone.trim()]
      );

      await writeAuditLog(db, {
        restaurantId: rest.id,
        actorUserId: ctx.userId,
        actorRole: 'super_admin',
        action: 'super_admin.tenant_created',
        entityType: 'restaurant',
        entityId: rest.id,
        reason: 'Created by Super Admin',
        afterData: { slug: rest.slug, name: body.name, planCode: body.planCode },
      });

      return rest;
    });

    return NextResponse.json({ ok: true, restaurant: result }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requireSuperAdmin();
    const body = ActionTenantSchema.parse(await req.json());

    await withPlatformContext(async (db) => {
      const { rows: restRows } = await db.query<{
        id: string;
        onboarding_status: string;
        name: string;
        slug: string;
        email: string | null;
      }>(`SELECT id, onboarding_status, name, slug, email FROM restaurants WHERE id = $1 LIMIT 1`, [body.restaurantId]);
      if (restRows.length === 0) throw new DomainError('Restaurant not found', 404, 'NOT_FOUND');
      const before = restRows[0];

      if (['approve', 'reject', 'suspend', 'unsuspend'].includes(body.action)) {
        const nextStatusMap: Record<string, string> = {
          approve: 'approved',
          reject: 'rejected',
          suspend: 'suspended',
          unsuspend: 'approved',
        };
        const nextStatus = nextStatusMap[body.action];
        await db.query(
          `UPDATE restaurants SET onboarding_status = $1,
             suspended_menu_visible = COALESCE($2, suspended_menu_visible),
             updated_at = NOW()
           WHERE id = $3`,
          [nextStatus, body.suspendedMenuVisible ?? null, body.restaurantId]
        );
        if (body.action === 'suspend') {
          await db.query(
            `UPDATE subscriptions SET status = 'suspended', updated_at = NOW() WHERE restaurant_id = $1`,
            [body.restaurantId]
          );
        } else if (body.action === 'unsuspend') {
          await db.query(
            `UPDATE subscriptions SET status = 'active', updated_at = NOW() WHERE restaurant_id = $1 AND status = 'suspended'`,
            [body.restaurantId]
          );
        }

        await writeAuditLog(db, {
          restaurantId: body.restaurantId,
          actorUserId: ctx.userId,
          actorRole: 'super_admin',
          action: `super_admin.tenant_${body.action}`,
          entityType: 'restaurant',
          entityId: body.restaurantId,
          reason: body.reason,
          beforeData: { onboardingStatus: before.onboarding_status },
          afterData: { onboardingStatus: nextStatus },
        });

        if (body.action === 'approve' && before.email) {
          await sendRestaurantApprovedEmail({
            restaurantId: before.id,
            to: before.email,
            restaurantName: before.name,
            slug: before.slug,
            loginUrl: `${env.appUrl || 'http://localhost:3000'}/login`,
            db,
          }).catch(() => {});
        }
      } else if (body.action === 'assign_plan') {
        if (!body.planCode) throw new DomainError('planCode is required', 400, 'MISSING_PLAN');
        const { rows: [pv] } = await db.query<{ id: string }>(
          `SELECT pv.id FROM plan_versions pv JOIN subscription_plans sp ON sp.id = pv.plan_id WHERE sp.code = $1 AND pv.is_current = TRUE LIMIT 1`,
          [body.planCode]
        );
        if (!pv) throw new DomainError('Plan not found', 404, 'PLAN_NOT_FOUND');
        await db.query(
          `UPDATE subscriptions SET plan_version_id = $1, status = 'active', updated_at = NOW() WHERE restaurant_id = $2`,
          [pv.id, body.restaurantId]
        );
        await writeAuditLog(db, {
          restaurantId: body.restaurantId,
          actorUserId: ctx.userId,
          actorRole: 'super_admin',
          action: 'super_admin.plan_assigned',
          entityType: 'subscription',
          entityId: body.restaurantId,
          reason: body.reason,
          afterData: { planCode: body.planCode },
        });
      } else if (body.action === 'comp_account') {
        const days = body.compDays ?? 30;
        await db.query(
          `UPDATE subscriptions SET is_comp = TRUE, comp_reason = $1, status = 'active',
             current_period_end = GREATEST(current_period_end, NOW()) + make_interval(days => $2::int),
             updated_at = NOW()
           WHERE restaurant_id = $3`,
          [body.reason, days, body.restaurantId]
        );
        await writeAuditLog(db, {
          restaurantId: body.restaurantId,
          actorUserId: ctx.userId,
          actorRole: 'super_admin',
          action: 'super_admin.comp_granted',
          entityType: 'subscription',
          entityId: body.restaurantId,
          reason: body.reason,
          afterData: { compDays: days },
        });
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
