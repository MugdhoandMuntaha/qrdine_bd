'use client';

import { useEffect } from 'react';

const SVG_NS = 'http://www.w3.org/2000/svg';

type RefractState = {
  id: string;
  key: string;
};

function isChromium(): boolean {
  const nav = navigator as Navigator & {
    userAgentData?: { brands?: Array<{ brand: string }> };
  };
  const brands = nav.userAgentData?.brands;
  if (brands?.some((b) => /Chromium/.test(b.brand))) return true;
  const ua = navigator.userAgent;
  return /Chrome\/\d+/.test(ua) && !/Firefox|FxiOS|EdgiOS|CriOS/.test(ua);
}

function reducedTransparency(): boolean {
  return window.matchMedia('(prefers-reduced-transparency: reduce)').matches;
}

function supportsBackdropRefraction(): boolean {
  if (!isChromium()) return false;
  if (typeof window.CSS === 'undefined' || !CSS.supports('backdrop-filter', 'url(#a)')) {
    return false;
  }
  return !reducedTransparency();
}

/* Signed distance from a point to a rounded rectangle centred at 0,0. */
function roundedRectField(x: number, y: number, hw: number, hh: number, r: number) {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const qx = ax - (hw - r);
  const qy = ay - (hh - r);
  const sx = x < 0 ? -1 : 1;
  const sy = y < 0 ? -1 : 1;
  let dist: number;
  let nx: number;
  let ny: number;

  if (qx > 0 && qy > 0) {
    const len = Math.sqrt(qx * qx + qy * qy) || 1;
    dist = len - r;
    nx = (qx / len) * sx;
    ny = (qy / len) * sy;
  } else if (qx > qy) {
    dist = qx - r;
    nx = sx;
    ny = 0;
  } else {
    dist = qy - r;
    nx = 0;
    ny = sy;
  }
  return { d: dist, nx, ny };
}

/* Build displacement map: red = x shift, green = y shift, 128 = neutral. */
function buildMap(w: number, h: number, radius: number, bezel: number, magnify: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(w, h);
  const data = img.data;
  const hw = w / 2;
  const hh = h / 2;
  const maxMag = Math.max(1e-6, magnify);

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const x = px + 0.5 - hw;
      const y = py + 0.5 - hh;
      const f = roundedRectField(x, y, hw, hh, radius);
      const inside = -f.d;
      let vx = 0;
      let vy = 0;

      if (inside < bezel && inside > -1) {
        const t = 1 - Math.max(0, inside) / bezel;
        let m = t * t * (3 - 2 * t);
        m = Math.pow(m, 1.6);
        vx = -f.nx * m;
        vy = -f.ny * m;
      }
      if (magnify > 0) {
        vx -= ((x / hw) * magnify) / maxMag * 0.25;
        vy -= ((y / hh) * magnify) / maxMag * 0.25;
      }

      const i = (py * w + px) * 4;
      data[i] = Math.round(128 + Math.max(-1, Math.min(1, vx)) * 127);
      data[i + 1] = Math.round(128 + Math.max(-1, Math.min(1, vy)) * 127);
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

function readNumber(el: Element, name: string, fallback: number): number {
  const raw = el.getAttribute(name);
  if (raw === null) return fallback;
  const v = parseFloat(raw);
  return Number.isFinite(v) ? v : fallback;
}

/**
 * Mount once inside <body>. Applies authentic Chromium SVG displacement
 * refraction (`backdrop-filter: url(#lg-refract-N)`) to `[data-refract]` chrome.
 * Safari, Firefox, and prefers-reduced-transparency fall back cleanly to CSS blur / thick glass.
 */
export function LiquidGlassRefraction() {
  useEffect(() => {
    let count = 0;
    let rafId: number | null = null;
    const states = new Map<HTMLElement, RefractState>();

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.style.cssText =
      'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    const defs = document.createElementNS(SVG_NS, 'defs');
    svg.appendChild(defs);
    document.body.appendChild(svg);

    const removeEl = (el: HTMLElement) => {
      const state = states.get(el);
      if (!state) return;
      document.getElementById(state.id)?.remove();
      el.style.removeProperty('backdrop-filter');
      el.style.removeProperty('-webkit-backdrop-filter');
      el.classList.remove('is-refracting');
      states.delete(el);
    };

    const applyEl = (el: HTMLElement) => {
      const rect = el.getBoundingClientRect();
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w < 8 || h < 8) return;

      const cs = getComputedStyle(el);
      const rawRadius = parseFloat(cs.borderTopLeftRadius) || 0;
      const radius = Math.min(rawRadius, w / 2, h / 2);

      const strength = Math.max(0, Math.min(2, readNumber(el, 'data-refract', 1) || 1));
      const defaultBezel = Math.max(8, Math.min(20, radius * 0.5 || 12));
      const bezel = Math.min(readNumber(el, 'data-refract-bezel', defaultBezel), Math.min(w, h) * 0.32);

      const isClear =
        el.classList.contains('apple-glass-clear') || el.classList.contains('glass-clear');
      const blur = readNumber(el, 'data-refract-blur', isClear ? 0.5 : 10);
      const dispersion = Math.max(0, Math.min(0.2, readNumber(el, 'data-refract-dispersion', 0.04)));
      const magnify = readNumber(el, 'data-refract-magnify', 0);
      const scale = Math.round(bezel * 1.2 * strength);

      const key = [w, h, radius, bezel, scale, blur, magnify, dispersion].join('|');
      const existing = states.get(el);
      if (existing && existing.key === key) return;

      const id = existing ? existing.id : `lg-refract-${++count}`;
      document.getElementById(id)?.remove();

      const mapUrl = buildMap(w, h, radius, bezel, magnify);
      if (!mapUrl) return;

      const filter = document.createElementNS(SVG_NS, 'filter');
      filter.setAttribute('id', id);
      filter.setAttribute('x', '0');
      filter.setAttribute('y', '0');
      filter.setAttribute('width', String(w));
      filter.setAttribute('height', String(h));
      filter.setAttribute('filterUnits', 'userSpaceOnUse');
      filter.setAttribute('color-interpolation-filters', 'sRGB');

      const node = (tag: string, attrs: Record<string, string | number>) => {
        const n = document.createElementNS(SVG_NS, tag);
        for (const [k, v] of Object.entries(attrs)) {
          n.setAttribute(k, String(v));
        }
        filter.appendChild(n);
        return n;
      };

      node('feImage', {
        href: mapUrl,
        x: 0,
        y: 0,
        width: w,
        height: h,
        preserveAspectRatio: 'none',
        result: 'raw',
      });

      node('feGaussianBlur', {
        in: 'raw',
        stdDeviation: Math.max(1.5, bezel * 0.25).toFixed(1),
        result: 'map',
      });

      if (dispersion > 0) {
        const channels = [
          { c: 'r', s: scale, m: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0' },
          { c: 'g', s: scale * (1 - dispersion), m: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0' },
          { c: 'b', s: scale * (1 - 2 * dispersion), m: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0' },
        ];
        for (const ch of channels) {
          node('feDisplacementMap', {
            in: 'SourceGraphic',
            in2: 'map',
            scale: ch.s.toFixed(2),
            xChannelSelector: 'R',
            yChannelSelector: 'G',
            result: `d${ch.c}`,
          });
          node('feColorMatrix', {
            in: `d${ch.c}`,
            type: 'matrix',
            values: ch.m,
            result: ch.c,
          });
        }
        node('feComposite', {
          in: 'r',
          in2: 'g',
          operator: 'arithmetic',
          k1: 0,
          k2: 1,
          k3: 1,
          k4: 0,
          result: 'rg',
        });
        node('feComposite', {
          in: 'rg',
          in2: 'b',
          operator: 'arithmetic',
          k1: 0,
          k2: 1,
          k3: 1,
          k4: 0,
        });
      } else {
        node('feDisplacementMap', {
          in: 'SourceGraphic',
          in2: 'map',
          scale,
          xChannelSelector: 'R',
          yChannelSelector: 'G',
        });
      }

      defs.appendChild(filter);

      const value = `url(#${id}) blur(${blur}px) saturate(170%)`;
      el.style.setProperty('backdrop-filter', value);
      el.style.setProperty('-webkit-backdrop-filter', value);
      el.classList.add('is-refracting');
      states.set(el, { id, key });
    };

    const ro =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver((entries) => {
            if (!supportsBackdropRefraction()) return;
            for (const entry of entries) {
              const target = entry.target as HTMLElement;
              if (target.isConnected && target.hasAttribute('data-refract')) {
                applyEl(target);
              }
            }
          })
        : null;

    const refresh = () => {
      const enabled = supportsBackdropRefraction();
      const present = new Set(document.querySelectorAll<HTMLElement>('[data-refract]'));

      // Clean up removed elements or elements that lost [data-refract]
      for (const el of Array.from(states.keys())) {
        if (!enabled || !el.isConnected || !present.has(el)) {
          removeEl(el);
          ro?.unobserve(el);
        }
      }

      if (enabled) {
        present.forEach((el) => {
          applyEl(el);
          ro?.observe(el);
        });
      }

      document.documentElement.classList.toggle('refraction-on', enabled && present.size > 0);
    };

    const scheduleRefresh = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        refresh();
      });
    };

    refresh();

    const mo = new MutationObserver(scheduleRefresh);
    mo.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-refract', 'class'],
    });

    const mq = window.matchMedia('(prefers-reduced-transparency: reduce)');
    mq.addEventListener?.('change', refresh);

    document.fonts?.ready?.then(scheduleRefresh).catch(() => {});

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      mo.disconnect();
      ro?.disconnect();
      mq.removeEventListener?.('change', refresh);
      for (const el of Array.from(states.keys())) {
        removeEl(el);
      }
      svg.remove();
      document.documentElement.classList.remove('refraction-on');
    };
  }, []);

  return null;
}
