import { describe, it, expect, beforeAll, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { ensureBootstrapped, rawQuery, withTenantContext } from '@/lib/db';
import { createSession, hashPassword, verifyPassword } from '@/lib/auth/session';

const cookieStore = new Map<string, string>();

vi.mock('next/headers', () => ({
  cookies: async () => ({
    set: (name: string, value: string) => {
      cookieStore.set(name, value);
    },
    get: (name: string) => {
      const value = cookieStore.get(name);
      return value ? { name, value } : undefined;
    },
    delete: (name: string) => {
      cookieStore.delete(name);
    },
  }),
  headers: async () =>
    new Headers({
      'x-forwarded-for': '127.0.0.42',
      'x-forwarded-proto': 'https',
      'user-agent': 'vitest-staff-managed-auth',
    }),
}));

describe('Admin-managed staff/KDS auth & temporary password change', () => {
  let demoRestaurantId = '';

  beforeAll(async () => {
    await ensureBootstrapped();
    const { rows } = await rawQuery<{ id: string }>(
      `SELECT id FROM restaurants WHERE slug = 'demo-bistro' LIMIT 1`
    );
    demoRestaurantId = rows[0].id;
  });

  it('applies migration 0024_staff_temp_password.sql with users.must_change_password', async () => {
    const { rows } = await rawQuery<{ column_name: string }>(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_name = 'users' AND column_name = 'must_change_password'`
    );
    expect(rows.length).toBe(1);
  });

  it('blocks self-signup for staff and kitchen modes in POST /api/auth/register', async () => {
    const { POST: registerPost } = await import('../apps/api/src/app/api/auth/register/route');

    for (const mode of ['staff', 'kitchen'] as const) {
      const req = new NextRequest('http://localhost:3000/api/auth/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '127.0.0.43' },
        body: JSON.stringify({
          mode,
          fullName: 'Blocked Self Signup',
          email: `blocked-${mode}-${Date.now()}@example.com`,
          phone: `017${Math.floor(10000000 + Math.random() * 89999999)}`,
          password: 'Password123',
          restaurantSlug: 'demo-bistro',
        }),
      });
      const res = await registerPost(req);
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.code).toBe('STAFF_SELF_SIGNUP_DISABLED');
    }
  });

  it('lets an admin-provisioned waiter change their temporary password and clears must_change_password', async () => {
    const { POST: changePasswordPost } = await import('../apps/api/src/app/api/auth/change-password/route');
    const email = `waiter-temp-${Date.now()}@example.com`;
    const phone = `019${Math.floor(10000000 + Math.random() * 89999999)}`;
    const tempPass = 'TempPass123';
    const nextPass = 'MyOwnPass456';

    let userId = '';
    let membershipId = '';
    try {
      const tempHash = await hashPassword(tempPass);
      const { rows: [nu] } = await rawQuery<{ id: string }>(
        `INSERT INTO users (email, phone, password_hash, email_verified_at, must_change_password, is_active)
         VALUES ($1, $2, $3, NOW(), TRUE, TRUE)
         RETURNING id`,
        [email, phone, tempHash]
      );
      userId = nu.id;

      await rawQuery(`INSERT INTO user_profiles (user_id, full_name) VALUES ($1, 'Waiter Temp Test')`, [userId]);
      await withTenantContext(demoRestaurantId, async (db) => {
        const { rows: [mem] } = await db.query<{ id: string }>(
          `INSERT INTO restaurant_memberships (restaurant_id, user_id, role_code, status)
           VALUES ($1, $2, 'waiter', 'active')
           RETURNING id`,
          [demoRestaurantId, userId]
        );
        membershipId = mem.id;
      });

      cookieStore.clear();
      await createSession({
        userId,
        activeRestaurantId: demoRestaurantId,
        twoFaVerified: true,
      });

      // 1. Reject wrong current password
      const wrongRes = await changePasswordPost(
        new NextRequest('http://localhost:3000/api/auth/change-password', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ currentPassword: 'WrongPassword1', newPassword: nextPass }),
        })
      );
      expect(wrongRes.status).toBe(401);
      const wrongBody = await wrongRes.json();
      expect(wrongBody.code).toBe('INVALID_CURRENT_PASSWORD');

      // 2. Reject same password
      const sameRes = await changePasswordPost(
        new NextRequest('http://localhost:3000/api/auth/change-password', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ currentPassword: tempPass, newPassword: tempPass }),
        })
      );
      expect(sameRes.status).toBe(400);
      const sameBody = await sameRes.json();
      expect(sameBody.code).toBe('SAME_PASSWORD');

      // 3. Accept valid new password and clear must_change_password
      const okRes = await changePasswordPost(
        new NextRequest('http://localhost:3000/api/auth/change-password', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ currentPassword: tempPass, newPassword: nextPass }),
        })
      );
      expect(okRes.status).toBe(200);
      const okBody = await okRes.json();
      expect(okBody.ok).toBe(true);
      expect(okBody.mustChangePassword).toBe(false);

      const { rows: [updated] } = await rawQuery<{
        password_hash: string;
        must_change_password: boolean;
      }>(`SELECT password_hash, must_change_password FROM users WHERE id = $1`, [userId]);
      expect(updated.must_change_password).toBe(false);
      expect(await verifyPassword(nextPass, updated.password_hash)).toBe(true);
      expect(await verifyPassword(tempPass, updated.password_hash)).toBe(false);
    } finally {
      cookieStore.clear();
      if (membershipId) {
        await withTenantContext(demoRestaurantId, async (db) => {
          await db.query(`DELETE FROM restaurant_memberships WHERE id = $1`, [membershipId]);
        });
      }
      if (userId) {
        await rawQuery(`DELETE FROM user_sessions WHERE user_id = $1`, [userId]);
        await rawQuery(`DELETE FROM users WHERE id = $1`, [userId]);
      }
    }
  });
});
