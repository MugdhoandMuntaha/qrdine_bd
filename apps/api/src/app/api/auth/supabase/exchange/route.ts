import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureBootstrapped, rawQuery, withPublicContext } from '@/lib/db';
import { createSession } from '@/lib/auth/session';
import { supabaseVerifyCallback } from '@/lib/auth/supabase';
import { handleApiError, DomainError } from '@/lib/api-helpers';
import { logAuditStandalone } from '@/lib/audit';
import { checkRateLimit, getClientIp } from '@/lib/security';

const ExchangeSchema = z.object({
  accessToken: z.string().min(10).optional(),
  tokenHash: z.string().min(6).optional(),
  type: z.enum(['signup', 'magiclink', 'recovery', 'email']).optional(),
});

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();

    const ip = getClientIp(req);
    checkRateLimit(`sb_exchange:ip:${ip}`, 20, 60_000, 'Too many verification attempts. Try again in 1 minute.');

    const body = ExchangeSchema.parse(await req.json());
    const sbUser = await supabaseVerifyCallback(body);

    const { rows } = await rawQuery<{
      id: string;
      email: string;
      supabase_user_id: string | null;
      is_super_admin: boolean;
      is_active: boolean;
      totp_enabled: boolean;
      locked_until: string | null;
      full_name: string | null;
    }>(
      `SELECT u.id, u.email, u.supabase_user_id, u.is_super_admin, u.is_active,
              u.totp_enabled, u.locked_until, up.full_name
       FROM users u
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE u.supabase_user_id = $1 OR LOWER(u.email) = $2
       LIMIT 1`,
      [sbUser.supabaseUserId, sbUser.email]
    );

    let user = rows[0] ?? null;

    if (!user) {
      const displayName = sbUser.fullName ?? sbUser.email.split('@')[0] ?? 'User';
      const { rows: [created] } = await rawQuery<{ id: string }>(
        `INSERT INTO users (email, phone, supabase_user_id, email_verified_at, is_active)
         VALUES ($1, $2, $3, COALESCE($4::timestamptz, NOW()), TRUE)
         RETURNING id`,
        [sbUser.email, sbUser.phone, sbUser.supabaseUserId, sbUser.emailConfirmedAt]
      );
      await rawQuery(
        `INSERT INTO user_profiles (user_id, full_name) VALUES ($1, $2)`,
        [created.id, displayName]
      );
      user = {
        id: created.id,
        email: sbUser.email,
        supabase_user_id: sbUser.supabaseUserId,
        is_super_admin: false,
        is_active: true,
        totp_enabled: false,
        locked_until: null,
        full_name: displayName,
      };
    } else {
      await rawQuery(
        `UPDATE users
         SET supabase_user_id = COALESCE(supabase_user_id, $1),
             email_verified_at = COALESCE(email_verified_at, $2::timestamptz, NOW()),
             last_login_at = NOW(),
             updated_at = NOW()
         WHERE id = $3`,
        [sbUser.supabaseUserId, sbUser.emailConfirmedAt, user.id]
      );
    }

    if (!user.is_active) {
      throw new DomainError('Account is disabled. Contact your administrator.', 403, 'ACCOUNT_DISABLED');
    }

    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      throw new DomainError('Too many failed login attempts. Try again in a few minutes.', 429, 'ACCOUNT_LOCKED');
    }

    const memberships = await withPublicContext(async (db) => {
      const res = await db.query<{
        restaurant_id: string;
        restaurant_slug: string;
        restaurant_name: string;
        role_code: string;
      }>(`SELECT restaurant_id, restaurant_slug, restaurant_name, role_code FROM get_user_memberships_for_auth($1)`, [user!.id]);
      return res.rows;
    });

    const activeRestaurantId = memberships[0]?.restaurant_id ?? null;
    await createSession({
      userId: user.id,
      activeRestaurantId,
      twoFaVerified: !user.totp_enabled,
    });

    await logAuditStandalone({
      restaurantId: activeRestaurantId,
      actorUserId: user.id,
      actorRole: user.is_super_admin ? 'super_admin' : memberships[0]?.role_code ?? 'customer',
      action: 'auth.supabase_exchange',
      entityType: 'user',
      entityId: user.id,
    });

    return NextResponse.json({
      ok: true,
      requires2FA: user.totp_enabled,
      authProvider: 'supabase',
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name ?? user.email,
        isSuperAdmin: user.is_super_admin,
        memberships,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
