import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureBootstrapped, rawQuery, withTenantContext, withPlatformContext } from '@/lib/db';
import { createSession, hashPassword } from '@/lib/auth/session';
import {
  isSupabaseAuthConfigured,
  resolveCallbackOrigin,
  supabaseSignUp,
} from '@/lib/auth/supabase';
import { handleApiError, DomainError } from '@/lib/api-helpers';
import { slugify, generateOpaqueToken, hmacSha256 } from '@/lib/utils';
import { writeAuditLog } from '@/lib/audit';
import { checkRateLimit, getClientIp, validatePasswordStrength } from '@/lib/security';
import { env } from '@/lib/env';
import { sendVerificationEmail } from '@/lib/email/mailer';

const RegisterSchema = z.object({
  mode: z.enum(['customer', 'restaurant', 'staff', 'kitchen', 'super_admin']),
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().min(6).max(24),
  password: z.string().min(8).max(128),
  restaurantName: z.string().min(2).max(120).optional(),
  restaurantSlug: z.string().min(1).max(120).optional(),
  staffRole: z.enum(['waiter', 'cashier', 'manager', 'kitchen']).optional(),
  inviteCode: z.string().max(128).optional(),
  city: z.string().max(80).optional(),
  address: z.string().max(240).optional(),
  planCode: z.enum(['starter', 'growth', 'pro']).optional().default('starter'),
});

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();

    const ip = getClientIp(req);
    checkRateLimit(`register:ip:${ip}`, 10, 3_600_000, 'Too many registration attempts. Try again in 1 hour.');

    const body = RegisterSchema.parse(await req.json());
    if (body.mode === 'staff' || body.mode === 'kitchen') {
      throw new DomainError(
        'Staff and Kitchen accounts cannot self-register. Ask your restaurant admin to configure your account and temporary password.',
        403,
        'STAFF_SELF_SIGNUP_DISABLED'
      );
    }
    const email = body.email.trim().toLowerCase();
    const phone = body.phone.trim();
    const fullName = body.fullName.trim();

    // Enforce strong password
    validatePasswordStrength(body.password);

    // Pre-validate mode-specific requirements BEFORE creating any Supabase user
    if (body.mode === 'restaurant' && !body.restaurantName?.trim()) {
      throw new DomainError('Restaurant name is required for restaurant onboarding', 400, 'RESTAURANT_NAME_REQUIRED');
    }

    let existingSuperAdminCount = 0;
    let hasValidInviteCode = false;
    if (body.mode === 'super_admin') {
      const { rows: saCountRows } = await rawQuery<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM users WHERE is_super_admin = TRUE`
      );
      existingSuperAdminCount = saCountRows[0]?.cnt ?? 0;

      const providedCode = body.inviteCode?.trim() ?? '';
      if (env.superAdminSignupCode.length >= 8 && providedCode.length > 0) {
        hasValidInviteCode = timingSafeMatch(providedCode, env.superAdminSignupCode);
      }
      if (providedCode.length > 0 && !hasValidInviteCode && existingSuperAdminCount > 0) {
        throw new DomainError('Invalid Super Admin access code.', 403, 'INVALID_INVITE_CODE');
      }
    }

    // Check existing local user
    const { rows: existingUsers } = await rawQuery<{
      id: string;
      email: string | null;
      phone: string | null;
      supabase_user_id: string | null;
    }>(
      `SELECT id, email, phone, supabase_user_id FROM users WHERE LOWER(email) = $1 OR phone = $2 LIMIT 1`,
      [email, phone]
    );

    if (existingUsers.length > 0) {
      throw new DomainError('An account with this email or phone already exists', 409, 'ACCOUNT_EXISTS');
    }

    // Register in Supabase Auth when configured
    const sbEnabled = isSupabaseAuthConfigured();
    let supabaseUserId: string | null = null;
    let supabaseHasSession = false;
    let supabaseEmailConfirmedAt: string | null = null;

    if (sbEnabled) {
      const callbackUrl = `${resolveCallbackOrigin(req)}/auth/callback`;
      const sbResult = await supabaseSignUp({
        email,
        password: body.password,
        fullName,
        phone,
        roleIntent: body.mode,
        emailRedirectTo: callbackUrl,
      });
      if (sbResult.status === 'exists') {
        throw new DomainError(
          'An account with this email already exists in Supabase Auth. Please sign in instead.',
          409,
          'ACCOUNT_EXISTS'
        );
      }
      if (sbResult.status === 'error') {
        throw new DomainError(sbResult.message, 400, 'SUPABASE_SIGNUP_FAILED');
      }
      supabaseUserId = sbResult.supabaseUserId;
      supabaseHasSession = sbResult.hasSession;
      supabaseEmailConfirmedAt = sbResult.emailConfirmedAt;
    }

    const authProvider = sbEnabled ? 'supabase' : 'local';
    const canIssueSession = !sbEnabled || supabaseHasSession;
    const passwordHash = await hashPassword(body.password);

    // Create new local public.users row linked to Supabase Auth
    const grantSuperAdmin =
      body.mode === 'super_admin' && (hasValidInviteCode || existingSuperAdminCount === 0);

    const { rows: [user] } = await rawQuery<{ id: string }>(
      `INSERT INTO users (email, phone, password_hash, supabase_user_id, email_verified_at, is_super_admin, is_active)
       VALUES ($1, $2, $3, $4, $5::timestamptz, $6, TRUE)
       RETURNING id`,
      [email, phone, passwordHash, supabaseUserId, supabaseEmailConfirmedAt, grantSuperAdmin]
    );
    await rawQuery(
      `INSERT INTO user_profiles (user_id, full_name) VALUES ($1, $2)`,
      [user.id, fullName]
    );

    // Send legacy local verification email only when Supabase Auth is not handling confirmation
    if (!sbEnabled) {
      try {
        const rawVerifyToken = generateOpaqueToken(32);
        const tokenHash = hmacSha256(env.authJwtSecret, rawVerifyToken);
        await rawQuery(
          `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
           VALUES ($1, $2, NOW() + INTERVAL '24 hours')`,
          [user.id, tokenHash]
        );
        const verifyUrl = `${resolveCallbackOrigin(req)}/verify-email?token=${rawVerifyToken}`;
        await sendVerificationEmail({ to: email, fullName, verifyUrl });
      } catch {
        // Verification email failure must not block registration
      }
    }

    if (body.mode === 'customer') {
      if (canIssueSession) {
        await createSession({ userId: user.id, twoFaVerified: true });
      }
      return NextResponse.json(
        {
          ok: true,
          mode: 'customer',
          userId: user.id,
          authProvider,
          requiresEmailConfirmation: !canIssueSession,
        },
        { status: 201 }
      );
    }

    if (body.mode === 'super_admin') {
      if (grantSuperAdmin) {
        if (canIssueSession) {
          await createSession({ userId: user.id, twoFaVerified: true });
        }
        return NextResponse.json(
          {
            ok: true,
            mode: 'super_admin',
            userId: user.id,
            pendingApproval: false,
            authProvider,
            requiresEmailConfirmation: !canIssueSession,
          },
          { status: 201 }
        );
      }
      return NextResponse.json(
        {
          ok: true,
          mode: 'super_admin',
          userId: user.id,
          pendingApproval: true,
          authProvider,
          requiresEmailConfirmation: !canIssueSession,
          message:
            'Account created with Supabase Auth. Ask an existing Super Admin to grant Super Admin access for this email before signing in.',
        },
        { status: 201 }
      );
    }

    // mode === 'restaurant'
    let baseSlug = slugify(body.restaurantName!) || 'restaurant';
    const { rows: slugExists } = await rawQuery<{ id: string }>(
      `SELECT id FROM restaurants WHERE slug = $1`,
      [baseSlug]
    );
    if (slugExists.length > 0) {
      baseSlug = `${baseSlug}-${Math.floor(1000 + Math.random() * 9000)}`;
    }

    const { rows: planVer } = await rawQuery<{ id: string }>(
      `SELECT pv.id FROM plan_versions pv
       JOIN subscription_plans sp ON sp.id = pv.plan_id
       WHERE sp.code = $1 AND pv.is_current = TRUE LIMIT 1`,
      [body.planCode]
    );
    const planVersionId = planVer[0]?.id;
    if (!planVersionId) throw new DomainError('Selected plan unavailable', 400, 'PLAN_UNAVAILABLE');

    const { rows: [rest] } = await rawQuery<{ id: string; slug: string }>(
      `INSERT INTO restaurants (
         slug, name, owner_user_id, email, phone, address, city, onboarding_status, operational_status
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending_verification', 'open')
       RETURNING id, slug`,
      [baseSlug, body.restaurantName!.trim(), user.id, email, phone, body.address ?? null, body.city ?? 'Dhaka']
    );

    await withTenantContext(rest.id, async (db) => {
      await db.query(`INSERT INTO restaurant_settings (restaurant_id) VALUES ($1)`, [rest.id]);
      await db.query(
        `INSERT INTO subscriptions (restaurant_id, plan_version_id, billing_cycle, status, trial_ends_at, current_period_end)
         VALUES ($1, $2, 'monthly', 'trial', NOW() + INTERVAL '14 days', NOW() + INTERVAL '14 days')`,
        [rest.id, planVersionId]
      );
      await db.query(
        `INSERT INTO restaurant_memberships (restaurant_id, user_id, role_code, status)
         VALUES ($1, $2, 'owner', 'active')`,
        [rest.id, user.id]
      );
      await db.query(
        `INSERT INTO kitchen_stations (restaurant_id, code, name) VALUES
         ($1, 'kitchen', 'Main Kitchen'), ($1, 'drinks', 'Beverage Bar')`,
        [rest.id]
      );
      await db.query(
        `INSERT INTO restaurant_branches (restaurant_id, code, name, address, city, phone, is_main, is_active)
         VALUES ($1, 'MAIN', $2, $3, $4, $5, TRUE, TRUE)`,
        [rest.id, `${(body.restaurantName ?? 'Restaurant').trim()} - Main Branch`, body.address ?? null, body.city ?? 'Dhaka', phone]
      );
    });

    await withPlatformContext(async (db) => {
      await writeAuditLog(db, {
        restaurantId: rest.id,
        actorUserId: user.id,
        actorRole: 'owner',
        action: 'restaurant.registered',
        entityType: 'restaurant',
        entityId: rest.id,
        afterData: { slug: rest.slug, name: body.restaurantName, planCode: body.planCode, authProvider },
      });
    });

    if (canIssueSession) {
      await createSession({ userId: user.id, activeRestaurantId: rest.id, twoFaVerified: true });
    }

    return NextResponse.json(
      {
        ok: true,
        mode: 'restaurant',
        restaurantId: rest.id,
        slug: rest.slug,
        onboardingStatus: 'pending_verification',
        authProvider,
        requiresEmailConfirmation: !canIssueSession,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
