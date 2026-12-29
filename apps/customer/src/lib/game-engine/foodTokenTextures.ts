import * as THREE from 'three';

const tokenCache = new Map<string, THREE.CanvasTexture>();

export function getFoodMedallionTexture(opts: {
  id: string;
  emoji: string;
  label: string;
  ringColor: string;
  bgColor: string;
  imageUrl?: string | null;
}): THREE.CanvasTexture {
  const key = `${opts.id}:${opts.ringColor}:${opts.emoji}:${opts.imageUrl || ''}`;
  const existing = tokenCache.get(key);
  if (existing) return existing;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const drawFallback = () => {
    ctx.clearRect(0, 0, size, size);
    // Outer ring
    ctx.fillStyle = opts.ringColor;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.49, 0, Math.PI * 2);
    ctx.fill();

    // Inner medallion disk
    ctx.fillStyle = opts.bgColor;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.43, 0, Math.PI * 2);
    ctx.fill();

    // Emoji icon
    ctx.font = '230px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.emoji, size / 2, size / 2 - 22);

    // Label pill
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.fillStyle = '#18181B';
    const short = opts.label.length > 12 ? `${opts.label.slice(0, 11)}…` : opts.label;
    ctx.fillText(short, size / 2, size * 0.78);
  };

  drawFallback();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.userData.cached = true;
  texture.needsUpdate = true;

  if (opts.imageUrl) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        ctx.clearRect(0, 0, size, size);
        ctx.fillStyle = opts.ringColor;
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size * 0.49, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size * 0.425, 0, Math.PI * 2);
        ctx.clip();

        // Cover fit
        const scale = Math.max(size / img.width, size / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
        ctx.restore();

        // Glossy rim highlight
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size * 0.43, -Math.PI * 0.85, -Math.PI * 0.25);
        ctx.stroke();

        texture.needsUpdate = true;
      } catch {
        // Keep clean emoji fallback if tainted canvas
      }
    };
    img.src = opts.imageUrl;
  }

  tokenCache.set(key, texture);
  return texture;
}
