import {
  CANVAS_H,
  CANVAS_W,
  FIXTURE_MAX_H,
  FIXTURE_MAX_W,
  FIXTURE_MIN_H,
  FIXTURE_MIN_W,
  TABLE_MAX_SIZE,
  TABLE_MIN_SIZE,
  clamp,
  selectionKey,
  type AlignMode,
  type DistributeAxis,
  type FixtureKind,
  type FloorFixture,
  type FloorTable,
  type Geometry,
  type LayerMetaMap,
  type LayoutSnapshot,
  type MatchSizeDim,
  type SelectionItem,
} from './types';

export interface VisualBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
  visW: number;
  visH: number;
  cx: number;
  cy: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function normalizeAngle(deg: number): number {
  const rounded = Math.round(deg);
  return ((rounded % 360) + 360) % 360;
}

export function snapValue(v: number, step: number): number {
  if (step <= 0) return Math.round(v);
  return Math.round(v / step) * step;
}

export function rotatedHalfExtents(w: number, h: number, r: number): { halfW: number; halfH: number } {
  const rad = (r * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  return {
    halfW: (absCos * w + absSin * h) / 2,
    halfH: (absSin * w + absCos * h) / 2,
  };
}

export function getVisualBounds(g: Geometry): VisualBounds {
  const { halfW, halfH } = rotatedHalfExtents(g.w, g.h, g.r);
  const cx = g.x + g.w / 2;
  const cy = g.y + g.h / 2;
  return {
    left: cx - halfW,
    top: cy - halfH,
    right: cx + halfW,
    bottom: cy + halfH,
    visW: halfW * 2,
    visH: halfH * 2,
    cx,
    cy,
  };
}

export function clampRotatedPos(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  canvasW = CANVAS_W,
  canvasH = CANVAS_H
): { x: number; y: number } {
  const { halfW, halfH } = rotatedHalfExtents(w, h, r);
  const minX = Math.round(halfW - w / 2);
  const maxX = Math.round(canvasW - halfW - w / 2);
  const minY = Math.round(halfH - h / 2);
  const maxY = Math.round(canvasH - halfH - h / 2);
  return {
    x: minX <= maxX ? clamp(Math.round(x), minX, maxX) : Math.round(canvasW / 2 - w / 2),
    y: minY <= maxY ? clamp(Math.round(y), minY, maxY) : Math.round(canvasH / 2 - h / 2),
  };
}

export function getItemGeo(draft: LayoutSnapshot, item: SelectionItem): Geometry | null {
  return item.kind === 'table' ? draft.tables[item.id] ?? null : draft.fixtures[item.id] ?? null;
}

export function cloneSnapshot(snapshot: LayoutSnapshot): LayoutSnapshot {
  const tables: Record<string, Geometry> = {};
  const fixtures: Record<string, Geometry> = {};
  for (const [id, g] of Object.entries(snapshot.tables)) tables[id] = { ...g };
  for (const [id, g] of Object.entries(snapshot.fixtures)) fixtures[id] = { ...g };
  return { tables, fixtures };
}

export function getSelectionBounds(items: SelectionItem[], draft: LayoutSnapshot): VisualBounds | null {
  let minL = Infinity;
  let minT = Infinity;
  let maxR = -Infinity;
  let maxB = -Infinity;
  let count = 0;

  for (const item of items) {
    const g = getItemGeo(draft, item);
    if (!g) continue;
    const vb = getVisualBounds(g);
    minL = Math.min(minL, vb.left);
    minT = Math.min(minT, vb.top);
    maxR = Math.max(maxR, vb.right);
    maxB = Math.max(maxB, vb.bottom);
    count++;
  }

  if (count === 0) return null;
  const visW = maxR - minL;
  const visH = maxB - minT;
  return {
    left: minL,
    top: minT,
    right: maxR,
    bottom: maxB,
    visW,
    visH,
    cx: minL + visW / 2,
    cy: minT + visH / 2,
  };
}

export function normalizeRect(x1: number, y1: number, x2: number, y2: number): Rect {
  const left = Math.min(x1, x2);
  const top = Math.min(y1, y2);
  return {
    x: left,
    y: top,
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
  };
}

export function rectsIntersect(a: VisualBounds, r: Rect): boolean {
  const rRight = r.x + r.w;
  const rBottom = r.y + r.h;
  return a.left < rRight && a.right > r.x && a.top < rBottom && a.bottom > r.y;
}

export function itemsInMarquee(
  rect: Rect,
  tables: FloorTable[],
  fixtures: FloorFixture[],
  draft: LayoutSnapshot,
  layerMeta: LayerMetaMap = {}
): SelectionItem[] {
  const found: SelectionItem[] = [];
  for (const t of tables) {
    const key = selectionKey({ kind: 'table', id: t.id });
    const meta = layerMeta[key];
    if (meta?.hidden || meta?.locked) continue;
    const g = draft.tables[t.id];
    if (!g) continue;
    if (rectsIntersect(getVisualBounds(g), rect)) {
      found.push({ kind: 'table', id: t.id });
    }
  }
  for (const f of fixtures) {
    const key = selectionKey({ kind: 'fixture', id: f.id });
    const meta = layerMeta[key];
    if (meta?.hidden || meta?.locked) continue;
    const g = draft.fixtures[f.id];
    if (!g) continue;
    if (rectsIntersect(getVisualBounds(g), rect)) {
      found.push({ kind: 'fixture', id: f.id });
    }
  }
  return found;
}

export function alignSelection(
  items: SelectionItem[],
  draft: LayoutSnapshot,
  mode: AlignMode
): LayoutSnapshot {
  const valid = items
    .map((item) => {
      const g = getItemGeo(draft, item);
      return g ? { item, g, vb: getVisualBounds(g) } : null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  if (valid.length === 0) return draft;
  const next = cloneSnapshot(draft);

  // Single item aligns against the artboard canvas itself (just like Photoshop).
  const refLeft = valid.length === 1 ? 0 : Math.min(...valid.map((v) => v.vb.left));
  const refRight = valid.length === 1 ? CANVAS_W : Math.max(...valid.map((v) => v.vb.right));
  const refTop = valid.length === 1 ? 0 : Math.min(...valid.map((v) => v.vb.top));
  const refBottom = valid.length === 1 ? CANVAS_H : Math.max(...valid.map((v) => v.vb.bottom));
  const refCx = (refLeft + refRight) / 2;
  const refCy = (refTop + refBottom) / 2;

  for (const { item, g, vb } of valid) {
    let targetCx = vb.cx;
    let targetCy = vb.cy;

    switch (mode) {
      case 'left':
        targetCx = refLeft + vb.visW / 2;
        break;
      case 'centerH':
        targetCx = refCx;
        break;
      case 'right':
        targetCx = refRight - vb.visW / 2;
        break;
      case 'top':
        targetCy = refTop + vb.visH / 2;
        break;
      case 'centerV':
        targetCy = refCy;
        break;
      case 'bottom':
        targetCy = refBottom - vb.visH / 2;
        break;
    }

    const rawX = Math.round(targetCx - g.w / 2);
    const rawY = Math.round(targetCy - g.h / 2);
    const clamped = clampRotatedPos(rawX, rawY, g.w, g.h, g.r);
    const targetMap = item.kind === 'table' ? next.tables : next.fixtures;
    targetMap[item.id] = { ...g, x: clamped.x, y: clamped.y };
  }

  return next;
}

export function distributeSelection(
  items: SelectionItem[],
  draft: LayoutSnapshot,
  axis: DistributeAxis
): LayoutSnapshot {
  const valid = items
    .map((item) => {
      const g = getItemGeo(draft, item);
      return g ? { item, g, vb: getVisualBounds(g) } : null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  if (valid.length < 3) return draft;
  const next = cloneSnapshot(draft);

  if (axis === 'h') {
    const sorted = [...valid].sort((a, b) => a.vb.cx - b.vb.cx);
    const first = sorted[0].vb.left;
    const last = sorted[sorted.length - 1].vb.right;
    const totalW = sorted.reduce((acc, s) => acc + s.vb.visW, 0);
    const gap = (last - first - totalW) / (sorted.length - 1);
    let cursor = first;
    for (const entry of sorted) {
      const targetCx = cursor + entry.vb.visW / 2;
      const clamped = clampRotatedPos(
        Math.round(targetCx - entry.g.w / 2),
        entry.g.y,
        entry.g.w,
        entry.g.h,
        entry.g.r
      );
      const map = entry.item.kind === 'table' ? next.tables : next.fixtures;
      map[entry.item.id] = { ...entry.g, x: clamped.x, y: clamped.y };
      cursor += entry.vb.visW + gap;
    }
  } else {
    const sorted = [...valid].sort((a, b) => a.vb.cy - b.vb.cy);
    const first = sorted[0].vb.top;
    const last = sorted[sorted.length - 1].vb.bottom;
    const totalH = sorted.reduce((acc, s) => acc + s.vb.visH, 0);
    const gap = (last - first - totalH) / (sorted.length - 1);
    let cursor = first;
    for (const entry of sorted) {
      const targetCy = cursor + entry.vb.visH / 2;
      const clamped = clampRotatedPos(
        entry.g.x,
        Math.round(targetCy - entry.g.h / 2),
        entry.g.w,
        entry.g.h,
        entry.g.r
      );
      const map = entry.item.kind === 'table' ? next.tables : next.fixtures;
      map[entry.item.id] = { ...entry.g, x: clamped.x, y: clamped.y };
      cursor += entry.vb.visH + gap;
    }
  }

  return next;
}

export function matchSelectionSize(
  items: SelectionItem[],
  draft: LayoutSnapshot,
  dim: MatchSizeDim
): LayoutSnapshot {
  if (items.length < 2) return draft;
  const refGeo = getItemGeo(draft, items[0]);
  if (!refGeo) return draft;

  const next = cloneSnapshot(draft);
  for (let i = 1; i < items.length; i++) {
    const item = items[i];
    const g = getItemGeo(next, item);
    if (!g) continue;
    const isTable = item.kind === 'table';
    const minW = isTable ? TABLE_MIN_SIZE : FIXTURE_MIN_W;
    const maxW = isTable ? TABLE_MAX_SIZE : FIXTURE_MAX_W;
    const minH = isTable ? TABLE_MIN_SIZE : FIXTURE_MIN_H;
    const maxH = isTable ? TABLE_MAX_SIZE : FIXTURE_MAX_H;

    const nw = dim === 'w' || dim === 'both' ? clamp(Math.round(refGeo.w), minW, maxW) : g.w;
    const nh = dim === 'h' || dim === 'both' ? clamp(Math.round(refGeo.h), minH, maxH) : g.h;
    const cx = g.x + g.w / 2;
    const cy = g.y + g.h / 2;
    const clamped = clampRotatedPos(Math.round(cx - nw / 2), Math.round(cy - nh / 2), nw, nh, g.r);
    const map = isTable ? next.tables : next.fixtures;
    map[item.id] = { ...g, x: clamped.x, y: clamped.y, w: nw, h: nh };
  }
  return next;
}

export function computeWallDrawGeometry(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  kind: FixtureKind,
  snapStep: number,
  shiftKey: boolean
): Geometry {
  const sx = snapStep > 0 ? snapValue(startX, snapStep) : Math.round(startX);
  const sy = snapStep > 0 ? snapValue(startY, snapStep) : Math.round(startY);
  const ex = snapStep > 0 ? snapValue(endX, snapStep) : Math.round(endX);
  const ey = snapStep > 0 ? snapValue(endY, snapStep) : Math.round(endY);

  if (kind === 'wall' || kind === 'door') {
    const dx = ex - sx;
    const dy = ey - sy;
    const rawLen = Math.hypot(dx, dy);
    let angleDeg = rawLen > 0.5 ? (Math.atan2(dy, dx) * 180) / Math.PI : 0;
    if (shiftKey) {
      angleDeg = Math.round(angleDeg / 45) * 45;
    }
    const r = normalizeAngle(angleDeg);
    const w = clamp(Math.round(rawLen), FIXTURE_MIN_W, FIXTURE_MAX_W);
    const h = kind === 'wall' ? 14 : 18;
    const rad = (r * Math.PI) / 180;
    const midX = sx + Math.cos(rad) * (w / 2);
    const midY = sy + Math.sin(rad) * (w / 2);
    const pos = clampRotatedPos(Math.round(midX - w / 2), Math.round(midY - h / 2), w, h, r);
    return { x: pos.x, y: pos.y, w, h, r };
  }

  const rect = normalizeRect(sx, sy, ex, ey);
  const w = clamp(Math.round(rect.w), FIXTURE_MIN_W, FIXTURE_MAX_W);
  const h = clamp(Math.round(rect.h), FIXTURE_MIN_H, FIXTURE_MAX_H);
  const pos = clampRotatedPos(Math.round(rect.x), Math.round(rect.y), w, h, 0);
  return { x: pos.x, y: pos.y, w, h, r: 0 };
}

export function computeAngleFromPointer(
  centerX: number,
  centerY: number,
  pointerX: number,
  pointerY: number,
  shiftKey: boolean
): number {
  // Top rotation handle sits at -90 degrees relative to +X axis
  const rawDeg = (Math.atan2(pointerY - centerY, pointerX - centerX) * 180) / Math.PI + 90;
  const snapped = shiftKey ? Math.round(rawDeg / 15) * 15 : rawDeg;
  return normalizeAngle(snapped);
}
