import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  isSupabaseAuthConfigured,
  resolveCallbackOrigin,
  supabaseSendMagicLink,
} from '@/lib/auth/supabase';
import { handleApiError, DomainError } from '@/lib/api-helpers';
import { checkRateLimit, getClientIp } from '@/lib/security';

const MagicLinkSchema = z.object({
  email: z.string().email(),
  nextPath: z.string().max(240).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    checkRateLimit(`magiclink:ip:${ip}`, 8, 600_000, 'Too many sign-in link requests. Try again in a few minutes.');

    const body = MagicLinkSchema.parse(await req.json());
    const email = body.email.trim().toLowerCase();

    checkRateLimit(`magiclink:email:${email}`, 4, 600_000, 'Please wait a few minutes before requesting another link.');

    if (!isSupabaseAuthConfigured()) {
      throw new DomainError(
        'Supabase Auth is not configured on this server.',
        503,
        'SUPABASE_AUTH_UNAVAILABLE'
      );
    }

    const origin = resolveCallbackOrigin(req);
    const safeNext =
      body.nextPath && body.nextPath.startsWith('/') && !body.nextPath.startsWith('//')
        ? `?next=${encodeURIComponent(body.nextPath)}`
        : '';
    const callbackUrl = `${origin}/auth/callback${safeNext}`;

    await supabaseSendMagicLink(email, callbackUrl);

    return NextResponse.json({
      ok: true,
      message: 'Check your email for your Supabase sign-in link.',
    });
  } catch (err) {
    return handleApiError(err);
  }
}
