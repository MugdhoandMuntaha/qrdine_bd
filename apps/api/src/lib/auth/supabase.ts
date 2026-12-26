import { createClient, type EmailOtpType } from '@supabase/supabase-js';
import type { NextRequest } from 'next/server';
import { env } from '@/lib/env';
import { DomainError } from '@/lib/api-helpers';

export function isSupabaseAuthConfigured(): boolean {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') {
    return false;
  }
  return Boolean(env.supabase.url && env.supabase.publishableKey);
}

export function createSupabaseAuthClient() {
  if (!env.supabase.url || !env.supabase.publishableKey) {
    throw new DomainError(
      'Supabase Auth is not configured on this server.',
      503,
      'SUPABASE_AUTH_UNAVAILABLE'
    );
  }
  return createClient(env.supabase.url, env.supabase.publishableKey, {
    auth: {
      flowType: 'implicit',
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function resolveCallbackOrigin(req: NextRequest): string {
  const originHeader = req.headers.get('origin')?.trim();
  if (originHeader) {
    try {
      const parsed = new URL(originHeader);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin.replace(/\/+$/, '');
      }
    } catch {
      // fall through
    }
  }

  const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  if (forwardedHost) {
    const proto = forwardedProto === 'http' ? 'http' : 'https';
    return `${proto}://${forwardedHost}`.replace(/\/+$/, '');
  }

  const host = req.headers.get('host')?.trim();
  if (host) {
    const isLocal =
      host.startsWith('localhost') ||
      host.startsWith('127.0.0.1') ||
      /^192\.168\./.test(host) ||
      /^10\./.test(host);
    const proto = isLocal ? 'http' : 'https';
    return `${proto}://${host}`.replace(/\/+$/, '');
  }

  return (env.appUrl || 'http://localhost:3001').replace(/\/+$/, '');
}

export type SupabaseSignUpResult =
  | {
      status: 'ok';
      supabaseUserId: string;
      hasSession: boolean;
      emailConfirmedAt: string | null;
    }
  | {
      status: 'exists';
    }
  | {
      status: 'error';
      message: string;
    };

export async function supabaseSignUp(params: {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  roleIntent?: string;
  emailRedirectTo?: string;
}): Promise<SupabaseSignUpResult> {
  try {
    const supabase = createSupabaseAuthClient();
    const { data, error } = await supabase.auth.signUp({
      email: params.email,
      password: params.password,
      options: {
        emailRedirectTo: params.emailRedirectTo,
        data: {
          full_name: params.fullName,
          phone: params.phone ?? undefined,
          role_intent: params.roleIntent ?? 'customer',
        },
      },
    });

    if (error) {
      const msg = error.message || 'Supabase sign up failed';
      if (/already\s+(registered|exists)/i.test(msg)) {
        return { status: 'exists' };
      }
      return { status: 'error', message: msg };
    }

    const user = data.user;
    if (!user) {
      return { status: 'error', message: 'Supabase did not return a user record.' };
    }

    // Supabase returns a fake user with empty identities when email already exists and confirmation is enabled
    if (Array.isArray(user.identities) && user.identities.length === 0) {
      return { status: 'exists' };
    }

    return {
      status: 'ok',
      supabaseUserId: user.id,
      hasSession: Boolean(data.session),
      emailConfirmedAt: user.email_confirmed_at ?? null,
    };
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Supabase sign up failed',
    };
  }
}

export type SupabaseSignInResult =
  | {
      status: 'ok';
      supabaseUserId: string;
      email: string;
      fullName: string | null;
      emailConfirmedAt: string | null;
    }
  | { status: 'email_not_confirmed' }
  | { status: 'invalid_credentials' }
  | { status: 'error'; message: string };

export async function supabaseSignInWithPassword(
  email: string,
  password: string
): Promise<SupabaseSignInResult> {
  try {
    const supabase = createSupabaseAuthClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      const msg = error.message || '';
      if (/email not confirmed/i.test(msg)) {
        return { status: 'email_not_confirmed' };
      }
      if (/invalid login credentials|invalid credentials/i.test(msg)) {
        return { status: 'invalid_credentials' };
      }
      return { status: 'error', message: msg || 'Supabase sign in failed' };
    }

    if (!data.user || !data.user.email) {
      return { status: 'error', message: 'Supabase did not return a valid user.' };
    }

    const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
    const fullName =
      typeof meta.full_name === 'string' && meta.full_name.trim()
        ? meta.full_name.trim()
        : typeof meta.name === 'string' && meta.name.trim()
          ? meta.name.trim()
          : null;

    return {
      status: 'ok',
      supabaseUserId: data.user.id,
      email: data.user.email.toLowerCase(),
      fullName,
      emailConfirmedAt: data.user.email_confirmed_at ?? null,
    };
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Supabase sign in failed',
    };
  }
}

export async function supabaseSendMagicLink(
  email: string,
  emailRedirectTo: string
): Promise<void> {
  const supabase = createSupabaseAuthClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo,
      shouldCreateUser: true,
    },
  });
  if (error) {
    throw new DomainError(error.message || 'Could not send sign-in link.', 400, 'SUPABASE_OTP_FAILED');
  }
}

export async function supabaseResendSignupEmail(
  email: string,
  emailRedirectTo: string
): Promise<void> {
  const supabase = createSupabaseAuthClient();
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: {
      emailRedirectTo,
    },
  });
  if (error) {
    throw new DomainError(
      error.message || 'Could not resend confirmation email.',
      400,
      'SUPABASE_RESEND_FAILED'
    );
  }
}

export interface VerifiedSupabaseUser {
  supabaseUserId: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  emailConfirmedAt: string | null;
}

export async function supabaseVerifyCallback(params: {
  accessToken?: string;
  tokenHash?: string;
  type?: 'signup' | 'magiclink' | 'recovery' | 'email';
}): Promise<VerifiedSupabaseUser> {
  const supabase = createSupabaseAuthClient();

  let user = null;
  if (params.accessToken) {
    const { data, error } = await supabase.auth.getUser(params.accessToken);
    if (error || !data.user) {
      throw new DomainError(
        error?.message || 'Invalid or expired Supabase session token.',
        401,
        'SUPABASE_TOKEN_INVALID'
      );
    }
    user = data.user;
  } else if (params.tokenHash && params.type) {
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: params.tokenHash,
      type: params.type as EmailOtpType,
    });
    if (error || !data.user) {
      throw new DomainError(
        error?.message || 'Invalid or expired Supabase verification link.',
        401,
        'SUPABASE_OTP_INVALID'
      );
    }
    user = data.user;
  } else {
    throw new DomainError('Missing Supabase verification token.', 400, 'MISSING_SUPABASE_TOKEN');
  }

  if (!user.email) {
    throw new DomainError('Supabase user account has no email address.', 400, 'SUPABASE_NO_EMAIL');
  }

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const fullName =
    typeof meta.full_name === 'string' && meta.full_name.trim()
      ? meta.full_name.trim()
      : typeof meta.name === 'string' && meta.name.trim()
        ? meta.name.trim()
        : null;
  const phone =
    (typeof meta.phone === 'string' && meta.phone.trim() ? meta.phone.trim() : null) ??
    (user.phone?.trim() || null);

  return {
    supabaseUserId: user.id,
    email: user.email.toLowerCase(),
    fullName,
    phone,
    emailConfirmedAt: user.email_confirmed_at ?? null,
  };
}

export async function supabaseSendPasswordReset(
  email: string,
  redirectTo: string
): Promise<void> {
  const supabase = createSupabaseAuthClient();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo });
}
