import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { requireTenantAuth } from '@/lib/auth/session';
import { withTenantContext } from '@/lib/db';
import { DomainError, handleApiError } from '@/lib/api-helpers';
import { checkRateLimit } from '@/lib/security';
import { env } from '@/lib/env';
import {
  MAX_IMAGE_UPLOAD_BYTES,
  detectImageType,
  isSupabaseStorageConfigured,
  uploadImageToSupabaseBucket,
} from '@/lib/storage';

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantAuth(['menu.write', 'settings.manage']);
    checkRateLimit(`upload:${ctx.restaurantId}:${ctx.userId}`, 25, 300_000, 'Upload rate limit exceeded.');

    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      throw new DomainError('Missing image file field', 400, 'MISSING_FILE');
    }
    if (file.size === 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) {
      throw new DomainError('Image file must be between 1 byte and 5MB', 400, 'INVALID_FILE_SIZE');
    }

    const arrayBuf = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    const detected = detectImageType(buffer);
    if (!detected) {
      throw new DomainError(
        'Unsupported file format. Only valid PNG, JPEG, or WebP images are allowed.',
        400,
        'UNSUPPORTED_IMAGE_FORMAT'
      );
    }

    const filename = `${crypto.randomUUID()}.${detected.ext}`;
    const rawName = (file.name || 'Uploaded Photo').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    const assetTitle = (rawName || 'Restaurant Photo').slice(0, 80);

    let url: string;
    let storage: 'supabase' | 'local';
    let bucket: string | undefined;

    if (isSupabaseStorageConfigured()) {
      const objectPath = `${ctx.restaurantId}/${filename}`;
      const uploaded = await uploadImageToSupabaseBucket({
        objectPath,
        buffer,
        contentType: detected.mime,
        upsert: false,
      });
      url = uploaded.publicUrl;
      bucket = uploaded.bucket;
      storage = 'supabase';
    } else if (env.nodeEnv !== 'production' || process.env.ALLOW_LOCAL_UPLOADS === 'true') {
      const uploadDir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), '.data', 'uploads', ctx.restaurantId);
      await fs.mkdir(uploadDir, { recursive: true });
      await fs.writeFile(path.join(/*turbopackIgnore: true*/ uploadDir, filename), buffer);
      url = `/api/uploads/${ctx.restaurantId}/${filename}`;
      storage = 'local';
    } else {
      throw new DomainError(
        'Image storage is not configured (set NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY).',
        503,
        'STORAGE_UNCONFIGURED'
      );
    }

    // Best-effort index in food_image_assets so uploads appear inside the Menu Image Library too
    let assetId: string | null = null;
    try {
      const keywords = Array.from(
        new Set(
          assetTitle
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter((t) => t.length >= 2)
        )
      ).slice(0, 10);
      assetId = await withTenantContext(ctx.restaurantId, async (db) => {
        const { rows } = await db.query<{ id: string }>(
          `INSERT INTO food_image_assets (
             restaurant_id, title, normalized_keywords, category_hint,
             image_url, source_name, license_type, alt_text, is_approved
           ) VALUES ($1, $2, $3, 'Restaurant Uploads', $4, $5, 'merchant_uploaded', $2, TRUE)
           RETURNING id`,
          [
            ctx.restaurantId,
            assetTitle,
            keywords,
            url,
            storage === 'supabase' ? `Supabase Storage (${bucket})` : 'Local Upload',
          ]
        );
        return rows[0]?.id ?? null;
      });
    } catch {
      // Non-fatal: the image upload itself already succeeded
    }

    return NextResponse.json(
      {
        ok: true,
        url,
        assetId,
        bucket,
        mime: detected.mime,
        sizeBytes: buffer.length,
        storage,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
