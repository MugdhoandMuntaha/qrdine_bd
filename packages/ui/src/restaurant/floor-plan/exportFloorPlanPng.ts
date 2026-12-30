import {
  CANVAS_H,
  CANVAS_W,
  computeChairPositions,
  fixtureCanvasColors,
  getInitials,
  getWaiterColor,
  selectionKey,
  tableStatusColors,
  type CanvasBackdrop,
  type FloorFixture,
  type FloorTable,
  type LayerMetaMap,
  type LayoutSnapshot,
  type StaffMember,
} from './types';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
) {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function exportFloorPlanPng(params: {
  zoneName: string;
  backdrop: CanvasBackdrop;
  snapStep: number;
  showChairs: boolean;
  showWaiterColors: boolean;
  tables: FloorTable[];
  fixtures: FloorFixture[];
  draft: LayoutSnapshot;
  staffMembers: StaffMember[];
  layerMeta: LayerMetaMap;
}) {
  const {
    zoneName,
    backdrop,
    snapStep,
    showChairs,
    showWaiterColors,
    tables,
    fixtures,
    draft,
    staffMembers,
    layerMeta,
  } = params;

  const scale = 2;
  const footerH = 38;
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W * scale;
  canvas.height = (CANVAS_H + footerH) * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(scale, scale);

  // Backdrop
  if (backdrop === 'blueprint') {
    ctx.fillStyle = '#0F2540';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    const minor = 16;
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= CANVAS_W; x += minor) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, CANVAS_H);
      ctx.stroke();
    }
    for (let y = 0; y <= CANVAS_H; y += minor) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(CANVAS_W, y + 0.5);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.28)';
    for (let x = 0; x <= CANVAS_W; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, CANVAS_H);
      ctx.stroke();
    }
    for (let y = 0; y <= CANVAS_H; y += 80) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(CANVAS_W, y + 0.5);
      ctx.stroke();
    }
  } else if (backdrop === 'dark') {
    ctx.fillStyle = '#1E1E24';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    const step = snapStep > 0 ? snapStep : 20;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let x = step; x < CANVAS_W; x += step) {
      for (let y = step; y < CANVAS_H; y += step) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
  } else if (backdrop === 'checker') {
    const tile = 16;
    for (let y = 0; y < CANVAS_H; y += tile) {
      for (let x = 0; x < CANVAS_W; x += tile) {
        ctx.fillStyle = (x / tile + y / tile) % 2 === 0 ? '#FFFFFF' : '#E5E7EB';
        ctx.fillRect(x, y, tile, tile);
      }
    }
  } else {
    ctx.fillStyle = '#FCFBF9';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    const step = snapStep > 0 ? snapStep : 16;
    ctx.fillStyle = 'rgba(24,24,27,0.12)';
    for (let x = step; x < CANVAS_W; x += step) {
      for (let y = step; y < CANVAS_H; y += step) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  type RenderEntry =
    | { kind: 'fixture'; item: FloorFixture; z: number; opacity: number }
    | { kind: 'table'; item: FloorTable; z: number; opacity: number };

  const entries: RenderEntry[] = [];
  fixtures.forEach((f, idx) => {
    const meta = layerMeta[selectionKey({ kind: 'fixture', id: f.id })];
    if (meta?.hidden) return;
    entries.push({
      kind: 'fixture',
      item: f,
      z: meta?.zIndex ?? idx,
      opacity: meta?.opacity ?? 1,
    });
  });
  tables.forEach((t, idx) => {
    const meta = layerMeta[selectionKey({ kind: 'table', id: t.id })];
    if (meta?.hidden) return;
    entries.push({
      kind: 'table',
      item: t,
      z: meta?.zIndex ?? fixtures.length + idx,
      opacity: meta?.opacity ?? 1,
    });
  });

  entries.sort((a, b) => a.z - b.z);

  for (const entry of entries) {
    ctx.save();
    ctx.globalAlpha = entry.opacity;

    if (entry.kind === 'fixture') {
      const f = entry.item;
      const g = draft.fixtures[f.id] ?? { x: f.pos_x, y: f.pos_y, w: f.width, h: f.height, r: f.rotation_deg };
      const c = fixtureCanvasColors(f.kind);
      ctx.translate(g.x + g.w / 2, g.y + g.h / 2);
      ctx.rotate((g.r * Math.PI) / 180);
      drawRoundedRect(ctx, -g.w / 2, -g.h / 2, g.w, g.h, 4);
      ctx.fillStyle = c.fill;
      ctx.fill();
      if (c.dashed) ctx.setLineDash([6, 4]);
      ctx.strokeStyle = c.stroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
      if (g.h >= 16 && (f.label || f.kind)) {
        ctx.fillStyle = c.text;
        ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((f.label || f.kind).toUpperCase(), 0, 0.5, Math.max(12, g.w - 8));
      }
    } else {
      const t = entry.item;
      const g = draft.tables[t.id] ?? { x: 64, y: 64, w: 96, h: 96, r: 0 };
      const sc = tableStatusColors(t.status);
      const wc = getWaiterColor(t.assigned_waiter_user_id, staffMembers);
      ctx.translate(g.x + g.w / 2, g.y + g.h / 2);
      ctx.rotate((g.r * Math.PI) / 180);

      if (showChairs) {
        const chairs = computeChairPositions(t.shape, g.w, g.h, t.seats_count);
        for (const ch of chairs) {
          ctx.save();
          ctx.translate(-g.w / 2 + ch.x + ch.w / 2, -g.h / 2 + ch.y + ch.h / 2);
          ctx.rotate((ch.r * Math.PI) / 180);
          drawRoundedRect(ctx, -ch.w / 2, -ch.h / 2, ch.w, ch.h, 2);
          ctx.fillStyle = backdrop === 'dark' || backdrop === 'blueprint' ? '#CBD5E1' : '#E7E5E4';
          ctx.fill();
          ctx.strokeStyle = '#78716C';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }
      }

      if (t.shape === 'round') {
        ctx.beginPath();
        ctx.ellipse(0, 0, g.w / 2, g.h / 2, 0, 0, Math.PI * 2);
      } else {
        drawRoundedRect(ctx, -g.w / 2, -g.h / 2, g.w, g.h, 12);
      }
      ctx.fillStyle = sc.bg;
      ctx.fill();
      ctx.strokeStyle = showWaiterColors && t.assigned_waiter_user_id ? wc.border : sc.border;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#18181B';
      ctx.font = '700 14px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t.table_number, 0, t.assigned_waiter_user_id ? -12 : -7);

      ctx.fillStyle = '#52525B';
      ctx.font = '500 11px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText(`${t.seats_count} seats`, 0, t.assigned_waiter_user_id ? 4 : 9);

      if (t.assigned_waiter_user_id) {
        const badgeText = getInitials(t.waiter_name, t.waiter_email);
        drawRoundedRect(ctx, -14, 14, 28, 14, 7);
        ctx.fillStyle = wc.bg;
        ctx.fill();
        ctx.strokeStyle = wc.border;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = wc.text;
        ctx.font = '700 9px ui-sans-serif, system-ui, sans-serif';
        ctx.fillText(badgeText, 0, 21.5);
      }
    }

    ctx.restore();
  }

  // Footer strip
  ctx.fillStyle = '#18181C';
  ctx.fillRect(0, CANVAS_H, CANVAS_W, footerH);
  ctx.fillStyle = '#F4F4F5';
  ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const totalSeats = tables.reduce((a, t) => a + t.seats_count, 0);
  ctx.fillText(`QR Dine Floor Plan · ${zoneName} · ${tables.length} tables · ${totalSeats} seats`, 16, CANVAS_H + footerH / 2);
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '500 11px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${CANVAS_W} × ${CANVAS_H} px · ${new Date().toLocaleDateString()}`, CANVAS_W - 16, CANVAS_H + footerH / 2);

  const safeSlug = zoneName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'all';
  const link = document.createElement('a');
  link.download = `floor-plan-${safeSlug}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
