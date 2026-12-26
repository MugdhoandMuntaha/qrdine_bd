import { NextResponse } from 'next/server';
import { isSupabaseAuthConfigured } from '@/lib/auth/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    supabaseAuthEnabled: isSupabaseAuthConfigured(),
  });
}
