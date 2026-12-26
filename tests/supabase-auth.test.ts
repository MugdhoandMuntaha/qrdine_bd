import { describe, it, expect, beforeAll } from 'vitest';
import { NextRequest } from 'next/server';
import { ensureBootstrapped, rawQuery, withTenantContext } from '@/lib/db';
import { isSupabaseAuthConfigured, resolveCallbackOrigin } from '@/lib/auth/supabase';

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
});
