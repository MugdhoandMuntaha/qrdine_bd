import { describe, it, expect } from 'vitest';
import { detectImageType } from '../apps/api/src/lib/storage';

describe('storage image validation', () => {
  it('detects valid PNG magic bytes', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(detectImageType(png)).toEqual({ ext: 'png', mime: 'image/png' });
  });

  it('detects valid JPEG magic bytes', () => {
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
    expect(detectImageType(jpg)).toEqual({ ext: 'jpg', mime: 'image/jpeg' });
  });

  it('detects valid WebP magic bytes', () => {
    const webp = Buffer.from('RIFF\x00\x00\x00\x00WEBP\x00\x00', 'binary');
    expect(detectImageType(webp)).toEqual({ ext: 'webp', mime: 'image/webp' });
  });

  it('rejects invalid or disguised non-image buffers', () => {
    expect(detectImageType(Buffer.from('<svg onload=alert(1)>'))).toBeNull();
    expect(detectImageType(Buffer.from('GIF89a123456'))).toBeNull();
    expect(detectImageType(Buffer.from('short'))).toBeNull();
  });
});
