import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { requireSuperAdmin } from '@/lib/auth/session';
import { withPlatformContext } from '@/lib/db';
import { DomainError, handleApiError } from '@/lib/api-helpers';
import { checkRateLimit, getClientIp } from '@/lib/security';
import { writeAuditLog } from '@/lib/audit';
import { PLATFORM_ASSET_TENANT_ID, getPlatformSettings } from '@/lib/platform-config';
import {
  detectImageType,
  isSupabaseStorageConfigured,
  uploadImageToSupabaseBucket,
} from '@/lib/storage';

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSuperAdmin();
    const ip = getClientIp(req);
    checkRateLimit(`sa-logo-upload:${ctx.userId}`, 15, 300_000, 'Upload rate limit exceeded');

    const settings = await getPlatformSettings();
    const maxBytes = Math.min(5, settings.max_upload_size_mb || 2) * 1024 * 1024;

    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      throw new DomainError('Missing image file field', 400, 'MISSING_FILE');
    }
    if (file.size === 0 || file.size > maxBytes) {
      throw new DomainError(
        `Logo file must be between 1 byte and ${Math.round(maxBytes / (1024 * 1024))}MB`,
        400,
        'INVALID_FILE_SIZE'
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detected = detectImageType(buffer);
    if (!detected) {
      throw new DomainError('Only valid PNG, JPEG, or WebP images are allowed.', 400, 'UNSUPPORTED_IMAGE_FORMAT');
    }

    const filename = `${crypto.randomUUID()}.${detected.ext}`;
    let logoUrl = `/api/uploads/${PLATFORM_ASSET_TENANT_ID}/${filename}`;
    let storage = 'local_disk';

    if (isSupabaseStorageConfigured()) {
      const uploaded = await uploadImageToSupabaseBucket({
        objectPath: `platform/${filename}`,
        buffer,
        contentType: detected.mime,
        upsert: false,
      });
      logoUrl = uploaded.publicUrl;
      storage = 'supabase_storage';
    } else {
      const uploadDir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), '.data', 'uploads', PLATFORM_ASSET_TENANT_ID);
      await fs.mkdir(uploadDir, { recursive: true });
      await fs.writeFile(path.join(/*turbopackIgnore: true*/ uploadDir, filename), buffer);
    }

    await withPlatformContext(async (db) => {
      await db.query(
        `UPDATE platform_settings SET platform_logo_url = $1, updated_by_user_id = $2, updated_at = NOW() WHERE id = 'global'`,
        [logoUrl, ctx.userId]
      );
      await writeAuditLog(db, {
        actorUserId: ctx.userId,
        actorRole: 'super_admin',
        action: 'platform_logo_updated',
        entityType: 'platform_settings',
        entityId: 'global',
        reason: `Uploaded platform logo (${storage})`,
        beforeData: { platform_logo_url: settings.platform_logo_url },
        afterData: { platform_logo_url: logoUrl, storage },
        ipAddress: ip,
      });
    });

    return NextResponse.json({ ok: true, url: logoUrl, storage });
  } catch (err) {
    return handleApiError(err);
  }
}
