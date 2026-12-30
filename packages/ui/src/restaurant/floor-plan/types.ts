import type React from 'react';
import {
  DoorOpen,
  ChefHat,
  Wine,
  CreditCard,
  Square,
  Columns2,
  Minus,
} from 'lucide-react';

export interface FloorZone {
  id: string;
  name: string;
  sort_order?: number;
}

export interface FloorTable {
  id: string;
  zone_id: string | null;
  table_number: string;
  display_name: string;
  seats_count: number;
  shape: 'round' | 'square' | 'rectangle';
  status: 'available' | 'occupied' | 'ordering' | 'needs_service' | 'closed' | string;
  pos_x: number | null;
  pos_y: number | null;
  width: number | null;
  height: number | null;
  rotation_deg: number | null;
  assigned_waiter_user_id: string | null;
  waiter_name: string | null;
  waiter_email: string | null;
  opaque_code: string | null;
  token_version: number | null;
  open_session_id?: string | null;
}

export type FixtureKind = 'wall' | 'door' | 'kitchen' | 'bar' | 'cashier' | 'restroom' | 'pillar';

export interface FloorFixture {
  id: string;
  zone_id: string | null;
  kind: FixtureKind;
  label: string;
  pos_x: number;
  pos_y: number;
  width: number;
  height: number;
  rotation_deg: number;
}

export interface StaffMember {
  user_id: string;
  role_code: string;
  full_name: string | null;
  email: string;
}

export interface Geometry {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

export interface LayoutSnapshot {
  tables: Record<string, Geometry>;
  fixtures: Record<string, Geometry>;
}

export interface HistoryEntry {
  id: string;
  label: string;
  timestamp: number;
  snapshot: LayoutSnapshot;
}

export type ToolId = 'move' | 'marquee' | 'hand' | 'zoom' | 'table' | 'wall' | 'eyedropper';

export interface SelectionItem {
  kind: 'table' | 'fixture';
  id: string;
}

export type CanvasBackdrop = 'paper' | 'blueprint' | 'dark' | 'checker';

export interface CustomGuide {
  id: string;
  axis: 'v' | 'h';
  pos: number;
}

export interface LayerMeta {
  hidden?: boolean;
  locked?: boolean;
  opacity?: number;
  zIndex?: number;
}

export type LayerMetaMap = Record<string, LayerMeta>;

export type AlignMode = 'left' | 'centerH' | 'right' | 'top' | 'centerV' | 'bottom';
export type DistributeAxis = 'h' | 'v';
export type MatchSizeDim = 'w' | 'h' | 'both';

export const CANVAS_W = 960;
export const CANVAS_H = 600;
export const ALIGN_THRESHOLD = 7;
export const RULER_SIZE = 20;

export const TABLE_MIN_SIZE = 48;
export const TABLE_MAX_SIZE = 400;
export const FIXTURE_MIN_W = 8;
export const FIXTURE_MAX_W = 960;
export const FIXTURE_MIN_H = 8;
export const FIXTURE_MAX_H = 620;

export const WAITER_PALETTE = [
  { bg: '#DBEAFE', border: '#2563EB', text: '#1E40AF' },
  { bg: '#DCFCE7', border: '#16A34A', text: '#166534' },
  { bg: '#FEF3C7', border: '#D97706', text: '#92400E' },
  { bg: '#F3E8FF', border: '#9333EA', text: '#6B21A8' },
  { bg: '#FCE7F3', border: '#DB2777', text: '#9D174D' },
  { bg: '#CCFBF1', border: '#0D9488', text: '#115E59' },
  { bg: '#FFEDD5', border: '#EA580C', text: '#9A3412' },
];

export const TABLE_PRESETS: Array<{
  label: string;
  short: string;
  seats: number;
  shape: 'round' | 'square' | 'rectangle';
  w: number;
  h: number;
}> = [
  { label: '2-Top Round', short: '2p Round', seats: 2, shape: 'round', w: 80, h: 80 },
  { label: '4-Top Square', short: '4p Square', seats: 4, shape: 'square', w: 96, h: 96 },
  { label: '6-Top Rect', short: '6p Rect', seats: 6, shape: 'rectangle', w: 144, h: 88 },
  { label: '8-Top Banquet', short: '8p Banquet', seats: 8, shape: 'rectangle', w: 184, h: 96 },
];

export const TABLE_SIZE_PRESETS: Array<{ label: string; w: number; h: number }> = [
  { label: 'S', w: 72, h: 72 },
  { label: 'M', w: 96, h: 96 },
  { label: 'L', w: 144, h: 96 },
  { label: 'XL', w: 192, h: 104 },
];

export const FIXTURE_SIZE_PRESETS: Array<{ label: string; w: number; h: number }> = [
  { label: 'Wall H', w: 192, h: 14 },
  { label: 'Wall V', w: 14, h: 160 },
  { label: 'Compact', w: 96, h: 48 },
  { label: 'Wide', w: 200, h: 56 },
];

export const FIXTURE_PRESETS: Array<{
  kind: FixtureKind;
  label: string;
  w: number;
  h: number;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { kind: 'wall', label: 'Wall', w: 168, h: 14, icon: Minus },
  { kind: 'door', label: 'Entrance', w: 88, h: 18, icon: DoorOpen },
  { kind: 'kitchen', label: 'Kitchen Pass', w: 192, h: 56, icon: ChefHat },
  { kind: 'bar', label: 'Bar Counter', w: 176, h: 48, icon: Wine },
  { kind: 'cashier', label: 'Cashier', w: 112, h: 48, icon: CreditCard },
  { kind: 'restroom', label: 'Restroom', w: 96, h: 64, icon: Square },
  { kind: 'pillar', label: 'Pillar', w: 32, h: 32, icon: Columns2 },
];

export const TOOL_META: Record<ToolId, { label: string; shortcut: string; hint: string }> = {
  move: {
    label: 'Move / Transform',
    shortcut: 'V',
    hint: 'Click/drag objects · Drag empty space to marquee · Drag top handle to rotate',
  },
  marquee: {
    label: 'Marquee Select',
    shortcut: 'M',
    hint: 'Drag a selection box across tables & fixtures · Shift adds to selection',
  },
  hand: {
    label: 'Hand Pan',
    shortcut: 'H',
    hint: 'Drag to pan the artboard · Hold Space anywhere for temporary Hand tool',
  },
  zoom: {
    label: 'Zoom',
    shortcut: 'Z',
    hint: 'Click to zoom in · Alt+click to zoom out · Ctrl+Wheel anywhere',
  },
  table: {
    label: 'Stamp Table',
    shortcut: 'T',
    hint: 'Click anywhere on the floor plan to place the selected table preset',
  },
  wall: {
    label: 'Draw Wall / Fixture',
    shortcut: 'W',
    hint: 'Click and drag to draw walls or fixtures · Hold Shift to snap 45° angle',
  },
  eyedropper: {
    label: 'Waiter Eyedropper',
    shortcut: 'I',
    hint: 'Click a table to paint the active waiter · Alt+click picks a table’s waiter',
  },
};

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function selectionKey(item: SelectionItem): string {
  return `${item.kind}:${item.id}`;
}

export function parseSelectionKey(key: string): SelectionItem | null {
  if (key.startsWith('table:')) return { kind: 'table', id: key.slice(6) };
  if (key.startsWith('fixture:')) return { kind: 'fixture', id: key.slice(8) };
  return null;
}

export function getInitials(name: string | null | undefined, email?: string | null): string {
  const src = (name || email || '?').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

export function getWaiterColor(userId: string | null | undefined, staffList: StaffMember[]) {
  if (!userId) return { bg: '#F4F4F5', border: '#A1A1AA', text: '#52525B' };
  const idx = staffList.findIndex((s) => s.user_id === userId);
  return WAITER_PALETTE[(idx >= 0 ? idx : 0) % WAITER_PALETTE.length];
}

export function tableStatusColors(status: string): { bg: string; border: string } {
  switch (status) {
    case 'occupied':
      return { bg: '#FEF3C7', border: '#D97706' };
    case 'ordering':
      return { bg: '#E0F2FE', border: '#0284C7' };
    case 'needs_service':
      return { bg: '#FFE4E6', border: '#E11D48' };
    case 'closed':
      return { bg: '#F4F4F5', border: '#A1A1AA' };
    default:
      return { bg: '#FFFFFF', border: '#D4D4D8' };
  }
}

export function fixtureStyle(kind: FixtureKind): string {
  switch (kind) {
    case 'wall':
      return 'bg-zinc-800 border-zinc-950 text-zinc-200';
    case 'door':
      return 'bg-amber-100/95 border-dashed border-amber-500 text-amber-950';
    case 'kitchen':
      return 'bg-orange-100 border-orange-400 text-orange-950';
    case 'bar':
      return 'bg-stone-200 border-stone-500 text-stone-900';
    case 'cashier':
      return 'bg-sky-100 border-sky-400 text-sky-950';
    case 'restroom':
      return 'bg-zinc-200 border-zinc-400 text-zinc-900';
    case 'pillar':
      return 'bg-zinc-600 border-zinc-900 text-white';
  }
}

export function fixtureCanvasColors(kind: FixtureKind): { fill: string; stroke: string; text: string; dashed?: boolean } {
  switch (kind) {
    case 'wall':
      return { fill: '#27272A', stroke: '#09090B', text: '#E4E4E7' };
    case 'door':
      return { fill: '#FEF3C7', stroke: '#F59E0B', text: '#78350F', dashed: true };
    case 'kitchen':
      return { fill: '#FFEDD5', stroke: '#FB923C', text: '#7C2D12' };
    case 'bar':
      return { fill: '#E7E5E4', stroke: '#78716C', text: '#1C1917' };
    case 'cashier':
      return { fill: '#E0F2FE', stroke: '#38BDF8', text: '#0C4A6E' };
    case 'restroom':
      return { fill: '#E4E4E7', stroke: '#A1A1AA', text: '#18181B' };
    case 'pillar':
      return { fill: '#52525B', stroke: '#18181B', text: '#FFFFFF' };
  }
}

export function computeChairPositions(shape: 'round' | 'square' | 'rectangle', w: number, h: number, seats: number) {
  const count = Math.max(0, Math.min(20, seats));
  const chairs: Array<{ x: number; y: number; w: number; h: number; r: number }> = [];
  if (count === 0) return chairs;

  const chairW = 14;
  const chairH = 7;
  const gap = 5;

  if (shape === 'round') {
    const rx = w / 2 + gap + chairH / 2;
    const ry = h / 2 + gap + chairH / 2;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      chairs.push({
        x: w / 2 + Math.cos(angle) * rx - chairW / 2,
        y: h / 2 + Math.sin(angle) * ry - chairH / 2,
        w: chairW,
        h: chairH,
        r: (angle * 180) / Math.PI + 90,
      });
    }
    return chairs;
  }

  const isRect = shape === 'rectangle' && w > h * 1.15;
  let top = 0;
  let bottom = 0;
  let left = 0;
  let right = 0;

  if (count === 1) top = 1;
  else if (count === 2) {
    top = 1;
    bottom = 1;
  } else if (count === 3) {
    top = 1;
    bottom = 1;
    left = 1;
  } else if (isRect) {
    if (count >= 6) {
      left = 1;
      right = 1;
      const rem = count - 2;
      top = Math.ceil(rem / 2);
      bottom = Math.floor(rem / 2);
    } else {
      top = Math.ceil(count / 2);
      bottom = Math.floor(count / 2);
    }
  } else {
    const base = Math.floor(count / 4);
    const rem = count % 4;
    top = base + (rem > 0 ? 1 : 0);
    bottom = base + (rem > 1 ? 1 : 0);
    left = base + (rem > 2 ? 1 : 0);
    right = base;
  }

  for (let i = 0; i < top; i++) {
    chairs.push({ x: ((i + 1) / (top + 1)) * w - chairW / 2, y: -gap - chairH, w: chairW, h: chairH, r: 0 });
  }
  for (let i = 0; i < bottom; i++) {
    chairs.push({ x: ((i + 1) / (bottom + 1)) * w - chairW / 2, y: h + gap, w: chairW, h: chairH, r: 0 });
  }
  for (let i = 0; i < left; i++) {
    chairs.push({ x: -gap - chairH, y: ((i + 1) / (left + 1)) * h - chairW / 2, w: chairH, h: chairW, r: 0 });
  }
  for (let i = 0; i < right; i++) {
    chairs.push({ x: w + gap, y: ((i + 1) / (right + 1)) * h - chairW / 2, w: chairH, h: chairW, r: 0 });
  }
  return chairs;
}

export function buildSnapshot(tables: FloorTable[], fixtures: FloorFixture[]): LayoutSnapshot {
  const tMap: LayoutSnapshot['tables'] = {};
  tables.forEach((t, idx) => {
    const col = idx % 5;
    const row = Math.floor(idx / 5);
    tMap[t.id] = {
      x: t.pos_x ?? 64 + col * 168,
      y: t.pos_y ?? 80 + row * 152,
      w: t.width ?? (t.shape === 'rectangle' ? 144 : 96),
      h: t.height ?? 96,
      r: ((t.rotation_deg ?? 0) % 360 + 360) % 360,
    };
  });
  const fMap: LayoutSnapshot['fixtures'] = {};
  for (const f of fixtures) {
    fMap[f.id] = {
      x: f.pos_x,
      y: f.pos_y,
      w: f.width,
      h: f.height,
      r: ((f.rotation_deg ?? 0) % 360 + 360) % 360,
    };
  }
  return { tables: tMap, fixtures: fMap };
}
