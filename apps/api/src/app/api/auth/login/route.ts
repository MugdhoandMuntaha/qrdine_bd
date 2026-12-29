import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureBootstrapped, rawQuery, withPublicContext } from '@/lib/db';
import { createSession, verifyPassword, verifyTotpCode } from '@/lib/auth/session';
import {
  isSupabaseAuthConfigured,
  supabaseSignInWithPassword,
} from '@/lib/auth/supabase';
import { handleApiError, DomainError } from '@/lib/api-helpers';
import { logAuditStandalone } from '@/lib/audit';
import { checkRateLimit, getClientIp } from '@/lib/security';
import { recordSecurityEvent } from '@/lib/security-center';

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  totpCode: z.string().optional(),
});

interface LocalUserRow {
  id: string;
  email: string;
  password_hash: string | null;
  supabase_user_id: string | null;
  email_verified_at: string | null;
  must_change_password?: boolean;
  is_super_admin: boolean;
  is_active: boolean;
  totp_enabled: boolean;
  totp_secret: string | null;
  failed_login_attempts: number;
  locked_until: string | null;
  full_name: string | null;
}

const USER_SELECT_COLS = `
  u.id, u.email, u.password_hash, u.supabase_user_id, u.email_verified_at, u.must_change_password, u.is_super_admin, u.is_active,
  u.totp_enabled, u.totp_secret, u.failed_login_attempts, u.locked_until,
  up.full_name
`;

const SEEDED_LOCAL_DOMAINS = ['@qrdine.app', '@dhakaspice.app', '@cafearoma.app', '@sylhetkitchen.app'];

function isSeededLocalEmail(addr: string): boolean {
  return SEEDED_LOCAL_DOMAINS.some((domain) => addr.endsWith(domain));
}

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();

    const ip = getClientIp(req);
    checkRateLimit(`login:ip:${ip}`, 15, 60_000, 'Too many login attempts. Try again in 1 minute.');

    const body = LoginSchema.parse(await req.json());
    const email = body.email.trim().toLowerCase();

    checkRateLimit(`login:email:${email}`, 8, 300_000, 'Too many login attempts for this account. Try again in 5 minutes.');

    let sbAuthenticated = false;
    let sbEmailNotConfirmed = false;
    let user: LocalUserRow | null = null;

    if (isSupabaseAuthConfigured()) {
      const sbRes = await supabaseSignInWithPassword(email, body.password);
      if (sbRes.status === 'email_not_confirmed') {
        sbEmailNotConfirmed = true;
      }

      if (sbRes.status === 'ok') {
        sbAuthenticated = true;
        const { rows } = await rawQuery<LocalUserRow>(
          `SELECT ${USER_SELECT_COLS}
           FROM users u
           LEFT JOIN user_profiles up ON up.user_id = u.id
           WHERE u.supabase_user_id = $1 OR LOWER(u.email) = $2
           LIMIT 1`,
          [sbRes.supabaseUserId, sbRes.email]
        );

        if (rows.length > 0) {
          user = rows[0];
          if (!user.supabase_user_id) {
            await rawQuery(
              `UPDATE users
               SET supabase_user_id = $1,
                   email_verified_at = COALESCE(email_verified_at, $2::timestamptz),
                   updated_at = NOW()
               WHERE id = $3`,
              [sbRes.supabaseUserId, sbRes.emailConfirmedAt, user.id]
            );
            user.supabase_user_id = sbRes.supabaseUserId;
          }
        } else {
          // Auto-provision local profile for users created directly in Supabase Dashboard
          const displayName = sbRes.fullName ?? sbRes.email.split('@')[0] ?? 'User';
          const { rows: [created] } = await rawQuery<{ id: string }>(
            `INSERT INTO users (email, supabase_user_id, email_verified_at, is_active)
             VALUES ($1, $2, $3::timestamptz, TRUE)
             RETURNING id`,
            [sbRes.email, sbRes.supabaseUserId, sbRes.emailConfirmedAt]
          );
          await rawQuery(
            `INSERT INTO user_profiles (user_id, full_name) VALUES ($1, $2)`,
            [created.id, displayName]
          );
          user = {
            id: created.id,
            email: sbRes.email,
            password_hash: null,
            supabase_user_id: sbRes.supabaseUserId,
            email_verified_at: sbRes.emailConfirmedAt,
            must_change_password: false,
            is_super_admin: false,
            is_active: true,
            totp_enabled: false,
            totp_secret: null,
            failed_login_attempts: 0,
            locked_until: null,
            full_name: displayName,
          };
        }
      }
    }

    if (!user) {
      const { rows } = await rawQuery<LocalUserRow>(
        `SELECT ${USER_SELECT_COLS}
         FROM users u
         LEFT JOIN user_profiles up ON up.user_id = u.id
         WHERE LOWER(u.email) = $1 LIMIT 1`,
        [email]
      );
      if (rows.length === 0) {
        if (sbEmailNotConfirmed) {
          throw new DomainError(
            'Please confirm your email via the Supabase verification link before signing in.',
            403,
            'EMAIL_NOT_CONFIRMED'
          );
        }
        throw new DomainError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
      }
      user = rows[0];
    }

    if (sbEmailNotConfirmed && !sbAuthenticated) {
      const canUseLocalAuth =
        Boolean(user.password_hash) &&
        (user.is_super_admin ||
          Boolean(user.email_verified_at) ||
          !user.supabase_user_id ||
          isSeededLocalEmail(email));
      if (!canUseLocalAuth) {
        throw new DomainError(
          'Please confirm your email via the Supabase verification link before signing in.',
          403,
          'EMAIL_NOT_CONFIRMED'
        );
      }
    }

    if (!user.is_active) {
      throw new DomainError('Account is disabled. Contact your administrator.', 403, 'ACCOUNT_DISABLED');
    }

    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      throw new DomainError('Too many failed login attempts. Try again in a few minutes.', 429, 'ACCOUNT_LOCKED');
    }

    if (!sbAuthenticated) {
      if (!user.password_hash || !(await verifyPassword(body.password, user.password_hash))) {
        const nextAttempts = user.failed_login_attempts + 1;
        const lockUntil = nextAttempts >= 5 ? new Date(Date.now() + 10 * 60 * 1000) : null;
        await rawQuery(
          `UPDATE users SET failed_login_attempts = $1, locked_until = $2 WHERE id = $3`,
          [nextAttempts, lockUntil, user.id]
        );
        await recordSecurityEvent({
          category: 'authentication',
          eventType: lockUntil ? 'auth.account_locked' : 'auth.login_failed',
          severity: lockUntil ? 'high' : 'medium',
          actorUserId: user.id,
          ipAddress: ip,
          source: '/api/auth/login',
          summary: lockUntil
            ? `Account ${user.email} locked after ${nextAttempts} failed login attempts`
            : `Failed password attempt #${nextAttempts} for ${user.email}`,
          metadata: { attempts: nextAttempts, locked: Boolean(lockUntil) },
        }).catch(() => {});
        throw new DomainError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
      }
    }

    let twoFaVerified = !user.totp_enabled;
    if (user.totp_enabled) {
      if (!body.totpCode) {
        return NextResponse.json(
          { requires2FA: true, message: 'Enter your 6-digit authenticator code' },
          { status: 200 }
        );
      }
      checkRateLimit(`login:2fa:${user.id}`, 6, 300_000, 'Too many 2FA attempts. Wait 5 minutes.');
      if (!user.totp_secret || !verifyTotpCode(user.totp_secret, body.totpCode)) {
        await recordSecurityEvent({
          category: 'authentication',
          eventType: 'auth.2fa_failed',
          severity: 'medium',
          actorUserId: user.id,
          ipAddress: ip,
          source: '/api/auth/login',
          summary: `Failed 2FA verification for ${user.email}`,
        }).catch(() => {});
        throw new DomainError('Invalid 2FA verification code', 401, 'INVALID_2FA');
      }
      twoFaVerified = true;
    }

    await rawQuery(
      `UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = NOW() WHERE id = $1`,
      [user.id]
    );

    const memberships = await withPublicContext(async (db) => {
      const res = await db.query<{
        restaurant_id: string;
        restaurant_slug: string;
        restaurant_name: string;
        role_code: string;
      }>(`SELECT restaurant_id, restaurant_slug, restaurant_name, role_code FROM get_user_memberships_for_auth($1)`, [user.id]);
      return res.rows;
    });

    const activeRestaurantId = memberships[0]?.restaurant_id ?? null;
    await createSession({
      userId: user.id,
      activeRestaurantId,
      twoFaVerified,
    });

    await logAuditStandalone({
      restaurantId: activeRestaurantId,
      actorUserId: user.id,
      actorRole: user.is_super_admin ? 'super_admin' : memberships[0]?.role_code ?? 'customer',
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
    });

    if (user.is_super_admin) {
      await recordSecurityEvent({
        category: 'privileged_access',
        eventType: 'auth.privileged_login',
        severity: 'low',
        actorUserId: user.id,
        ipAddress: ip,
        source: '/api/auth/login',
        summary: `Super Admin login: ${user.email}`,
        metadata: { twoFaVerified, authProvider: sbAuthenticated ? 'supabase' : 'local' },
      }).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      authProvider: sbAuthenticated ? 'supabase' : 'local',
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name ?? user.email,
        isSuperAdmin: user.is_super_admin,
        mustChangePassword: Boolean(user.must_change_password),
        memberships,
      },
    });
  } catch (err) {
    if (err instanceof DomainError && err.code === 'RATE_LIMITED') {
      await recordSecurityEvent({
        category: 'api_protection',
        eventType: 'api.rate_limited',
        severity: 'medium',
        ipAddress: getClientIp(req),
        source: '/api/auth/login',
        summary: `Login rate limit triggered from IP ${getClientIp(req)}`,
      }).catch(() => {});
    }
    return handleApiError(err);
  }
}
