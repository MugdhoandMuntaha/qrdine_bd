import * as THREE from 'three';

export type FootballTeamId =
  | 'argentina'
  | 'brazil'
  | 'bangladesh'
  | 'real-madrid'
  | 'barcelona'
  | 'france'
  | 'portugal'
  | 'germany';

export interface FootballTeamKit {
  id: FootballTeamId;
  name: string;
  code: string;
  kitYear: string;
  brand: string;
  flag: string;
  starName: string;
  starNumber: string;
  baseHex: string;
  accentHex: string;
  shortsHex: string;
  socksHex: string;
  skinHex: string;
  hairHex: string;
  cleatsHex: string;
  backNumberHex: string;
  backOutlineHex?: string;
  gkVariant: 'neon_lime' | 'electric_orange' | 'sky_cyan';
}

export const FOOTBALL_TEAMS: FootballTeamKit[] = [
  {
    id: 'argentina',
    name: 'Argentina',
    code: 'ARG',
    kitYear: '2026 WC Home',
    brand: 'adidas',
    flag: '🇦🇷',
    starName: 'MESSI',
    starNumber: '10',
    baseHex: '#F8F9FA',
    accentHex: '#4DA8DA',
    shortsHex: '#14213D',
    socksHex: '#14213D',
    skinHex: '#E0B694',
    hairHex: '#2B1F16',
    cleatsHex: '#F59E0B',
    backNumberHex: '#14213D',
    backOutlineHex: '#FFFFFF',
    gkVariant: 'neon_lime',
  },
  {
    id: 'brazil',
    name: 'Brazil',
    code: 'BRA',
    kitYear: '2026 WC Home',
    brand: 'Nike',
    flag: '🇧🇷',
    starName: 'VINÍCIUS',
    starNumber: '10',
    baseHex: '#EED236',
    accentHex: '#0B6A66',
    shortsHex: '#1C5BB5',
    socksHex: '#F5F5F5',
    skinHex: '#8C5E3C',
    hairHex: '#121212',
    cleatsHex: '#3CC7B7',
    backNumberHex: '#0B6A66',
    gkVariant: 'sky_cyan',
  },
  {
    id: 'bangladesh',
    name: 'Bangladesh',
    code: 'BAN',
    kitYear: '2026–27 Dour Kit',
    brand: 'Dour',
    flag: '🇧🇩',
    starName: 'HAMZA',
    starNumber: '8',
    baseHex: '#006A4E',
    accentHex: '#D9252E',
    shortsHex: '#006A4E',
    socksHex: '#006A4E',
    skinHex: '#C6906B',
    hairHex: '#171717',
    cleatsHex: '#D9252E',
    backNumberHex: '#FFFFFF',
    gkVariant: 'electric_orange',
  },
  {
    id: 'real-madrid',
    name: 'Real Madrid',
    code: 'RMA',
    kitYear: '2025–26 Home',
    brand: 'adidas',
    flag: '🇪🇸',
    starName: 'MBAPPÉ',
    starNumber: '7',
    baseHex: '#FFFFFF',
    accentHex: '#F2B705',
    shortsHex: '#FFFFFF',
    socksHex: '#FFFFFF',
    skinHex: '#9C6C47',
    hairHex: '#161616',
    cleatsHex: '#1C1C1C',
    backNumberHex: '#1C1C1C',
    gkVariant: 'neon_lime',
  },
  {
    id: 'barcelona',
    name: 'FC Barcelona',
    code: 'FCB',
    kitYear: '2025–26 Home',
    brand: 'Nike',
    flag: '🇪🇸',
    starName: 'YAMAL',
    starNumber: '10',
    baseHex: '#15337A',
    accentHex: '#B51B3B',
    shortsHex: '#15337A',
    socksHex: '#15337A',
    skinHex: '#B4825C',
    hairHex: '#1B1410',
    cleatsHex: '#F6D93B',
    backNumberHex: '#F6D93B',
    gkVariant: 'neon_lime',
  },
  {
    id: 'france',
    name: 'France',
    code: 'FRA',
    kitYear: '2026 WC Home',
    brand: 'Nike',
    flag: '🇫🇷',
    starName: 'DEMBÉLÉ',
    starNumber: '10',
    baseHex: '#0E2052',
    accentHex: '#D58B65',
    shortsHex: '#1348B8',
    socksHex: '#C8102E',
    skinHex: '#84593C',
    hairHex: '#141414',
    cleatsHex: '#D58B65',
    backNumberHex: '#D58B65',
    gkVariant: 'neon_lime',
  },
  {
    id: 'portugal',
    name: 'Portugal',
    code: 'POR',
    kitYear: '2026 WC Home',
    brand: 'PUMA',
    flag: '🇵🇹',
    starName: 'RONALDO',
    starNumber: '7',
    baseHex: '#B8262A',
    accentHex: '#0D6E4F',
    shortsHex: '#B8262A',
    socksHex: '#0D6E4F',
    skinHex: '#DCAC89',
    hairHex: '#1F1611',
    cleatsHex: '#FFFFFF',
    backNumberHex: '#FFFFFF',
    gkVariant: 'sky_cyan',
  },
  {
    id: 'germany',
    name: 'Germany',
    code: 'GER',
    kitYear: '2026 WC Home',
    brand: 'adidas',
    flag: '🇩🇪',
    starName: 'MUSIALA',
    starNumber: '10',
    baseHex: '#FFFFFF',
    accentHex: '#C8102E',
    shortsHex: '#111111',
    socksHex: '#FFFFFF',
    skinHex: '#D9AE8B',
    hairHex: '#231A12',
    cleatsHex: '#F2B705',
    backNumberHex: '#111111',
    gkVariant: 'electric_orange',
  },
];

export function getTeamKit(id: FootballTeamId): FootballTeamKit {
  return FOOTBALL_TEAMS.find((t) => t.id === id) ?? FOOTBALL_TEAMS[0];
}

const texCache = new Map<string, THREE.CanvasTexture>();
const previewCache = new Map<string, string>();

function markCached(canvas: HTMLCanvasElement, key: string): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.cached = true;
  tex.needsUpdate = true;
  texCache.set(key, tex);
  return tex;
}

function drawStars(ctx: CanvasRenderingContext2D, cx: number, cy: number, count: number, color: string, r = 5) {
  ctx.fillStyle = color;
  const spread = 12;
  const startX = cx - ((count - 1) * spread) / 2;
  for (let i = 0; i < count; i += 1) {
    const x = startX + i * spread;
    ctx.beginPath();
    ctx.arc(x, cy, r * 0.65, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Draws the front panel of a real 2025–2026 jersey onto `ctx` within `(0,0,w,h)`.
 */
function paintJerseyFront(ctx: CanvasRenderingContext2D, kit: FootballTeamKit, w: number, h: number) {
  ctx.fillStyle = kit.baseHex;
  ctx.fillRect(0, 0, w, h);

  if (kit.id === 'argentina') {
    // 3 multi-tone sky-blue vertical stripes (center + left + right)
    const stripeW = w * 0.175;
    const positions = [w * 0.15, w * 0.5 - stripeW / 2, w * 0.85 - stripeW];
    for (const x of positions) {
      const g = ctx.createLinearGradient(x, 0, x + stripeW, 0);
      g.addColorStop(0, '#4DA8DA');
      g.addColorStop(0.5, '#87CEEB');
      g.addColorStop(1, '#4DA8DA');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, stripeW, h);
    }
    // Navy collar w/ sky-blue ring
    ctx.fillStyle = '#75C2E6';
    ctx.fillRect(0, 0, w, h * 0.085);
    ctx.fillStyle = '#14213D';
    ctx.fillRect(0, 0, w, h * 0.055);
    // Gold AFA shield + 3 stars (left chest)
    ctx.fillStyle = '#C9A449';
    ctx.beginPath();
    ctx.arc(w * 0.68, h * 0.3, w * 0.065, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(w * 0.655, h * 0.255, w * 0.05, h * 0.085);
    ctx.fillStyle = '#4DA8DA';
    ctx.fillRect(w * 0.672, h * 0.255, w * 0.016, h * 0.085);
    drawStars(ctx, w * 0.68, h * 0.205, 3, '#C9A449', 6);
    // Center FIFA gold champions badge
    ctx.fillStyle = '#D4AF37';
    ctx.fillRect(w * 0.45, h * 0.24, w * 0.1, h * 0.12);
    // Right chest gold adidas 3-bar
    ctx.fillStyle = '#C9A449';
    for (let i = 0; i < 3; i += 1) {
      ctx.fillRect(w * 0.25 + i * w * 0.036, h * 0.32 - i * h * 0.025, w * 0.022, h * (0.04 + i * 0.025));
    }
  } else if (kit.id === 'brazil') {
    // Subtle jacquard diamond grid
    ctx.strokeStyle = 'rgba(205, 175, 22, 0.4)';
    ctx.lineWidth = 3;
    for (let y = -h; y < h * 2; y += 34) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + w * 0.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w, y);
      ctx.lineTo(0, y + w * 0.6);
      ctx.stroke();
    }
    // Curved turquoise side flank panels w/ deep teal piping
    ctx.fillStyle = '#3CC7B7';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.32);
    ctx.quadraticCurveTo(w * 0.18, h * 0.65, w * 0.12, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w, h * 0.32);
    ctx.quadraticCurveTo(w * 0.82, h * 0.65, w * 0.88, h);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0B6A66';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.32);
    ctx.quadraticCurveTo(w * 0.18, h * 0.65, w * 0.12, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w, h * 0.32);
    ctx.quadraticCurveTo(w * 0.82, h * 0.65, w * 0.88, h);
    ctx.stroke();
    // Deep teal V-notch collar
    ctx.fillStyle = '#0B6A66';
    ctx.fillRect(0, 0, w, h * 0.065);
    ctx.beginPath();
    ctx.moveTo(w * 0.42, h * 0.06);
    ctx.lineTo(w * 0.58, h * 0.06);
    ctx.lineTo(w * 0.5, h * 0.145);
    ctx.closePath();
    ctx.fill();
    // CBF shield + 5 stars
    ctx.fillStyle = '#1C5BB5';
    ctx.beginPath();
    ctx.arc(w * 0.69, h * 0.31, w * 0.062, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#EED236';
    ctx.fillRect(w * 0.665, h * 0.27, w * 0.05, h * 0.075);
    ctx.fillStyle = '#0B6A66';
    ctx.fillRect(w * 0.675, h * 0.295, w * 0.03, h * 0.03);
    drawStars(ctx, w * 0.69, h * 0.215, 5, '#0B6A66', 4.5);
    // Swoosh mark
    ctx.strokeStyle = '#0B6A66';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(w * 0.24, h * 0.29);
    ctx.quadraticCurveTo(w * 0.3, h * 0.35, w * 0.39, h * 0.27);
    ctx.stroke();
  } else if (kit.id === 'bangladesh') {
    // Deep bottle green with subtle geometric Jamdani diamond sheen
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let y = 0; y < h; y += 44) {
      for (let x = 0; x < w; x += 44) {
        ctx.beginPath();
        ctx.moveTo(x + 22, y);
        ctx.lineTo(x + 44, y + 22);
        ctx.lineTo(x + 22, y + 44);
        ctx.lineTo(x, y + 22);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Bold crimson-red shoulder panels
    ctx.fillStyle = '#D9252E';
    ctx.fillRect(0, 0, w * 0.22, h * 0.16);
    ctx.fillRect(w * 0.78, 0, w * 0.22, h * 0.16);
    // Collar with crimson piping
    ctx.fillStyle = '#D9252E';
    ctx.fillRect(0, 0, w, h * 0.075);
    ctx.fillStyle = '#006A4E';
    ctx.fillRect(0, 0, w, h * 0.045);
    // Center red disc emblem (nod to national flag) & stacked BFF crest
    ctx.fillStyle = 'rgba(217, 37, 46, 0.9)';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.45, w * 0.125, 0, Math.PI * 2);
    ctx.fill();
    // Center BFF crest
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(w * 0.455, h * 0.24, w * 0.09, h * 0.1);
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(w * 0.467, h * 0.252, w * 0.066, h * 0.076);
    // Center front number
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${Math.floor(h * 0.13)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(kit.starNumber, w * 0.5, h * 0.455);
    // Dour small bar
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.floor(h * 0.042)}px system-ui, sans-serif`;
    ctx.fillText('DOUR', w * 0.5, h * 0.19);
  } else if (kit.id === 'real-madrid') {
    // Light gray side mesh panels
    ctx.fillStyle = '#DDE0E4';
    ctx.fillRect(0, h * 0.28, w * 0.1, h * 0.72);
    ctx.fillRect(w * 0.9, h * 0.28, w * 0.1, h * 0.72);
    // Golden-yellow Teamgeist curved piping down both sides
    ctx.strokeStyle = '#F2B705';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(w * 0.14, 0);
    ctx.quadraticCurveTo(w * 0.2, h * 0.5, w * 0.12, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w * 0.86, 0);
    ctx.quadraticCurveTo(w * 0.8, h * 0.5, w * 0.88, h);
    ctx.stroke();
    // White collar w/ subtle gray striping
    ctx.fillStyle = '#D3D6DA';
    ctx.fillRect(0, 0, w, h * 0.065);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h * 0.032);
    // Circular Real Madrid crest w/ crown (left chest)
    ctx.fillStyle = '#F2B705';
    ctx.beginPath();
    ctx.arc(w * 0.69, h * 0.29, w * 0.065, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(w * 0.69, h * 0.29, w * 0.052, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(w * 0.65, h * 0.33);
    ctx.lineTo(w * 0.73, h * 0.25);
    ctx.stroke();
    ctx.fillStyle = '#C8102E';
    ctx.fillRect(w * 0.665, h * 0.195, w * 0.05, h * 0.03);
    // Charcoal adidas 3-bar
    ctx.fillStyle = '#1C1C1C';
    for (let i = 0; i < 3; i += 1) {
      ctx.fillRect(w * 0.24 + i * w * 0.036, h * 0.32 - i * h * 0.024, w * 0.022, h * (0.04 + i * 0.024));
    }
    // Emirates sponsor wordmark
    ctx.fillStyle = '#1C1C1C';
    ctx.font = `900 ${Math.floor(h * 0.065)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Emirates', w * 0.5, h * 0.49);
    ctx.font = `700 ${Math.floor(h * 0.032)}px system-ui, sans-serif`;
    ctx.fillText('FLY BETTER', w * 0.5, h * 0.55);
  } else if (kit.id === 'barcelona') {
    // 5 wide Blaugrana stripes with mid-torso diagonal purple gradient flip
    const count = 5;
    const sw = w / count;
    for (let i = 0; i < count; i += 1) {
      const topBlue = i % 2 === 0;
      const g = ctx.createLinearGradient(0, h * 0.18, 0, h * 0.82);
      if (topBlue) {
        g.addColorStop(0, '#15337A');
        g.addColorStop(0.45, '#5E2762');
        g.addColorStop(0.55, '#5E2762');
        g.addColorStop(1, '#B51B3B');
      } else {
        g.addColorStop(0, '#B51B3B');
        g.addColorStop(0.45, '#5E2762');
        g.addColorStop(0.55, '#5E2762');
        g.addColorStop(1, '#15337A');
      }
      ctx.fillStyle = g;
      ctx.fillRect(i * sw, 0, sw + 1, h);
      // Subtle vertical pinstripes
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(i * sw + sw * 0.48, 0, sw * 0.04, h);
    }
    // Deep blue collar
    ctx.fillStyle = '#15337A';
    ctx.fillRect(0, 0, w, h * 0.07);
    // FCB crest (left chest)
    ctx.fillStyle = '#F6D93B';
    ctx.beginPath();
    ctx.arc(w * 0.69, h * 0.29, w * 0.066, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#B51B3B';
    ctx.fillRect(w * 0.64, h * 0.24, w * 0.05, h * 0.045);
    ctx.fillStyle = '#F2B705';
    ctx.fillRect(w * 0.69, h * 0.24, w * 0.05, h * 0.045);
    ctx.fillStyle = '#15337A';
    ctx.fillRect(w * 0.64, h * 0.29, w * 0.1, h * 0.055);
    // Bright yellow Swoosh
    ctx.strokeStyle = '#F6D93B';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(w * 0.24, h * 0.29);
    ctx.quadraticCurveTo(w * 0.3, h * 0.35, w * 0.39, h * 0.27);
    ctx.stroke();
    // Bright yellow Spotify circle
    ctx.fillStyle = '#F6D93B';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.48, w * 0.095, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#15337A';
    ctx.lineWidth = 6;
    for (let k = -1; k <= 1; k += 1) {
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.52 + k * 14, w * 0.06, -Math.PI * 0.8, -Math.PI * 0.2);
      ctx.stroke();
    }
  } else if (kit.id === 'france') {
    // Deep navy w/ vibrant Game Royal diagonal geometric shards
    ctx.fillStyle = '#1348B8';
    for (let i = -3; i < 8; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * w * 0.22, 0);
      ctx.lineTo(i * w * 0.22 + w * 0.11, 0);
      ctx.lineTo(i * w * 0.22 - w * 0.28, h);
      ctx.lineTo(i * w * 0.22 - w * 0.39, h);
      ctx.closePath();
      ctx.fill();
    }
    // Solid white fold-over polo collar w/ navy placket & red tape
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h * 0.095);
    ctx.fillStyle = '#0E2052';
    ctx.fillRect(w * 0.45, h * 0.075, w * 0.1, h * 0.12);
    ctx.fillStyle = '#C8102E';
    ctx.fillRect(w * 0.485, h * 0.075, w * 0.03, h * 0.09);
    // Metallic copper rooster & 2 stars
    ctx.fillStyle = '#D58B65';
    ctx.beginPath();
    ctx.arc(w * 0.69, h * 0.3, w * 0.055, 0, Math.PI * 2);
    ctx.fill();
    drawStars(ctx, w * 0.69, h * 0.215, 2, '#D58B65', 6);
    ctx.font = `900 ${Math.floor(h * 0.036)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('FFF', w * 0.69, h * 0.39);
    // Metallic copper Swoosh
    ctx.strokeStyle = '#D58B65';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(w * 0.24, h * 0.29);
    ctx.quadraticCurveTo(w * 0.3, h * 0.35, w * 0.39, h * 0.27);
    ctx.stroke();
  } else if (kit.id === 'portugal') {
    // Crimson red w/ undulating tonal ocean-wave lines
    ctx.strokeStyle = '#D25A58';
    ctx.lineWidth = 7;
    for (let y = 26; y < h; y += 32) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const yy = y + Math.sin((x / w) * Math.PI * 4 + y * 0.08) * 10;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    // Emerald green ribbed V-neck collar & hem trim
    ctx.fillStyle = '#0D6E4F';
    ctx.fillRect(0, 0, w, h * 0.068);
    ctx.beginPath();
    ctx.moveTo(w * 0.39, h * 0.06);
    ctx.lineTo(w * 0.61, h * 0.06);
    ctx.lineTo(w * 0.5, h * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(0, h * 0.94, w, h * 0.06);
    // FPF cross crest (left chest)
    ctx.fillStyle = '#0D6E4F';
    ctx.fillRect(w * 0.635, h * 0.24, w * 0.11, h * 0.115);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(w * 0.678, h * 0.24, w * 0.024, h * 0.115);
    ctx.fillRect(w * 0.635, h * 0.285, w * 0.11, h * 0.025);
    ctx.fillStyle = '#F2B705';
    ctx.fillRect(w * 0.672, h * 0.28, w * 0.036, h * 0.036);
    // White Puma cat
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(w * 0.31, h * 0.295, w * 0.06, h * 0.022, -0.22, 0, Math.PI * 2);
    ctx.fill();
  } else if (kit.id === 'germany') {
    // Bold tricolor chevron (black / crimson / gold) with diamond cutouts
    const drawVBand = (yTop: number, bandH: number, col: string) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, yTop);
      ctx.lineTo(w * 0.5, yTop + h * 0.2);
      ctx.lineTo(w, yTop);
      ctx.lineTo(w, yTop + bandH);
      ctx.lineTo(w * 0.5, yTop + bandH + h * 0.2);
      ctx.lineTo(0, yTop + bandH);
      ctx.closePath();
      ctx.fill();
    };
    drawVBand(h * 0.17, h * 0.11, '#111111');
    drawVBand(h * 0.27, h * 0.11, '#C8102E');
    drawVBand(h * 0.37, h * 0.1, '#F2B705');
    // Interlocking white diamonds down center
    ctx.fillStyle = '#FFFFFF';
    for (let i = 0; i < 3; i += 1) {
      const cy = h * (0.4 + i * 0.085);
      ctx.beginPath();
      ctx.moveTo(w * 0.5, cy - 16);
      ctx.lineTo(w * 0.5 + 18, cy);
      ctx.lineTo(w * 0.5, cy + 16);
      ctx.lineTo(w * 0.5 - 18, cy);
      ctx.closePath();
      ctx.fill();
    }
    // Black V-neck collar w/ red piping
    ctx.fillStyle = '#C8102E';
    ctx.fillRect(0, 0, w, h * 0.082);
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 0, w, h * 0.055);
    // DFB circular eagle crest + 4 stars
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(w * 0.69, h * 0.3, w * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 6;
    ctx.stroke();
    drawStars(ctx, w * 0.69, h * 0.21, 4, '#111111', 4.5);
    // White adidas 3-bar over chevron
    ctx.fillStyle = '#FFFFFF';
    for (let i = 0; i < 3; i += 1) {
      ctx.fillRect(w * 0.24 + i * w * 0.036, h * 0.33 - i * h * 0.024, w * 0.022, h * (0.04 + i * 0.024));
    }
  }
}

function paintJerseyBack(ctx: CanvasRenderingContext2D, kit: FootballTeamKit, w: number, h: number) {
  ctx.fillStyle = kit.baseHex;
  ctx.fillRect(0, 0, w, h);

  if (kit.id === 'argentina') {
    const stripeW = w * 0.175;
    for (const x of [w * 0.15, w * 0.5 - stripeW / 2, w * 0.85 - stripeW]) {
      ctx.fillStyle = '#6CC0E5';
      ctx.fillRect(x, 0, stripeW, h);
    }
  } else if (kit.id === 'barcelona') {
    const sw = w / 5;
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#15337A' : '#B51B3B';
      ctx.fillRect(i * sw, 0, sw + 1, h);
    }
  } else if (kit.id === 'france') {
    ctx.fillStyle = '#1348B8';
    ctx.fillRect(0, 0, w, h * 0.22);
  } else if (kit.id === 'portugal') {
    ctx.fillStyle = '#0D6E4F';
    ctx.fillRect(0, h * 0.93, w, h * 0.07);
  } else if (kit.id === 'bangladesh') {
    ctx.fillStyle = '#D9252E';
    ctx.fillRect(0, 0, w, h * 0.06);
  }

  // Player surname
  ctx.font = `900 ${Math.floor(h * 0.092)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (kit.backOutlineHex) {
    ctx.lineWidth = 8;
    ctx.strokeStyle = kit.backOutlineHex;
    ctx.strokeText(kit.starName, w * 0.5, h * 0.23);
  }
  ctx.fillStyle = kit.backNumberHex;
  ctx.fillText(kit.starName, w * 0.5, h * 0.23);

  // Squad number
  ctx.font = `900 ${Math.floor(h * 0.44)}px system-ui, sans-serif`;
  if (kit.backOutlineHex) {
    ctx.lineWidth = 14;
    ctx.strokeStyle = kit.backOutlineHex;
    ctx.strokeText(kit.starNumber, w * 0.5, h * 0.56);
  }
  ctx.fillStyle = kit.backNumberHex;
  ctx.fillText(kit.starNumber, w * 0.5, h * 0.56);
}

/**
 * Generates wrapped 512x512 cylinder torso texture (front at UV 0..0.5, back at 0.5..1).
 */
export function getJerseyTorsoTexture(teamId: FootballTeamId): THREE.CanvasTexture {
  const key = `torso:${teamId}`;
  const existing = texCache.get(key);
  if (existing) return existing;

  const kit = getTeamKit(teamId);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Back half (0..512) and Front half (512..1024) aligned for CylinderGeometry facing +Z
  ctx.save();
  paintJerseyBack(ctx, kit, 512, 512);
  ctx.restore();

  ctx.save();
  ctx.translate(512, 0);
  paintJerseyFront(ctx, kit, 512, 512);
  ctx.restore();

  return markCached(canvas, key);
}

export function getJerseySleeveTexture(teamId: FootballTeamId): THREE.CanvasTexture {
  const key = `sleeve:${teamId}`;
  const existing = texCache.get(key);
  if (existing) return existing;

  const kit = getTeamKit(teamId);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = kit.id === 'barcelona' ? '#15337A' : kit.baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Cuff trim band at bottom
  const cuffColor =
    kit.id === 'argentina'
      ? '#14213D'
      : kit.id === 'brazil'
        ? '#0B6A66'
        : kit.id === 'bangladesh'
          ? '#D9252E'
          : kit.id === 'real-madrid'
            ? '#D3D6DA'
            : kit.id === 'portugal'
              ? '#0D6E4F'
              : kit.id === 'germany'
                ? '#111111'
                : kit.accentHex;
  ctx.fillStyle = cuffColor;
  ctx.fillRect(0, 206, 256, 50);

  // Adidas shoulder 3-stripes
  if (kit.id === 'argentina' || kit.id === 'real-madrid' || kit.id === 'germany') {
    const sCol = kit.id === 'argentina' ? '#14213D' : '#1C1C1C';
    ctx.fillStyle = sCol;
    for (let i = 0; i < 3; i += 1) {
      ctx.fillRect(48 + i * 28, 0, 14, 150);
    }
  }

  return markCached(canvas, key);
}

export function getGoalkeeperJerseyTexture(
  variant: FootballTeamKit['gkVariant']
): THREE.CanvasTexture {
  const key = `gk:${variant}`;
  const existing = texCache.get(key);
  if (existing) return existing;

  const palette = {
    neon_lime: { bg: '#A3E635', dark: '#18181B', num: '#111111' },
    electric_orange: { bg: '#F97316', dark: '#1E293B', num: '#FFFFFF' },
    sky_cyan: { bg: '#06B6D4', dark: '#0F172A', num: '#0F172A' },
  }[variant];

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, 1024, 512);

  // Geometric shoulder blocks
  ctx.fillStyle = palette.dark;
  ctx.fillRect(0, 0, 1024, 42);
  for (let i = 0; i < 12; i += 1) {
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.beginPath();
    ctx.moveTo(i * 95, 42);
    ctx.lineTo(i * 95 + 50, 250);
    ctx.lineTo(i * 95, 460);
    ctx.closePath();
    ctx.fill();
  }

  // Big #1 back number
  ctx.fillStyle = palette.num;
  ctx.font = '900 210px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('1', 256, 290);
  ctx.font = '800 44px system-ui, sans-serif';
  ctx.fillText('GK', 768, 200);

  return markCached(canvas, key);
}

export function getSoccerBallTexture(): THREE.CanvasTexture {
  const key = 'ball:match';
  const existing = texCache.get(key);
  if (existing) return existing;

  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Pearl-white stitched synthetic leather base
  ctx.fillStyle = '#F7F8FA';
  ctx.fillRect(0, 0, w, h);

  // Fine hexagonal micro-grain dimples
  ctx.fillStyle = 'rgba(15, 23, 42, 0.035)';
  for (let y = 0; y < h; y += 16) {
    for (let x = 0; x < w; x += 16) {
      ctx.beginPath();
      ctx.arc(x + ((y / 16) % 2) * 8, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Modern tournament geometric star/pentagon panels
  const panels = [
    [128, 128],
    [384, 128],
    [640, 128],
    [896, 128],
    [0, 384],
    [256, 384],
    [512, 384],
    [768, 384],
    [1024, 384],
    [512, 256],
  ];

  // Connecting metallic gold/slate panel seams
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 5;
  for (let i = 0; i < panels.length; i += 1) {
    const [x1, y1] = panels[i];
    for (let j = i + 1; j < panels.length; j += 1) {
      const [x2, y2] = panels[j];
      if (Math.hypot(x2 - x1, y2 - y1) < 340) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }
  }

  // Dark obsidian pentagon patches with gold championship rim
  for (const [x, y] of panels) {
    ctx.beginPath();
    for (let i = 0; i < 5; i += 1) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const px = x + Math.cos(a) * 58;
      const py = y + Math.sin(a) * 50;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const g = ctx.createRadialGradient(x - 14, y - 14, 8, x, y, 60);
    g.addColorStop(0, '#334155');
    g.addColorStop(1, '#0B0F19');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#D4AF37';
    ctx.stroke();
  }

  return markCached(canvas, key);
}

export function getSoccerBallBumpTexture(): THREE.CanvasTexture {
  const key = 'ball:bump';
  const existing = texCache.get(key);
  if (existing) return existing;

  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#E5E7EB';
  ctx.fillRect(0, 0, w, h);

  // Subtle leather dimples
  ctx.fillStyle = '#CFCFD4';
  for (let y = 0; y < h; y += 8) {
    for (let x = 0; x < w; x += 8) {
      ctx.fillRect(x + ((y / 8) % 2) * 4, y, 2, 2);
    }
  }

  // Deep seam grooves matching panel layout
  const panels = [
    [64, 64],
    [192, 64],
    [320, 64],
    [448, 64],
    [0, 192],
    [128, 192],
    [256, 192],
    [384, 192],
    [512, 192],
    [256, 128],
  ];
  ctx.strokeStyle = '#333333';
  ctx.lineWidth = 4;
  for (let i = 0; i < panels.length; i += 1) {
    const [x1, y1] = panels[i];
    for (let j = i + 1; j < panels.length; j += 1) {
      const [x2, y2] = panels[j];
      if (Math.hypot(x2 - x1, y2 - y1) < 170) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }
  }
  for (const [x, y] of panels) {
    ctx.beginPath();
    for (let i = 0; i < 5; i += 1) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const px = x + Math.cos(a) * 29;
      const py = y + Math.sin(a) * 25;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = '#18181B';
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  return markCached(canvas, key);
}

export function getClothBumpTexture(): THREE.CanvasTexture {
  const key = 'cloth:bump';
  const existing = texCache.get(key);
  if (existing) return existing;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Athletic micro-mesh jersey knit pattern
  for (let y = 0; y < size; y += 6) {
    for (let x = 0; x < size; x += 6) {
      ctx.fillStyle = (x + y) % 12 === 0 ? '#A8A8A8' : '#5E5E5E';
      ctx.fillRect(x, y, 3, 3);
    }
  }

  const tex = markCached(canvas, key);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

export function getPitchBumpTexture(): THREE.CanvasTexture {
  const key = 'pitch:bump';
  const existing = texCache.get(key);
  if (existing) return existing;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 12000; i += 1) {
    const shade = 70 + Math.floor(Math.random() * 115);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 4);
  }

  const tex = markCached(canvas, key);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

export function getGoalNetTexture(): THREE.CanvasTexture {
  const key = 'goal:net';
  const existing = texCache.get(key);
  if (existing) return existing;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.94)';
  ctx.lineWidth = 5;

  const step = 32;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Knotted cord intersections
  ctx.fillStyle = 'rgba(255,255,255,0.98)';
  for (let y = 0; y <= size; y += step) {
    for (let x = 0; x <= size; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = markCached(canvas, key);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 3.5);
  return tex;
}

export function getStadiumLedTexture(): THREE.CanvasTexture {
  const key = 'stadium:led';
  const existing = texCache.get(key);
  if (existing) return existing;

  const w = 1024;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, '#0C4A6E');
  g.addColorStop(0.28, '#0284C7');
  g.addColorStop(0.5, '#0F172A');
  g.addColorStop(0.75, '#D92D20');
  g.addColorStop(1, '#0C4A6E');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle diagonal speed stripes
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let x = -60; x < w + 60; x += 90) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 36, 0);
    ctx.lineTo(x - 10, h);
    ctx.lineTo(x - 46, h);
    ctx.closePath();
    ctx.fill();
  }

  ctx.font = '900 italic 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('QR DINE CUP 2026  ★  LIVE 3D SHOOTOUT  ★', w * 0.5, h * 0.5);

  // Digital pixel scanlines
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < h; y += 6) {
    ctx.fillRect(0, y, w, 2);
  }

  const tex = markCached(canvas, key);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2.2, 1);
  return tex;
}

export function getPlayerFaceTexture(skinHex: string, hairHex: string): THREE.CanvasTexture {
  const key = `face:${skinHex}:${hairHex}`;
  const existing = texCache.get(key);
  if (existing) return existing;

  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, w, h);

  // Face features centered on front (+Z mapped at UV x=0.5 -> 256)
  const cx = 256;
  const cy = 128;

  // Soft cheek/jaw contour
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  ctx.beginPath();
  ctx.ellipse(cx - 46, cy + 16, 22, 14, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 46, cy + 16, 22, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyebrows
  ctx.strokeStyle = hairHex;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 42, cy - 22);
  ctx.lineTo(cx - 16, cy - 18);
  ctx.moveTo(cx + 42, cy - 22);
  ctx.lineTo(cx + 16, cy - 18);
  ctx.stroke();

  // Eyes
  for (const ex of [cx - 28, cx + 28]) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(ex, cy - 4, 11, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E1B18';
    ctx.beginPath();
    ctx.arc(ex, cy - 4, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex + 2, cy - 6, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nose bridge shading
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 12);
  ctx.lineTo(cx - 2, cy + 16);
  ctx.lineTo(cx + 5, cy + 19);
  ctx.stroke();

  // Confident athletic mouth
  ctx.strokeStyle = 'rgba(130, 55, 45, 0.72)';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(cx, cy + 28, 16, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();

  // Subtle stubble / jawline
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  ctx.fillRect(cx - 38, cy + 52, 76, 26);

  return markCached(canvas, key);
}

export function getTeamSocksTexture(teamId: FootballTeamId): THREE.CanvasTexture {
  const key = `socks:${teamId}`;
  const existing = texCache.get(key);
  if (existing) return existing;

  const kit = getTeamKit(teamId);
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = kit.socksHex;
  ctx.fillRect(0, 0, w, h);

  // Authentic top turnover stripe bands
  ctx.fillStyle = kit.accentHex;
  ctx.fillRect(0, 14, w, 26);
  ctx.fillStyle = kit.shortsHex === kit.socksHex ? '#FFFFFF' : kit.shortsHex;
  ctx.fillRect(0, 44, w, 12);

  // Subtle vertical rib knit
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let x = 0; x < w; x += 8) {
    ctx.fillRect(x, 0, 2, h);
  }

  return markCached(canvas, key);
}

export function getStadiumPitchTexture(): THREE.CanvasTexture {
  const key = 'pitch:night';
  const existing = texCache.get(key);
  if (existing) return existing;

  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Mowed alternating turf stripes
  const stripeCount = 12;
  const sh = size / stripeCount;
  for (let i = 0; i < stripeCount; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#1E7A38' : '#258F42';
    ctx.fillRect(0, i * sh, size, sh + 1);
  }

  // Subtle turf grain
  for (let i = 0; i < 9000; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 3);
  }

  // Crisp white pitch markings
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 7;

  // Goal line
  ctx.beginPath();
  ctx.moveTo(40, 210);
  ctx.lineTo(size - 40, 210);
  ctx.stroke();

  // Penalty box (18-yard)
  ctx.strokeRect(180, 210, size - 360, 420);

  // 6-yard box
  ctx.strokeRect(350, 210, size - 700, 155);

  // Penalty spot
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(size / 2, 488, 9, 0, Math.PI * 2);
  ctx.fill();

  // Penalty arc
  ctx.beginPath();
  ctx.arc(size / 2, 488, 175, Math.PI * 0.2, Math.PI * 0.8);
  ctx.stroke();

  return markCached(canvas, key);
}

/**
 * Generates a crisp front jersey preview PNG data URL for the Team Picker UI.
 * Safe during SSR (returns empty string when `document` is unavailable).
 */
export function renderJerseyPreviewDataUrl(teamId: FootballTeamId): string {
  if (typeof document === 'undefined') return '';
  const existing = previewCache.get(teamId);
  if (existing) return existing;

  const kit = getTeamKit(teamId);
  const w = 180;
  const h = 200;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Draw sleeves
  const sleeveCol = kit.id === 'barcelona' ? '#15337A' : kit.baseHex;
  const cuffCol =
    kit.id === 'argentina'
      ? '#14213D'
      : kit.id === 'brazil'
        ? '#0B6A66'
        : kit.id === 'bangladesh'
          ? '#D9252E'
          : kit.id === 'portugal'
            ? '#0D6E4F'
            : kit.id === 'germany'
              ? '#111111'
              : kit.accentHex;

  // Left sleeve
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(42, 24);
  ctx.lineTo(8, 66);
  ctx.lineTo(30, 96);
  ctx.lineTo(50, 74);
  ctx.closePath();
  ctx.fillStyle = sleeveCol;
  ctx.fill();
  ctx.strokeStyle = cuffCol;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(8, 66);
  ctx.lineTo(30, 96);
  ctx.stroke();
  ctx.restore();

  // Right sleeve
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(138, 24);
  ctx.lineTo(172, 66);
  ctx.lineTo(150, 96);
  ctx.lineTo(130, 74);
  ctx.closePath();
  ctx.fillStyle = sleeveCol;
  ctx.fill();
  ctx.strokeStyle = cuffCol;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(172, 66);
  ctx.lineTo(150, 96);
  ctx.stroke();
  ctx.restore();

  // Clip torso silhouette
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(42, 22);
  ctx.lineTo(138, 22);
  ctx.lineTo(138, 186);
  ctx.quadraticCurveTo(90, 194, 42, 186);
  ctx.closePath();
  ctx.clip();

  ctx.translate(42, 22);
  paintJerseyFront(ctx, kit, 96, 168);
  ctx.restore();

  // Subtle silhouette border for white kits
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(42, 22);
  ctx.lineTo(138, 22);
  ctx.lineTo(138, 186);
  ctx.quadraticCurveTo(90, 194, 42, 186);
  ctx.closePath();
  ctx.stroke();

  const url = canvas.toDataURL('image/png');
  previewCache.set(teamId, url);
  return url;
}
