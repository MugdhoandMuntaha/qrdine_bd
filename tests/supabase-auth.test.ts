import { describe, it, expect, beforeAll, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { ensureBootstrapped, rawQuery, withTenantContext } from '@/lib/db';
import * as supabaseAuth from '@/lib/auth/supabase';
import { isSupabaseAuthConfigured, resolveCallbackOrigin } from '@/lib/auth/supabase';

const cookieSetMock = vi.fn();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    set: cookieSetMock,
    get: () => undefined,
    delete: () => undefined,
  }),
  headers: async () =>
    new Headers({
      'x-forwarded-for': '127.0.0.1',
      'x-forwarded-proto': 'https',
      'user-agent': 'vitest',
    }),
}));

describe('Supabase Auth integration foundation', () => {
  let demoRestaurantId = '';

  beforeAll(async () => {
    await ensureBootstrapped();
    const { rows } = await rawQuery<{ id: string }>(
      `SELECT id FROM restaurants WHERE slug = 'demo-bistro' LIMIT 1`
    );
    demoRestaurantId = rows[0].id;
  });

  it('applies migration 0020_supabase_auth_link.sql with supabase_user_id column', async () => {
    const { rows } = await rawQuery<{ column_name: string }>(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_name = 'users' AND column_name = 'supabase_user_id'`
    );
    expect(rows.length).toBe(1);
  });

  it('disables live Supabase network auth calls inside test runner', () => {
    expect(isSupabaseAuthConfigured()).toBe(false);
  });

  it('resolves callback origin from origin, forwarded headers, and host', () => {
    const withOrigin = new NextRequest('http://localhost:3000/api/auth/register', {
      headers: { origin: 'https://qrdine-admin.vercel.app/' },
    });
    expect(resolveCallbackOrigin(withOrigin)).toBe('https://qrdine-admin.vercel.app');

    const withForwarded = new NextRequest('http://localhost:3000/api/auth/register', {
      headers: {
        'x-forwarded-host': 'qrdine-staff.vercel.app',
        'x-forwarded-proto': 'https',
      },
    });
    expect(resolveCallbackOrigin(withForwarded)).toBe('https://qrdine-staff.vercel.app');

    const withLocalHost = new NextRequest('http://localhost:3001/api/auth/register', {
      headers: { host: 'localhost:3001' },
    });
    expect(resolveCallbackOrigin(withLocalHost)).toBe('http://localhost:3001');
  });

  it('supports invited staff membership pending-approval and activation workflow', async () => {
    const email = `sb-staff-${Date.now()}@example.com`;
    const phone = `018${Math.floor(10000000 + Math.random() * 89999999)}`;
    const fakeSupabaseId = '11111111-2222-3333-4444-' + String(Date.now()).slice(-12).padStart(12, '0');

    const { rows: [user] } = await rawQuery<{ id: string }>(
      `INSERT INTO users (email, phone, supabase_user_id, is_active)
       VALUES ($1, $2, $3, TRUE)
       RETURNING id`,
      [email, phone, fakeSupabaseId]
    );
    await rawQuery(`INSERT INTO user_profiles (user_id, full_name) VALUES ($1, 'Supabase Staff Test')`, [user.id]);

    let membershipId = '';
    await withTenantContext(demoRestaurantId, async (db) => {
      const { rows: [mem] } = await db.query<{ id: string; status: string }>(
        `INSERT INTO restaurant_memberships (restaurant_id, user_id, role_code, status)
         VALUES ($1, $2, 'waiter', 'invited')
         RETURNING id, status`,
        [demoRestaurantId, user.id]
      );
      membershipId = mem.id;
      expect(mem.status).toBe('invited');

      const { rows: [activated] } = await db.query<{ status: string }>(
        `UPDATE restaurant_memberships SET status = 'active' WHERE id = $1 RETURNING status`,
        [membershipId]
      );
      expect(activated.status).toBe('active');
    });

    // Clean up test rows
    await withTenantContext(demoRestaurantId, async (db) => {
      await db.query(`DELETE FROM restaurant_memberships WHERE id = $1`, [membershipId]);
    });
    await rawQuery(`DELETE FROM users WHERE id = $1`, [user.id]);
  });

  it('allows seeded super admin login when Supabase returns email_not_confirmed and rejects wrong password', async () => {
    const { POST: loginPost } = await import('../apps/api/src/app/api/auth/login/route');
    const cfgSpy = vi.spyOn(supabaseAuth, 'isSupabaseAuthConfigured').mockReturnValue(true);
    const signInSpy = vi
      .spyOn(supabaseAuth, 'supabaseSignInWithPassword')
      .mockResolvedValue({ status: 'email_not_confirmed' });

    try {
      cookieSetMock.mockClear();

      const badReq = new NextRequest('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '127.0.0.10' },
        body: JSON.stringify({ email: 'admin@qrdine.app', password: 'WrongPassword@1' }),
      });
      const badRes = await loginPost(badReq);
      expect(badRes.status).toBe(401);

      const okReq = new NextRequest('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '127.0.0.11' },
        body: JSON.stringify({ email: 'admin@qrdine.app', password: 'Admin@123456' }),
      });
      const okRes = await loginPost(okReq);
      expect(okRes.status).toBe(200);
      const data = await okRes.json();
      expect(data.ok).toBe(true);
      expect(data.user?.isSuperAdmin).toBe(true);
      expect(cookieSetMock).toHaveBeenCalledTimes(1);
      expect(cookieSetMock.mock.calls[0][0]).toBe('qrdine_session');
    } finally {
      cfgSpy.mockRestore();
      signInSpy.mockRestore();
    }
  });
});
