import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  isSupabaseAuthConfigured,
  resolveCallbackOrigin,
  supabaseResendSignupEmail,
} from '@/lib/auth/supabase';
import { handleApiError, DomainError } from '@/lib/api-helpers';
import { checkRateLimit, getClientIp } from '@/lib/security';

const ResendSchema = z.object({
  email: z.string().email(),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    checkRateLimit(`resend_sb:ip:${ip}`, 8, 600_000, 'Too many resend requests. Try again in a few minutes.');

    const body = ResendSchema.parse(await req.json());
    const email = body.email.trim().toLowerCase();

    checkRateLimit(`resend_sb:email:${email}`, 4, 600_000, 'Please wait a few minutes before resending again.');

    if (!isSupabaseAuthConfigured()) {
      throw new DomainError(
        'Supabase Auth is not configured on this server.',
        503,
        'SUPABASE_AUTH_UNAVAILABLE'
      );
    }

    const callbackUrl = `${resolveCallbackOrigin(req)}/auth/callback`;
    await supabaseResendSignupEmail(email, callbackUrl);

    return NextResponse.json({
      ok: true,
      message: 'Supabase confirmation email resent.',
    });
  } catch (err) {
    return handleApiError(err);
  }
}
