import * as THREE from 'three';
import type { UnoCardColor, UnoCardValue } from '@/components/games/unoEngine';

const textureCache = new Map<string, THREE.CanvasTexture>();

const COLOR_HEX: Record<Exclude<UnoCardColor, 'wild'>, { main: string; dark: string }> = {
  red: { main: '#E12D21', dark: '#9B1C1C' },
  yellow: { main: '#F2B90F', dark: '#B47900' },
  green: { main: '#16A34A', dark: '#0E6B32' },
  blue: { main: '#2563EB', dark: '#173EA8' },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function cornerGlyph(value: UnoCardValue): string {
  if (value === 'skip') return '⊘';
  if (value === 'reverse') return '⇄';
  if (value === 'draw2') return '+2';
  if (value === 'wild') return '★';
  if (value === 'wild4') return '+4';
  return value;
}

export function getUnoCardFrontTexture(
  color: UnoCardColor,
  value: UnoCardValue
): THREE.CanvasTexture {
  const key = `front:${color}:${value}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const w = 512;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // White rim
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);

  const pad = 28;
  const isWild = color === 'wild';
  const grad = ctx.createLinearGradient(0, 0, w, h);
  if (isWild) {
    grad.addColorStop(0, '#2A2A31');
    grad.addColorStop(1, '#09090B');
  } else {
    grad.addColorStop(0, COLOR_HEX[color].main);
    grad.addColorStop(1, COLOR_HEX[color].dark);
  }

  drawRoundedRect(ctx, pad, pad, w - pad * 2, h - pad * 2, 42);
  ctx.fillStyle = grad;
  ctx.fill();

  // Tilted inner oval
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((-24 * Math.PI) / 180);
  ctx.beginPath();
  ctx.ellipse(0, 0, 182, 268, 0, 0, Math.PI * 2);
  if (isWild) {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.stroke();
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }
  ctx.restore();

  // Corner pips
  const glyph = cornerGlyph(value);
  ctx.font = '900 italic 74px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillText(glyph, 58, 56);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(glyph, 54, 52);

  ctx.save();
  ctx.translate(w, h);
  ctx.rotate(Math.PI);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillText(glyph, 58, 56);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(glyph, 54, 52);
  ctx.restore();

  // Center artwork
  ctx.save();
  ctx.translate(w / 2, h / 2);
  if (value === 'wild') {
    const slices: Array<{ col: string; start: number }> = [
      { col: '#E12D21', start: 0 },
      { col: '#2563EB', start: Math.PI / 2 },
      { col: '#F2B90F', start: Math.PI },
      { col: '#16A34A', start: (3 * Math.PI) / 2 },
    ];
    for (const s of slices) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 128, s.start, s.start + Math.PI / 2);
      ctx.closePath();
      ctx.fillStyle = s.col;
      ctx.fill();
    }
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, 0, 128, 0, Math.PI * 2);
    ctx.stroke();
  } else if (value === 'wild4') {
    const rects = [
      { x: -72, y: -96, rot: -0.14, col: '#E12D21' },
      { x: -24, y: -116, rot: 0.08, col: '#2563EB' },
      { x: 18, y: -88, rot: 0.22, col: '#16A34A' },
      { x: -34, y: -56, rot: -0.05, col: '#F2B90F' },
    ];
    for (const rc of rects) {
      ctx.save();
      ctx.translate(rc.x, rc.y);
      ctx.rotate(rc.rot);
      drawRoundedRect(ctx, -32, -46, 64, 92, 10);
      ctx.fillStyle = rc.col;
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
      ctx.restore();
    }
    ctx.font = '900 italic 118px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText('+4', 6, 128);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('+4', 0, 122);
  } else if (value === 'draw2') {
    const cardCol = color === 'wild' ? '#E12D21' : COLOR_HEX[color].main;
    for (const cfg of [
      { x: -36, y: -26, rot: -0.2 },
      { x: 36, y: -42, rot: 0.16 },
    ]) {
      ctx.save();
      ctx.translate(cfg.x, cfg.y);
      ctx.rotate(cfg.rot);
      drawRoundedRect(ctx, -46, -68, 92, 136, 14);
      ctx.fillStyle = cardCol;
      ctx.fill();
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
      ctx.restore();
    }
    ctx.font = '900 italic 108px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = cardCol;
    ctx.fillText('+2', 0, 132);
  } else {
    const textCol = color === 'wild' ? '#FFFFFF' : COLOR_HEX[color].main;
    const fontSize = value.length > 1 ? 210 : 280;
    ctx.font = `900 italic ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillText(glyph, 10, 16);
    ctx.fillStyle = textCol;
    ctx.fillText(glyph, 0, 6);
    if (value === '6' || value === '9') {
      ctx.fillRect(-68, 122, 136, 20);
    }
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.userData.cached = true;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

export function getUnoCardBackTexture(): THREE.CanvasTexture {
  const key = 'back:official';
  const existing = textureCache.get(key);
  if (existing) return existing;

  const w = 512;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);

  drawRoundedRect(ctx, 28, 28, w - 56, h - 56, 42);
  ctx.fillStyle = '#141418';
  ctx.fill();

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((-24 * Math.PI) / 180);
  ctx.beginPath();
  ctx.ellipse(0, 0, 178, 260, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#E12D21';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.stroke();

  ctx.font = '900 italic 148px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#09090B';
  ctx.fillText('UNO', 10, 14);
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#09090B';
  ctx.strokeText('UNO', 0, 0);
  ctx.fillStyle = '#FDE047';
  ctx.fillText('UNO', 0, 0);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.userData.cached = true;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

export function getTableFeltTexture(variant: 'crimson' | 'emerald' | 'warm'): THREE.CanvasTexture {
  const key = `felt:${variant}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const palettes = {
    crimson: { inner: '#8C1D11', outer: '#3D0702', ring: 'rgba(255, 148, 59, 0.28)' },
    emerald: { inner: '#17823F', outer: '#0A3E1D', ring: 'rgba(255, 255, 255, 0.22)' },
    warm: { inner: '#7C2D12', outer: '#3A1106', ring: 'rgba(254, 194, 142, 0.30)' },
  }[variant];

  const grad = ctx.createRadialGradient(size / 2, size / 2, 30, size / 2, size / 2, size * 0.52);
  grad.addColorStop(0, palettes.inner);
  grad.addColorStop(1, palettes.outer);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle woven felt grain
  for (let i = 0; i < 6500; i += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Table center emblem ring
  ctx.strokeStyle = palettes.ring;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 148, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 185, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = '800 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palettes.ring;
  ctx.fillText('QR DINE · 3D UNO', size / 2, size / 2 + 112);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.userData.cached = true;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}
