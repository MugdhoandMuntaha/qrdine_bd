import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureBootstrapped, rawQuery } from '@/lib/db';
import { hashPassword, requireAuth, verifyPassword } from '@/lib/auth/session';
import { handleApiError, DomainError } from '@/lib/api-helpers';
import { logAuditStandalone } from '@/lib/audit';
import { checkRateLimit, validatePasswordStrength } from '@/lib/security';

const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(6).max(128),
  newPassword: z.string().min(8).max(128),
});

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const ctx = await requireAuth();
    checkRateLimit(
      `change-pwd:${ctx.userId}`,
      10,
      300_000,
      'Too many password change attempts. Wait a few minutes and try again.'
    );

    const body = ChangePasswordSchema.parse(await req.json());
    validatePasswordStrength(body.newPassword);

    if (body.newPassword === body.currentPassword) {
      throw new DomainError(
        'New password must be different from your current password.',
        400,
        'SAME_PASSWORD'
      );
    }

    const { rows } = await rawQuery<{ password_hash: string | null }>(
      `SELECT password_hash FROM users WHERE id = $1 LIMIT 1`,
      [ctx.userId]
    );
    const currentHash = rows[0]?.password_hash ?? null;
    if (!currentHash || !(await verifyPassword(body.currentPassword, currentHash))) {
      throw new DomainError('Current password is incorrect.', 401, 'INVALID_CURRENT_PASSWORD');
    }

    const newHash = await hashPassword(body.newPassword);
    await rawQuery(
      `UPDATE users
       SET password_hash = $1,
           must_change_password = FALSE,
           updated_at = NOW()
       WHERE id = $2`,
      [newHash, ctx.userId]
    );

    // Keep the current session alive, revoke other active sessions for safety
    await rawQuery(
      `UPDATE user_sessions
       SET revoked_at = NOW()
       WHERE user_id = $1 AND id != $2 AND revoked_at IS NULL`,
      [ctx.userId, ctx.sessionId]
    );

    await logAuditStandalone({
      restaurantId: ctx.activeRestaurantId,
      actorUserId: ctx.userId,
      actorRole: ctx.isSuperAdmin ? 'super_admin' : ctx.memberships[0]?.roleCode ?? 'staff',
      action: 'auth.password_changed',
      entityType: 'user',
      entityId: ctx.userId,
    });

    return NextResponse.json({ ok: true, mustChangePassword: false });
  } catch (err) {
    return handleApiError(err);
  }
}
