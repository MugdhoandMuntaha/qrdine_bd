import { cookies, headers } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import * as OTPAuth from 'otpauth';
import crypto from 'crypto';
import { env } from '@/lib/env';
import { rawQuery, withPublicContext } from '@/lib/db';
import { ROLE_PERMISSION_MATRIX } from '@/lib/db/seed';
import { generateOpaqueToken } from '@/lib/utils';

export const SESSION_COOKIE_NAME = 'qrdine_session';
export const GUEST_COOKIE_NAME = 'qrdine_guest';

const AUTH_CACHE_TTL_MS = 15_000;

interface CachedAuthEntry {
  ctx: AuthContext;
  overridesByRestaurant: Record<string, Record<string, boolean>>;
  expiresAtMs: number;
}

declare global {
  var __qrdineAuthCache: Map<string, CachedAuthEntry> | undefined;
}

function getAuthCache(): Map<string, CachedAuthEntry> {
  if (!global.__qrdineAuthCache) {
    global.__qrdineAuthCache = new Map<string, CachedAuthEntry>();
  }
  return global.__qrdineAuthCache;
}

export function invalidateAuthCacheByJti(jti: string): void {
  global.__qrdineAuthCache?.delete(jti);
}

const jwtSecretKey = () => new TextEncoder().encode(env.authJwtSecret);

export interface AuthContext {
  userId: string;
  email: string | null;
  fullName: string;
  isSuperAdmin: boolean;
  sessionId: string;
  tokenJti: string;
  activeRestaurantId: string | null;
  totpEnabled: boolean;
  twoFaVerified: boolean;
  stepUpVerifiedAt: string | null;
  memberships: Array<{
    restaurantId: string;
    restaurantSlug: string;
    restaurantName: string;
    onboardingStatus: string;
    roleCode: string;
  }>;
}

export interface TenantAuthContext extends AuthContext {
  restaurantId: string;
  restaurantSlug: string;
  restaurantName: string;
  onboardingStatus: string;
  roleCode: string;
  permissions: Set<string>;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function generateTotpSetup(email: string) {
  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer: 'QR Dine',
    label: email,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  });
  const recoveryCodes = Array.from({ length: 6 }, () =>
    crypto.randomBytes(4).toString('hex').toUpperCase()
  );
  return {
    secretBase32: secret.base32,
    otpauthUri: totp.toString(),
    recoveryCodes,
  };
}

export function verifyTotpCode(secretBase32: string, code: string): boolean {
  const totp = new OTPAuth.TOTP({
    issuer: 'QR Dine',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });
  const delta = totp.validate({ token: code.replace(/\s+/g, ''), window: 1 });
  return delta !== null;
}

export async function createSession(params: {
  userId: string;
  activeRestaurantId?: string | null;
  twoFaVerified?: boolean;
  ttlHours?: number;
}): Promise<{ jwt: string; jti: string; expiresAt: Date }> {
  const jti = generateOpaqueToken(24);
  const ttlHours = params.ttlHours ?? 24 * 7;
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
  const hdrs = await headers();
  const ip = hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() ?? hdrs.get('x-real-ip') ?? 'unknown';
  const ua = (hdrs.get('user-agent') ?? 'unknown').slice(0, 240);

  await rawQuery(
    `INSERT INTO user_sessions (user_id, token_jti, active_restaurant_id, ip_address, user_agent, two_fa_verified, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [params.userId, jti, params.activeRestaurantId ?? null, ip, ua, params.twoFaVerified ?? false, expiresAt]
  );

  const jwt = await new SignJWT({ sub: params.userId, jti })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(jwtSecretKey());

  const forwardedProto = hdrs.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const isHttps = forwardedProto ? forwardedProto === 'https' : env.appUrl.startsWith('https://');
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, jwt, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production' && isHttps,
    path: '/',
    expires: expiresAt,
  });

  return { jwt, jti, expiresAt };
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    try {
      const { payload } = await jwtVerify(token, jwtSecretKey());
      if (payload.jti && typeof payload.jti === 'string') {
        invalidateAuthCacheByJti(payload.jti);
        await rawQuery(`UPDATE user_sessions SET revoked_at = NOW() WHERE token_jti = $1`, [payload.jti]);
      }
    } catch {
      // ignore invalid token
    }
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

async function loadAuthEntry(jti: string): Promise<CachedAuthEntry | null> {
  const cache = getAuthCache();
  const cached = cache.get(jti);
  if (cached && cached.expiresAtMs > Date.now()) {
    return cached;
  }

  // Single-query lookup for session, user profile, active memberships, and permission overrides
  const { rows } = await rawQuery<{
    user_id: string;
    email: string | null;
    full_name: string | null;
    is_super_admin: boolean;
    is_active: boolean;
    totp_enabled: boolean;
    session_id: string;
    active_restaurant_id: string | null;
    two_fa_verified: boolean;
    step_up_verified_at: string | null;
    memberships_json: Array<{
      restaurant_id: string;
      restaurant_slug: string;
      restaurant_name: string;
      onboarding_status: string;
      role_code: string;
      permission_overrides: Record<string, boolean> | null;
    }> | null;
  }>(
    `SELECT
       u.id AS user_id, u.email, up.full_name, u.is_super_admin, u.is_active, u.totp_enabled,
       s.id AS session_id, s.active_restaurant_id, s.two_fa_verified, s.step_up_verified_at,
       (
         SELECT COALESCE(json_agg(json_build_object(
           'restaurant_id', r.id,
           'restaurant_slug', r.slug,
           'restaurant_name', r.name,
           'onboarding_status', r.onboarding_status,
           'role_code', m.role_code,
           'permission_overrides', m.permission_overrides
         )), '[]'::json)
         FROM restaurant_memberships m
         JOIN restaurants r ON r.id = m.restaurant_id
         WHERE m.user_id = u.id AND m.status = 'active'
       ) AS memberships_json
     FROM user_sessions s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     WHERE s.token_jti = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW() AND u.is_active = TRUE
     LIMIT 1`,
    [jti]
  );

  if (rows.length === 0) {
    cache.delete(jti);
    return null;
  }

  const row = rows[0];
  const rawMemberships = Array.isArray(row.memberships_json) ? row.memberships_json : [];
  const overridesByRestaurant: Record<string, Record<string, boolean>> = {};
  const memberships = rawMemberships.map((m) => {
    overridesByRestaurant[m.restaurant_id] = m.permission_overrides ?? {};
    return {
      restaurantId: m.restaurant_id,
      restaurantSlug: m.restaurant_slug,
      restaurantName: m.restaurant_name,
      onboardingStatus: m.onboarding_status,
      roleCode: m.role_code,
    };
  });

  const activeRestaurantId =
    row.active_restaurant_id && memberships.some((m) => m.restaurantId === row.active_restaurant_id)
      ? row.active_restaurant_id
      : memberships[0]?.restaurantId ?? null;

  const entry: CachedAuthEntry = {
    ctx: {
      userId: row.user_id,
      email: row.email,
      fullName: row.full_name ?? row.email ?? 'User',
      isSuperAdmin: row.is_super_admin,
      sessionId: row.session_id,
      tokenJti: jti,
      activeRestaurantId,
      totpEnabled: row.totp_enabled,
      twoFaVerified: row.two_fa_verified,
      stepUpVerifiedAt: row.step_up_verified_at,
      memberships,
    },
    overridesByRestaurant,
    expiresAtMs: Date.now() + AUTH_CACHE_TTL_MS,
  };

  if (cache.size > 500) cache.clear();
  cache.set(jti, entry);
  return entry;
}

export async function getAuthContext(): Promise<AuthContext | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, jwtSecretKey());
    const userId = payload.sub;
    const jti = payload.jti;
    if (!userId || !jti || typeof jti !== 'string') return null;

    const entry = await loadAuthEntry(jti);
    return entry ? entry.ctx : null;
  } catch {
    return null;
  }
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export async function requireAuth(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) throw new AuthError('Authentication required', 401);
  if (ctx.totpEnabled && !ctx.twoFaVerified) {
    throw new AuthError('2FA verification required', 403);
  }
  return ctx;
}

export async function requireSuperAdmin(): Promise<AuthContext> {
  const ctx = await requireAuth();
  if (!ctx.isSuperAdmin) {
    try {
      const { recordSecurityEvent } = await import('@/lib/security-center');
      const hdrs = await headers();
      const ip = hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() ?? hdrs.get('x-real-ip') ?? 'unknown';
      await recordSecurityEvent({
        category: 'api_protection',
        eventType: 'api.unauthorized_privileged_access',
        severity: 'high',
        actorUserId: ctx.userId,
        restaurantId: ctx.activeRestaurantId,
        ipAddress: ip,
        source: 'requireSuperAdmin',
        summary: `Non-Super Admin user ${ctx.email ?? ctx.userId} attempted privileged access`,
      });
    } catch {
      // Never mask the 403 AuthError
    }
    throw new AuthError('Super Admin permission required', 403);
  }
  return ctx;
}

export function resolveEffectivePermissions(
  roleCode: string,
  overrides: Record<string, boolean> = {}
): Set<string> {
  const base = new Set(ROLE_PERMISSION_MATRIX[roleCode] ?? []);
  for (const [perm, allowed] of Object.entries(overrides)) {
    if (allowed) base.add(perm);
    else base.delete(perm);
  }
  return base;
}

export async function requireTenantAuth(
  requiredPermissions: string[] = [],
  explicitRestaurantId?: string | null
): Promise<TenantAuthContext> {
  const ctx = await requireAuth();
  const targetRestId = explicitRestaurantId ?? ctx.activeRestaurantId;
  if (!targetRestId) {
    throw new AuthError('No restaurant workspace selected', 403);
  }
  const membership = ctx.memberships.find((m) => m.restaurantId === targetRestId);
  if (!membership) {
    throw new AuthError('Forbidden: not a member of this restaurant', 403);
  }
  if (membership.onboardingStatus === 'suspended' || membership.onboardingStatus === 'rejected') {
    throw new AuthError(
      `Restaurant workspace is ${membership.onboardingStatus}. Please contact platform support.`,
      403
    );
  }

  const cachedEntry = getAuthCache().get(ctx.tokenJti);
  const overrides = cachedEntry?.overridesByRestaurant[targetRestId];
  let resolvedOverrides: Record<string, boolean>;
  if (overrides !== undefined) {
    resolvedOverrides = overrides;
  } else {
    const { rows: overrideRows } = await rawQuery<{ permission_overrides: Record<string, boolean> | null }>(
      `SELECT permission_overrides FROM restaurant_memberships WHERE restaurant_id = $1 AND user_id = $2 AND status = 'active' LIMIT 1`,
      [targetRestId, ctx.userId]
    );
    if (overrideRows.length === 0) {
      throw new AuthError('Membership disabled or missing', 403);
    }
    resolvedOverrides = overrideRows[0].permission_overrides ?? {};
  }

  const perms = resolveEffectivePermissions(membership.roleCode, resolvedOverrides);

  for (const reqPerm of requiredPermissions) {
    if (!perms.has(reqPerm)) {
      throw new AuthError(`Missing permission: ${reqPerm}`, 403);
    }
  }

  return {
    ...ctx,
    restaurantId: membership.restaurantId,
    restaurantSlug: membership.restaurantSlug,
    restaurantName: membership.restaurantName,
    onboardingStatus: membership.onboardingStatus,
    roleCode: membership.roleCode,
    permissions: perms,
  };
}
