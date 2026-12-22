import { NextResponse } from 'next/server';
import { ensureBootstrapped, rawQuery } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await ensureBootstrapped();
    const { rows } = await rawQuery<{
      id: string;
      slug: string;
      name: string;
      city: string | null;
      operational_status: string;
      onboarding_status: string;
    }>(
      `SELECT id, slug, name, city, operational_status, onboarding_status
       FROM restaurants
       WHERE onboarding_status = 'approved'
       ORDER BY created_at ASC
       LIMIT 6`
    );
    return NextResponse.json({ restaurants: rows });
  } catch (err) {
    console.error('[GET /api/public/restaurants]', err);
    return NextResponse.json({ restaurants: [] }, { status: 500 });
  }
}
