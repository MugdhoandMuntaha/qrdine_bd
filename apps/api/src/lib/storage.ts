import { createClient } from '@supabase/supabase-js';
import { env } from '@/lib/env';
import { DomainError } from '@/lib/api-helpers';

export const ALLOWED_IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB

export interface DetectedImageType {
  ext: 'png' | 'jpg' | 'webp';
  mime: (typeof ALLOWED_IMAGE_MIME_TYPES)[number];
}

export function detectImageType(buf: Buffer): DetectedImageType | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

export function isSupabaseStorageConfigured(): boolean {
  return Boolean(env.supabase.url && env.supabase.serviceRoleKey);
}

function createSupabaseAdminStorageClient() {
  const { url, serviceRoleKey } = env.supabase;
  if (!url || !serviceRoleKey) {
    throw new DomainError(
      'Image storage is not configured (set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY).',
      503,
      'STORAGE_UNCONFIGURED'
    );
  }
  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export async function uploadImageToSupabaseBucket(params: {
  objectPath: string;
  buffer: Buffer;
  contentType: string;
  upsert?: boolean;
}): Promise<{ publicUrl: string; bucket: string; objectPath: string }> {
  const bucket = env.supabase.imageBucket || 'menu-images';
  const supabase = createSupabaseAdminStorageClient();

  const attemptUpload = () =>
    supabase.storage.from(bucket).upload(params.objectPath, params.buffer, {
      contentType: params.contentType,
      cacheControl: '31536000',
      upsert: Boolean(params.upsert),
    });

  let { error } = await attemptUpload();

  // If the bucket doesn't exist yet, create it as a public bucket and retry once.
  if (error && /bucket.*not found/i.test(error.message)) {
    const { error: createErr } = await supabase.storage.createBucket(bucket, {
      public: true,
      fileSizeLimit: MAX_IMAGE_UPLOAD_BYTES,
      allowedMimeTypes: [...ALLOWED_IMAGE_MIME_TYPES],
    });
    if (createErr && !/already exists/i.test(createErr.message)) {
      throw new DomainError(
        `Could not initialize storage bucket "${bucket}": ${createErr.message}`,
        502,
        'STORAGE_BUCKET_INIT_FAILED'
      );
    }
    const retry = await attemptUpload();
    error = retry.error;
  }

  if (error) {
    throw new DomainError(
      `Image storage upload failed: ${error.message}`,
      502,
      'STORAGE_UPLOAD_FAILED'
    );
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(params.objectPath);
  if (!data?.publicUrl) {
    throw new DomainError('Could not resolve public URL for uploaded image.', 502, 'STORAGE_URL_FAILED');
  }

  return {
    publicUrl: data.publicUrl,
    bucket,
    objectPath: params.objectPath,
  };
}
