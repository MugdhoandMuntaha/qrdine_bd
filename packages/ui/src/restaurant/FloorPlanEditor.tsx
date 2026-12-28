'use client';

import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Undo2,
  Redo2,
  Save,
  Plus,
  RotateCw,
  QrCode,
  Copy,
  Check,
  ExternalLink,
  Printer,
  Trash2,
  Eye,
  PencilRuler,
  RefreshCw,
  Lock,
  DoorOpen,
  ChefHat,
  Wine,
  CreditCard,
  Square,
  Columns2,
  Minus,
  Pencil,
} from 'lucide-react';
import QRCode from 'qrcode';
import { StatusBadge, orderStatusTone } from '../Badge';
import { APP_URLS } from '../urls';
import { printHtmlDocument } from '../printHtml';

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

interface LayoutSnapshot {
  tables: Record<string, { x: number; y: number; w: number; h: number; r: number }>;
  fixtures: Record<string, { x: number; y: number; w: number; h: number; r: number }>;
}

const CANVAS_W = 960;
const CANVAS_H = 600;
const ALIGN_THRESHOLD = 7;

const WAITER_COLORS = [
  { bg: '#DBEAFE', border: '#2563EB', text: '#1E40AF' },
  { bg: '#DCFCE7', border: '#16A34A', text: '#166534' },
  { bg: '#FEF3C7', border: '#D97706', text: '#92400E' },
  { bg: '#F3E8FF', border: '#9333EA', text: '#6B21A8' },
  { bg: '#FCE7F3', border: '#DB2777', text: '#9D174D' },
  { bg: '#CCFBF1', border: '#0D9488', text: '#115E59' },
  { bg: '#FFEDD5', border: '#EA580C', text: '#9A3412' },
];

const TABLE_PRESETS: Array<{ label: string; seats: number; shape: 'round' | 'square' | 'rectangle'; w: number; h: number }> = [
  { label: '2-Top Round', seats: 2, shape: 'round', w: 80, h: 80 },
  { label: '4-Top Square', seats: 4, shape: 'square', w: 96, h: 96 },
  { label: '6-Top Rect', seats: 6, shape: 'rectangle', w: 144, h: 88 },
  { label: '8-Top Banquet', seats: 8, shape: 'rectangle', w: 184, h: 96 },
];

const TABLE_SIZE_PRESETS: Array<{ label: string; w: number; h: number }> = [
  { label: 'S', w: 72, h: 72 },
  { label: 'M', w: 96, h: 96 },
  { label: 'L', w: 144, h: 96 },
  { label: 'XL', w: 192, h: 104 },
];

const FIXTURE_SIZE_PRESETS: Array<{ label: string; w: number; h: number }> = [
  { label: 'Wall H', w: 192, h: 16 },
  { label: 'Wall V', w: 16, h: 160 },
  { label: 'Compact', w: 96, h: 48 },
  { label: 'Wide', w: 200, h: 56 },
];

const FIXTURE_PRESETS: Array<{
  kind: FixtureKind;
  label: string;
  w: number;
  h: number;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { kind: 'door', label: 'Entrance', w: 88, h: 28, icon: DoorOpen },
  { kind: 'kitchen', label: 'Kitchen Pass', w: 192, h: 56, icon: ChefHat },
  { kind: 'bar', label: 'Bar Counter', w: 176, h: 48, icon: Wine },
  { kind: 'cashier', label: 'Cashier', w: 112, h: 48, icon: CreditCard },
  { kind: 'wall', label: 'Wall', w: 168, h: 16, icon: Minus },
  { kind: 'restroom', label: 'Restroom', w: 96, h: 64, icon: Square },
  { kind: 'pillar', label: 'Pillar', w: 32, h: 32, icon: Columns2 },
];

function getInitials(name: string | null | undefined, email?: string | null): string {
  const src = (name || email || '?').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

function getWaiterColor(userId: string | null | undefined, staffList: StaffMember[]) {
  if (!userId) return { bg: '#F4F4F5', border: '#A1A1AA', text: '#52525B' };
  const idx = staffList.findIndex((s) => s.user_id === userId);
  return WAITER_COLORS[(idx >= 0 ? idx : 0) % WAITER_COLORS.length];
}

function tableStatusColors(status: string): { bg: string; border: string } {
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

function fixtureStyle(kind: FixtureKind): string {
  switch (kind) {
    case 'wall':
      return 'bg-zinc-800 border-zinc-900 text-zinc-200';
    case 'door':
      return 'bg-amber-50 border-dashed border-amber-500 text-amber-900';
    case 'kitchen':
      return 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-orange-950';
    case 'bar':
      return 'bg-stone-200 border-stone-400 text-stone-900';
    case 'cashier':
      return 'bg-sky-50 border-sky-300 text-sky-950';
    case 'restroom':
      return 'bg-[var(--fill-2)] border-[var(--separator)] text-[var(--label)]';
    case 'pillar':
      return 'bg-zinc-600 border-zinc-800 text-white';
  }
}

function computeChairPositions(shape: 'round' | 'square' | 'rectangle', w: number, h: number, seats: number) {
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
  else if (count === 2) { top = 1; bottom = 1; }
  else if (count === 3) { top = 1; bottom = 1; left = 1; }
  else if (isRect) {
    if (count >= 6) {
      left = 1; right = 1;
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

function buildSnapshot(tables: FloorTable[], fixtures: FloorFixture[]): LayoutSnapshot {
  const tMap: LayoutSnapshot['tables'] = {};
  tables.forEach((t, idx) => {
    const col = idx % 5;
    const row = Math.floor(idx / 5);
    tMap[t.id] = {
      x: t.pos_x ?? 64 + col * 168,
      y: t.pos_y ?? 80 + row * 152,
      w: t.width ?? (t.shape === 'rectangle' ? 144 : 96),
      h: t.height ?? 96,
      r: t.rotation_deg ?? 0,
    };
  });
  const fMap: LayoutSnapshot['fixtures'] = {};
  for (const f of fixtures) {
    fMap[f.id] = { x: f.pos_x, y: f.pos_y, w: f.width, h: f.height, r: f.rotation_deg ?? 0 };
  }
  return { tables: tMap, fixtures: fMap };
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function getVisualBounds(x: number, y: number, w: number, h: number, r: number) {
  const rad = (r * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  const visW = absCos * w + absSin * h;
  const visH = absSin * w + absCos * h;
  const cx = x + w / 2;
  const cy = y + h / 2;
  return {
    left: cx - visW / 2,
    top: cy - visH / 2,
    right: cx + visW / 2,
    bottom: cy + visH / 2,
    visW,
    visH,
    cx,
    cy,
  };
}

function clampRotatedPos(x: number, y: number, w: number, h: number, r: number) {
  const rad = (r * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  const halfVisW = (absCos * w + absSin * h) / 2;
  const halfVisH = (absSin * w + absCos * h) / 2;
  const minX = Math.round(halfVisW - w / 2);
  const maxX = Math.round(CANVAS_W - halfVisW - w / 2);
  const minY = Math.round(halfVisH - h / 2);
  const maxY = Math.round(CANVAS_H - halfVisH - h / 2);
  return {
    x: minX <= maxX ? clamp(x, minX, maxX) : Math.round(CANVAS_W / 2 - w / 2),
    y: minY <= maxY ? clamp(y, minY, maxY) : Math.round(CANVAS_H / 2 - h / 2),
  };
}

export function FloorPlanEditor({
  zones,
  tables,
  fixtures,
  staffMembers,
  qrPreviews,
  openRequestsCount,
  setZones,
  setTables,
  setFixtures,
  onEnsureQrPreview,
  onReload,
  onPrintAll,
}: {
  zones: FloorZone[];
  tables: FloorTable[];
  fixtures: FloorFixture[];
  staffMembers: StaffMember[];
  qrPreviews: Record<string, string>;
  openRequestsCount: number;
  setZones: React.Dispatch<React.SetStateAction<FloorZone[]>>;
  setTables: React.Dispatch<React.SetStateAction<FloorTable[]>>;
  setFixtures: React.Dispatch<React.SetStateAction<FloorFixture[]>>;
  onEnsureQrPreview: (opaqueCode: string) => void;
  onReload: () => Promise<void>;
  onPrintAll: () => void | Promise<void>;
}) {
  const [mode, setMode] = useState<'live' | 'edit'>('edit');
  const [leftTab, setLeftTab] = useState<'build' | 'staff'>('build');
  const [activeZoneId, setActiveZoneId] = useState<string>('all');
  const [snapStep, setSnapStep] = useState<number>(0); // 0 = free 1px, 8, 16, 24
  const [smartGuidesEnabled, setSmartGuidesEnabled] = useState(true);
  const [showChairs, setShowChairs] = useState(true);
  const [showWaiterColors, setShowWaiterColors] = useState(true);
  const [zoomMode, setZoomMode] = useState<'fit' | '0.75' | '1' | '1.25'>('fit');
  const [fitZoom, setFitZoom] = useState<number>(1);
  const [highlightWaiterId, setHighlightWaiterId] = useState<string | null>(null);

  const [selected, setSelected] = useState<{ kind: 'table' | 'fixture'; id: string } | null>(null);
  const [draft, setDraft] = useState<LayoutSnapshot>(() => buildSnapshot(tables, fixtures));
  const [dirty, setDirty] = useState(false);
  const [undoStack, setUndoStack] = useState<LayoutSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<LayoutSnapshot[]>([]);

  // Smooth interaction + smart alignment guides + live HUD
  const [interacting, setInteracting] = useState(false);
  const [guides, setGuides] = useState<{
    v: number | null;
    h: number | null;
    gap?: { x: number; y: number; w: number; h: number; label: string; axis: 'h' | 'v' } | null;
  }>({ v: null, h: null, gap: null });
  const [hud, setHud] = useState<{ label: string; x: number; y: number } | null>(null);

  const [savingLayout, setSavingLayout] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [feedback, setFeedback] = useState<{ ok?: string; err?: string }>({});
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [confirmRegenId, setConfirmRegenId] = useState<string | null>(null);
  const [confirmDeleteTableId, setConfirmDeleteTableId] = useState<string | null>(null);

  // Zone inline CRUD
  const [addingZone, setAddingZone] = useState(false);
  const [newZoneName, setNewZoneName] = useState('');
  const [renamingZone, setRenamingZone] = useState(false);
  const [renameZoneName, setRenameZoneName] = useState('');
  const [confirmDeleteZone, setConfirmDeleteZone] = useState(false);

  // Table inspector live state
  const [tNum, setTNum] = useState('');
  const [tName, setTName] = useState('');
  const [tZone, setTZone] = useState('');
  const [tSeats, setTSeats] = useState(4);
  const [tShape, setTShape] = useState<'round' | 'square' | 'rectangle'>('square');
  const [tWaiter, setTWaiter] = useState('');
  const [tW, setTW] = useState(96);
  const [tH, setTH] = useState(96);
  const [tR, setTR] = useState(0);

  // Fixture inspector live state
  const [fLabel, setFLabel] = useState('');
  const [fKind, setFKind] = useState<FixtureKind>('wall');
  const [fZone, setFZone] = useState('');
  const [fW, setFW] = useState(120);
  const [fH, setFH] = useState(48);
  const [fR, setFR] = useState(0);

  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    mode: 'move' | 'resize';
    resizeDir?: 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';
    kind: 'table' | 'fixture';
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    origR: number;
    preSnapshot: LayoutSnapshot;
    moved: boolean;
  } | null>(null);

  // Auto-fit canvas to container width with zero scrollbar
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => {
      const availW = el.clientWidth - 24;
      if (availW > 0) {
        setFitZoom(clamp(Math.floor((availW / CANVAS_W) * 100) / 100, 0.45, 1.15));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const zoom = zoomMode === 'fit' ? fitZoom : Number(zoomMode);

  useEffect(() => {
    if (!dirty) {
      setDraft(buildSnapshot(tables, fixtures));
    }
  }, [tables, fixtures, dirty]);

  const selectedTable = useMemo(
    () => (selected?.kind === 'table' ? tables.find((t) => t.id === selected.id) ?? null : null),
    [selected, tables]
  );
  const selectedFixture = useMemo(
    () => (selected?.kind === 'fixture' ? fixtures.find((f) => f.id === selected.id) ?? null : null),
    [selected, fixtures]
  );

  // Sync inspector inputs when selection changes
  useEffect(() => {
    if (selectedTable) {
      const geo = draft.tables[selectedTable.id];
      setTNum(selectedTable.table_number);
      setTName(selectedTable.display_name);
      setTZone(selectedTable.zone_id || '');
      setTSeats(selectedTable.seats_count);
      setTShape(selectedTable.shape);
      setTWaiter(selectedTable.assigned_waiter_user_id || '');
      setTW(geo?.w ?? selectedTable.width ?? 96);
      setTH(geo?.h ?? selectedTable.height ?? 96);
      setTR(geo?.r ?? selectedTable.rotation_deg ?? 0);
      setConfirmRegenId(null);
      setConfirmDeleteTableId(null);
    } else if (selectedFixture) {
      const geo = draft.fixtures[selectedFixture.id];
      setFLabel(selectedFixture.label);
      setFKind(selectedFixture.kind);
      setFZone(selectedFixture.zone_id || '');
      setFW(geo?.w ?? selectedFixture.width);
      setFH(geo?.h ?? selectedFixture.height);
      setFR(geo?.r ?? selectedFixture.rotation_deg ?? 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const flashOk = (msg: string) => {
    setFeedback({ ok: msg });
    setTimeout(() => setFeedback((prev) => (prev.ok === msg ? {} : prev)), 2400);
  };

  const pushHistory = useCallback((prevSnap: LayoutSnapshot) => {
    setUndoStack((st) => [...st.slice(-29), prevSnap]);
    setRedoStack([]);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((st) => {
      if (st.length === 0) return st;
      const last = st[st.length - 1];
      setRedoStack((r) => [...r, draft]);
      setDraft(last);
      setDirty(true);
      return st.slice(0, -1);
    });
  }, [draft]);

  const handleRedo = useCallback(() => {
    setRedoStack((st) => {
      if (st.length === 0) return st;
      const next = st[st.length - 1];
      setUndoStack((u) => [...u, draft]);
      setDraft(next);
      setDirty(true);
      return st.slice(0, -1);
    });
  }, [draft]);

  const applyTableGeo = useCallback((id: string, patch: Partial<{ x: number; y: number; w: number; h: number; r: number }>) => {
    setDraft((prev) => {
      const cur = prev.tables[id];
      if (!cur) return prev;
      return { ...prev, tables: { ...prev.tables, [id]: { ...cur, ...patch } } };
    });
    setDirty(true);
  }, []);

  const applyFixtureGeo = useCallback((id: string, patch: Partial<{ x: number; y: number; w: number; h: number; r: number }>) => {
    setDraft((prev) => {
      const cur = prev.fixtures[id];
      if (!cur) return prev;
      return { ...prev, fixtures: { ...prev.fixtures, [id]: { ...cur, ...patch } } };
    });
    setDirty(true);
  }, []);

  // Keyboard shortcuts: Arrows nudge, Shift+Arrows fine, R rotate, Ctrl+Z/Y undo/redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mode !== 'edit' || !selected) return;

      const step = e.shiftKey ? 4 : snapStep || 8;
      let dx = 0;
      let dy = 0;
      let dr = 0;
      if (e.key === 'ArrowLeft') dx = -step;
      else if (e.key === 'ArrowRight') dx = step;
      else if (e.key === 'ArrowUp') dy = -step;
      else if (e.key === 'ArrowDown') dy = step;
      else if (e.key.toLowerCase() === 'r') dr = 15;
      else return;

      e.preventDefault();
      pushHistory(draft);
      if (selected.kind === 'table') {
        const cur = draft.tables[selected.id];
        if (!cur) return;
        const nr = (cur.r + dr) % 360;
        if (dr) setTR(nr);
        const pos = clampRotatedPos(cur.x + dx, cur.y + dy, cur.w, cur.h, nr);
        applyTableGeo(selected.id, { x: pos.x, y: pos.y, r: nr });
      } else {
        const cur = draft.fixtures[selected.id];
        if (!cur) return;
        const nr = (cur.r + dr) % 360;
        if (dr) setFR(nr);
        const pos = clampRotatedPos(cur.x + dx, cur.y + dy, cur.w, cur.h, nr);
        applyFixtureGeo(selected.id, { x: pos.x, y: pos.y, r: nr });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, selected, draft, snapStep, pushHistory, handleUndo, handleRedo, applyTableGeo, applyFixtureGeo]);

  const snap = (v: number) => (snapStep > 0 ? Math.round(v / snapStep) * snapStep : Math.round(v));

  function computeSmartGuides(excludeId: string, x: number, y: number, w: number, h: number, r = 0) {
    const vb = getVisualBounds(x, y, w, h, r);
    let snappedLeft = vb.left;
    let snappedTop = vb.top;
    let vGuide: number | null = null;
    let hGuide: number | null = null;
    let bestVDiff = ALIGN_THRESHOLD + 1;
    let bestHDiff = ALIGN_THRESHOLD + 1;
    type VisualBox = ReturnType<typeof getVisualBounds>;
    let vNeighbor: VisualBox | null = null;
    let hNeighbor: VisualBox | null = null;

    const others: VisualBox[] = [];
    for (const [id, g] of Object.entries(draft.tables)) {
      if (id !== excludeId) others.push(getVisualBounds(g.x, g.y, g.w, g.h, g.r ?? 0));
    }
    for (const [id, g] of Object.entries(draft.fixtures)) {
      if (id !== excludeId) others.push(getVisualBounds(g.x, g.y, g.w, g.h, g.r ?? 0));
    }

    // Canvas center guides
    const cVertDiff = Math.abs(vb.cx - CANVAS_W / 2);
    if (cVertDiff < bestVDiff) {
      bestVDiff = cVertDiff;
      snappedLeft = CANVAS_W / 2 - vb.visW / 2;
      vGuide = CANVAS_W / 2;
    }
    const cHorizDiff = Math.abs(vb.cy - CANVAS_H / 2);
    if (cHorizDiff < bestHDiff) {
      bestHDiff = cHorizDiff;
      snappedTop = CANVAS_H / 2 - vb.visH / 2;
      hGuide = CANVAS_H / 2;
    }

    // All edge & center pairs against every other item (using visual rotated bounds)
    for (const o of others) {
      const xPairs: Array<[number, number, number]> = [
        [vb.cx, o.cx, o.cx - vb.visW / 2],
        [vb.left, o.left, o.left],
        [vb.right, o.right, o.right - vb.visW],
        [vb.left, o.right, o.right],
        [vb.right, o.left, o.left - vb.visW],
      ];
      for (const [a, b, targetLeft] of xPairs) {
        const diff = Math.abs(a - b);
        if (diff < bestVDiff) {
          bestVDiff = diff;
          snappedLeft = targetLeft;
          vGuide = b;
          vNeighbor = o;
        }
      }

      const yPairs: Array<[number, number, number]> = [
        [vb.cy, o.cy, o.cy - vb.visH / 2],
        [vb.top, o.top, o.top],
        [vb.bottom, o.bottom, o.bottom - vb.visH],
        [vb.top, o.bottom, o.bottom],
        [vb.bottom, o.top, o.top - vb.visH],
      ];
      for (const [a, b, targetTop] of yPairs) {
        const diff = Math.abs(a - b);
        if (diff < bestHDiff) {
          bestHDiff = diff;
          snappedTop = targetTop;
          hGuide = b;
          hNeighbor = o;
        }
      }
    }

    // Compute compact distance indicator between dragged item and aligned neighbor
    let gap: { x: number; y: number; w: number; h: number; label: string; axis: 'h' | 'v' } | null = null;
    if (vNeighbor) {
      const sBottom = snappedTop + vb.visH;
      if (snappedTop > vNeighbor.bottom + 2) {
        const dist = Math.round(snappedTop - vNeighbor.bottom);
        gap = { x: Math.round(snappedLeft + vb.visW / 2), y: Math.round(vNeighbor.bottom), w: 0, h: dist, label: `${dist}px`, axis: 'v' };
      } else if (vNeighbor.top > sBottom + 2) {
        const dist = Math.round(vNeighbor.top - sBottom);
        gap = { x: Math.round(snappedLeft + vb.visW / 2), y: Math.round(sBottom), w: 0, h: dist, label: `${dist}px`, axis: 'v' };
      }
    }
    if (!gap && hNeighbor) {
      const sRight = snappedLeft + vb.visW;
      if (snappedLeft > hNeighbor.right + 2) {
        const dist = Math.round(snappedLeft - hNeighbor.right);
        gap = { x: Math.round(hNeighbor.right), y: Math.round(snappedTop + vb.visH / 2), w: dist, h: 0, label: `${dist}px`, axis: 'h' };
      } else if (hNeighbor.left > sRight + 2) {
        const dist = Math.round(hNeighbor.left - sRight);
        gap = { x: Math.round(sRight), y: Math.round(snappedTop + vb.visH / 2), w: dist, h: 0, label: `${dist}px`, axis: 'h' };
      }
    }

    return {
      x: Math.round(x + (snappedLeft - vb.left)),
      y: Math.round(y + (snappedTop - vb.top)),
      vGuide,
      hGuide,
      gap,
    };
  }

  function startPointerOp(
    e: React.PointerEvent,
    opMode: 'move' | 'resize',
    kind: 'table' | 'fixture',
    id: string,
    resizeDir?: 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se'
  ) {
    e.stopPropagation();
    setSelected({ kind, id });
    if (mode !== 'edit') return;

    const geo = kind === 'table' ? draft.tables[id] : draft.fixtures[id];
    if (!geo) return;

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setInteracting(true);
    dragRef.current = {
      mode: opMode,
      resizeDir,
      kind,
      id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: geo.x,
      origY: geo.y,
      origW: geo.w,
      origH: geo.h,
      origR: geo.r ?? 0,
      preSnapshot: draft,
      moved: false,
    };
  }

  function renderResizeHandles(kind: 'table' | 'fixture', id: string) {
    const handles: Array<{
      dir: 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';
      cls: string;
    }> = [
      { dir: 'nw', cls: '-left-1.5 -top-1.5 h-3 w-3 cursor-nwse-resize rounded-sm' },
      { dir: 'ne', cls: '-right-1.5 -top-1.5 h-3 w-3 cursor-nesw-resize rounded-sm' },
      { dir: 'sw', cls: '-bottom-1.5 -left-1.5 h-3 w-3 cursor-nesw-resize rounded-sm' },
      { dir: 'se', cls: '-bottom-1.5 -right-1.5 h-3 w-3 cursor-nwse-resize rounded-sm' },
      { dir: 'n', cls: 'left-1/2 -top-1.5 h-2 w-5 -translate-x-1/2 cursor-ns-resize rounded-full' },
      { dir: 's', cls: 'left-1/2 -bottom-1.5 h-2 w-5 -translate-x-1/2 cursor-ns-resize rounded-full' },
      { dir: 'w', cls: '-left-1.5 top-1/2 h-5 w-2 -translate-y-1/2 cursor-ew-resize rounded-full' },
      { dir: 'e', cls: '-right-1.5 top-1/2 h-5 w-2 -translate-y-1/2 cursor-ew-resize rounded-full' },
    ];
    return handles.map((h) => (
      <div
        key={h.dir}
        onPointerDown={(e) => startPointerOp(e, 'resize', kind, id, h.dir)}
        title={`Resize ${h.dir.toUpperCase()} (Shift for 1px precision)`}
        className={`absolute z-30 border border-white bg-[var(--accent-fill)] shadow-xs transition-transform hover:scale-125 ${h.cls}`}
      />
    ));
  }

  function handlePointerMove(e: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = (e.clientX - drag.startClientX) / zoom;
    const dy = (e.clientY - drag.startClientY) / zoom;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) drag.moved = true;

    if (drag.mode === 'move') {
      const rawUnclampedX = e.shiftKey ? Math.round(drag.origX + dx) : snap(drag.origX + dx);
      const rawUnclampedY = e.shiftKey ? Math.round(drag.origY + dy) : snap(drag.origY + dy);
      const rawPos = clampRotatedPos(rawUnclampedX, rawUnclampedY, drag.origW, drag.origH, drag.origR);
      const g = e.shiftKey || !smartGuidesEnabled
        ? { x: rawPos.x, y: rawPos.y, vGuide: null, hGuide: null, gap: null }
        : computeSmartGuides(drag.id, rawPos.x, rawPos.y, drag.origW, drag.origH, drag.origR);
      const finalPos = clampRotatedPos(g.x, g.y, drag.origW, drag.origH, drag.origR);
      const nx = finalPos.x;
      const ny = finalPos.y;
      const vb = getVisualBounds(nx, ny, drag.origW, drag.origH, drag.origR);
      setGuides({ v: g.vGuide, h: g.hGuide, gap: g.gap });
      setHud({ label: `${Math.round(vb.left)}, ${Math.round(vb.top)}`, x: Math.round(vb.cx), y: Math.max(8, Math.round(vb.top - 22)) });
      setDraft((prev) => {
        if (drag.kind === 'table') {
          const cur = prev.tables[drag.id];
          return cur ? { ...prev, tables: { ...prev.tables, [drag.id]: { ...cur, x: nx, y: ny } } } : prev;
        }
        const cur = prev.fixtures[drag.id];
        return cur ? { ...prev, fixtures: { ...prev.fixtures, [drag.id]: { ...cur, x: nx, y: ny } } } : prev;
      });
    } else {
      const dir = drag.resizeDir ?? 'se';
      const minW = drag.kind === 'table' ? 48 : 8;
      const maxW = drag.kind === 'table' ? 400 : 920;
      const minH = drag.kind === 'table' ? 48 : 8;
      const maxH = drag.kind === 'table' ? 400 : 580;

      // Project screen drag delta into the element's local (unrotated) coordinate frame
      const fwdRad = (drag.origR * Math.PI) / 180;
      const cosR = Math.cos(fwdRad);
      const sinR = Math.sin(fwdRad);
      const absCos = Math.abs(cosR);
      const absSin = Math.abs(sinR);
      const lx = dx * cosR + dy * sinR;
      const ly = -dx * sinR + dy * cosR;

      let rawW = drag.origW;
      let rawH = drag.origH;
      const hasE = dir.includes('e');
      const hasW = dir.includes('w');
      const hasS = dir.includes('s');
      const hasN = dir.includes('n');
      const sx = hasE ? 1 : hasW ? -1 : 0;
      const sy = hasS ? 1 : hasN ? -1 : 0;

      if (hasE) rawW = drag.origW + lx;
      if (hasW) rawW = drag.origW - lx;
      if (hasS) rawH = drag.origH + ly;
      if (hasN) rawH = drag.origH - ly;

      const snapFn = (v: number) => (e.shiftKey || snapStep === 0 ? Math.round(v) : Math.round(v / snapStep) * snapStep);
      let nw = clamp(snapFn(rawW), minW, maxW);
      let nh = clamp(snapFn(rawH), minH, maxH);

      // Cap growth against the canvas boundary using the element's rotated bounding box
      // so the anchored opposite edge never shifts sideways.
      const origCx = drag.origX + drag.origW / 2;
      const origCy = drag.origY + drag.origH / 2;
      const capGrowth = (
        desiredDelta: number,
        startSize: number,
        curW: number,
        curH: number,
        curCx: number,
        curCy: number,
        axis: 'w' | 'h'
      ) => {
        if (desiredDelta <= 0) return startSize + desiredDelta;
        const halfVisW = (absCos * curW + absSin * curH) / 2;
        const halfVisH = (absSin * curW + absCos * curH) / 2;
        const dcx = axis === 'w' ? (sx * cosR) / 2 : (-sy * sinR) / 2;
        const dcy = axis === 'w' ? (sx * sinR) / 2 : (sy * cosR) / 2;
        const dHalfW = (axis === 'w' ? absCos : absSin) / 2;
        const dHalfH = (axis === 'w' ? absSin : absCos) / 2;

        const constraints: Array<[number, number]> = [
          [curCx - halfVisW, dcx - dHalfW], // left >= 0
          [CANVAS_W - (curCx + halfVisW), -dcx - dHalfW], // right <= CANVAS_W
          [curCy - halfVisH, dcy - dHalfH], // top >= 0
          [CANVAS_H - (curCy + halfVisH), -dcy - dHalfH], // bottom <= CANVAS_H
        ];
        let maxDelta = desiredDelta;
        for (const [slack, rate] of constraints) {
          if (rate < -1e-6) {
            maxDelta = Math.min(maxDelta, Math.max(0, slack) / -rate);
          }
        }
        return startSize + Math.floor(maxDelta + 1e-6);
      };

      if (sx !== 0 && nw > drag.origW) {
        nw = Math.max(minW, capGrowth(nw - drag.origW, drag.origW, drag.origW, drag.origH, origCx, origCy, 'w'));
      }
      const dcxAfterW = (sx * (nw - drag.origW)) / 2;
      const cxAfterW = origCx + dcxAfterW * cosR;
      const cyAfterW = origCy + dcxAfterW * sinR;

      if (sy !== 0 && nh > drag.origH) {
        nh = Math.max(minH, capGrowth(nh - drag.origH, drag.origH, nw, drag.origH, cxAfterW, cyAfterW, 'h'));
      }

      // Anchor opposite edge(s) in world space (do not clamp CSS top-left against unrotated bounds)
      const dcx = (sx * (nw - drag.origW)) / 2;
      const dcy = (sy * (nh - drag.origH)) / 2;
      const wdx = dcx * cosR - dcy * sinR;
      const wdy = dcx * sinR + dcy * cosR;

      const newCenterX = origCx + wdx;
      const newCenterY = origCy + wdy;
      const nx = Math.round(newCenterX - nw / 2);
      const ny = Math.round(newCenterY - nh / 2);

      const halfVisH = (absSin * nw + absCos * nh) / 2;
      setGuides({ v: null, h: null });
      setHud({ label: `${nw} × ${nh}`, x: Math.round(newCenterX), y: Math.max(8, Math.round(newCenterY - halfVisH - 22)) });
      if (drag.kind === 'table') {
        setTW(nw);
        setTH(nh);
        setDraft((prev) => {
          const cur = prev.tables[drag.id];
          return cur ? { ...prev, tables: { ...prev.tables, [drag.id]: { ...cur, x: nx, y: ny, w: nw, h: nh } } } : prev;
        });
      } else {
        setFW(nw);
        setFH(nh);
        setDraft((prev) => {
          const cur = prev.fixtures[drag.id];
          return cur ? { ...prev, fixtures: { ...prev.fixtures, [drag.id]: { ...cur, x: nx, y: ny, w: nw, h: nh } } } : prev;
        });
      }
    }
  }

  function handlePointerUp() {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setInteracting(false);
    setGuides({ v: null, h: null });
    setHud(null);
    if (drag.moved) {
      pushHistory(drag.preSnapshot);
      setDirty(true);
    }
  }

  async function saveLayout() {
    setSavingLayout(true);
    setFeedback({});
    try {
      const res = await fetch('/api/restaurant/tables', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_floor_layout',
          tables: tables.map((t) => {
            const g = draft.tables[t.id] ?? { x: 60, y: 60, w: 96, h: 96, r: 0 };
            return { tableId: t.id, posX: Math.round(g.x), posY: Math.round(g.y), width: Math.round(g.w), height: Math.round(g.h), rotationDeg: Math.round(g.r) };
          }),
          fixtures: fixtures.map((f) => {
            const g = draft.fixtures[f.id] ?? { x: f.pos_x, y: f.pos_y, w: f.width, h: f.height, r: f.rotation_deg };
            return { fixtureId: f.id, posX: Math.round(g.x), posY: Math.round(g.y), width: Math.round(g.w), height: Math.round(g.h), rotationDeg: Math.round(g.r) };
          }),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ err: d.error || 'Could not save layout.' });
        return;
      }
      setTables((prev) =>
        prev.map((t) => {
          const g = draft.tables[t.id];
          return g ? { ...t, pos_x: Math.round(g.x), pos_y: Math.round(g.y), width: Math.round(g.w), height: Math.round(g.h), rotation_deg: Math.round(g.r) } : t;
        })
      );
      setFixtures((prev) =>
        prev.map((f) => {
          const g = draft.fixtures[f.id];
          return g ? { ...f, pos_x: Math.round(g.x), pos_y: Math.round(g.y), width: Math.round(g.w), height: Math.round(g.h), rotation_deg: Math.round(g.r) } : f;
        })
      );
      setDirty(false);
      flashOk('Layout saved.');
    } finally {
      setSavingLayout(false);
    }
  }

  function nextTableNumber() {
    let n = tables.length + 1;
    const used = new Set(tables.map((t) => t.table_number.toUpperCase()));
    while (used.has(`T${n}`)) n++;
    return { num: `T${n}`, name: `Table ${n}` };
  }

  async function addPresetTable(preset: (typeof TABLE_PRESETS)[number]) {
    setBusyAction(true);
    setFeedback({});
    try {
      const next = nextTableNumber();
      const offset = (tables.length % 5) * 28;
      const res = await fetch('/api/restaurant/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_table',
          tableNumber: next.num,
          displayName: next.name,
          zoneId: activeZoneId !== 'all' ? activeZoneId : null,
          seatsCount: preset.seats,
          shape: preset.shape,
          posX: snap(96 + offset),
          posY: snap(96 + offset),
          width: preset.w,
          height: preset.h,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { setFeedback({ err: d.error || 'Could not add table.' }); return; }
      const created = d.created as FloorTable;
      if (created?.id) {
        setTables((prev) => [...prev, created]);
        setDraft((prev) => ({
          ...prev,
          tables: {
            ...prev.tables,
            [created.id]: {
              x: created.pos_x ?? 96,
              y: created.pos_y ?? 96,
              w: created.width ?? preset.w,
              h: created.height ?? preset.h,
              r: created.rotation_deg ?? 0,
            },
          },
        }));
        if (created.opaque_code) onEnsureQrPreview(created.opaque_code);
        setSelected({ kind: 'table', id: created.id });
      }
      flashOk(`Added ${next.num}.`);
    } finally {
      setBusyAction(false);
    }
  }

  async function duplicateSelectedTable(t: FloorTable) {
    setBusyAction(true);
    try {
      const next = nextTableNumber();
      const g = draft.tables[t.id] ?? { x: 80, y: 80, w: 96, h: 96, r: 0 };
      const dupPos = clampRotatedPos(snap(g.x + 32), snap(g.y + 32), g.w, g.h, g.r);
      const res = await fetch('/api/restaurant/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_table',
          tableNumber: next.num,
          displayName: `${t.display_name} Copy`,
          zoneId: t.zone_id,
          seatsCount: tSeats,
          shape: tShape,
          assignedWaiterUserId: tWaiter || null,
          posX: dupPos.x,
          posY: dupPos.y,
          width: g.w,
          height: g.h,
          rotationDeg: g.r,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { setFeedback({ err: d.error || 'Could not duplicate table.' }); return; }
      const wm = staffMembers.find((s) => s.user_id === (tWaiter || null));
      const created: FloorTable = {
        ...d.created,
        waiter_name: wm?.full_name ?? null,
        waiter_email: wm?.email ?? null,
      };
      if (created?.id) {
        setTables((prev) => [...prev, created]);
        setDraft((prev) => ({
          ...prev,
          tables: {
            ...prev.tables,
            [created.id]: { x: created.pos_x ?? g.x + 32, y: created.pos_y ?? g.y + 32, w: created.width ?? g.w, h: created.height ?? g.h, r: created.rotation_deg ?? g.r },
          },
        }));
        if (created.opaque_code) onEnsureQrPreview(created.opaque_code);
        setSelected({ kind: 'table', id: created.id });
      }
      flashOk(`Duplicated as ${next.num}.`);
    } finally {
      setBusyAction(false);
    }
  }

  async function addPresetFixture(preset: (typeof FIXTURE_PRESETS)[number]) {
    setBusyAction(true);
    try {
      const res = await fetch('/api/restaurant/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_fixture',
          kind: preset.kind,
          label: preset.label,
          zoneId: activeZoneId !== 'all' ? activeZoneId : null,
          posX: snap(120 + (fixtures.length % 4) * 32),
          posY: snap(56 + (fixtures.length % 3) * 32),
          width: preset.w,
          height: preset.h,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { setFeedback({ err: d.error || 'Could not add fixture.' }); return; }
      const created = d.created as FloorFixture;
      if (created?.id) {
        setFixtures((prev) => [...prev, created]);
        setDraft((prev) => ({
          ...prev,
          fixtures: {
            ...prev.fixtures,
            [created.id]: { x: created.pos_x, y: created.pos_y, w: created.width, h: created.height, r: created.rotation_deg ?? 0 },
          },
        }));
        setSelected({ kind: 'fixture', id: created.id });
      }
      flashOk(`Added ${preset.label}.`);
    } finally {
      setBusyAction(false);
    }
  }

  async function duplicateSelectedFixture(fx: FloorFixture) {
    setBusyAction(true);
    try {
      const g = draft.fixtures[fx.id] ?? { x: fx.pos_x, y: fx.pos_y, w: fx.width, h: fx.height, r: fx.rotation_deg };
      const dupPos = clampRotatedPos(snap(g.x + 24), snap(g.y + 24), g.w, g.h, g.r);
      const res = await fetch('/api/restaurant/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_fixture',
          kind: fKind,
          label: fLabel.trim() || fx.label,
          zoneId: fZone || null,
          posX: dupPos.x,
          posY: dupPos.y,
          width: g.w,
          height: g.h,
          rotationDeg: g.r,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { setFeedback({ err: d.error || 'Could not duplicate fixture.' }); return; }
      const created = d.created as FloorFixture;
      if (created?.id) {
        setFixtures((prev) => [...prev, created]);
        setDraft((prev) => ({
          ...prev,
          fixtures: {
            ...prev.fixtures,
            [created.id]: { x: created.pos_x, y: created.pos_y, w: created.width, h: created.height, r: created.rotation_deg ?? 0 },
          },
        }));
        setSelected({ kind: 'fixture', id: created.id });
      }
      flashOk('Fixture duplicated.');
    } finally {
      setBusyAction(false);
    }
  }

  async function createZone(e: React.FormEvent) {
    e.preventDefault();
    if (!newZoneName.trim()) return;
    setBusyAction(true);
    try {
      const res = await fetch('/api/restaurant/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create_zone', name: newZoneName.trim() }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { setFeedback({ err: d.error || 'Could not create zone.' }); return; }
      setNewZoneName('');
      setAddingZone(false);
      if (d.created?.id) {
        setZones((prev) => [...prev, d.created]);
        setActiveZoneId(d.created.id);
      }
      flashOk('Zone created.');
    } finally {
      setBusyAction(false);
    }
  }

  async function renameActiveZone(e: React.FormEvent) {
    e.preventDefault();
    if (activeZoneId === 'all' || !renameZoneName.trim()) return;
    const prevZones = zones;
    const newName = renameZoneName.trim();
    setZones((prev) => prev.map((z) => (z.id === activeZoneId ? { ...z, name: newName } : z)));
    setRenamingZone(false);
    flashOk('Zone renamed.');
    const res = await fetch('/api/restaurant/tables', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_zone', zoneId: activeZoneId, name: newName }),
    });
    if (!res.ok) {
      setZones(prevZones);
      setFeedback({ err: 'Could not rename zone.' });
    }
  }

  async function deleteActiveZone() {
    if (activeZoneId === 'all') return;
    const targetId = activeZoneId;
    const prevZones = zones;
    const prevTables = tables;
    const prevFixtures = fixtures;
    setZones((prev) => prev.filter((z) => z.id !== targetId));
    setTables((prev) => prev.map((t) => (t.zone_id === targetId ? { ...t, zone_id: null } : t)));
    setFixtures((prev) => prev.map((f) => (f.zone_id === targetId ? { ...f, zone_id: null } : f)));
    setConfirmDeleteZone(false);
    setActiveZoneId('all');
    flashOk('Zone deleted.');
    const res = await fetch('/api/restaurant/tables', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_zone', zoneId: targetId }),
    });
    if (!res.ok) {
      setZones(prevZones);
      setTables(prevTables);
      setFixtures(prevFixtures);
      setFeedback({ err: 'Could not delete zone.' });
    }
  }

  async function saveTableDetails(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTable) return;
    const prevTables = tables;
    const wm = staffMembers.find((s) => s.user_id === (tWaiter || null));
    const optimistic: FloorTable = {
      ...selectedTable,
      table_number: tNum.trim(),
      display_name: tName.trim(),
      zone_id: tZone || null,
      seats_count: tSeats,
      shape: tShape,
      assigned_waiter_user_id: tWaiter || null,
      waiter_name: wm?.full_name ?? null,
      waiter_email: wm?.email ?? null,
      width: tW,
      height: tH,
      rotation_deg: tR,
    };
    setTables((prev) => prev.map((t) => (t.id === selectedTable.id ? optimistic : t)));
    setDirty(false);
    flashOk(`Saved ${tNum.trim()}.`);
    const res = await fetch('/api/restaurant/tables', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_table_details',
        tableId: selectedTable.id,
        tableNumber: tNum.trim(),
        displayName: tName.trim(),
        zoneId: tZone || null,
        seatsCount: tSeats,
        shape: tShape,
        assignedWaiterUserId: tWaiter || null,
        width: tW,
        height: tH,
        rotationDeg: tR,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setTables(prevTables);
      setFeedback({ err: d.error || 'Could not update table.' });
    }
  }

  async function deleteTable(tableId: string) {
    const prevTables = tables;
    setTables((prev) => prev.filter((t) => t.id !== tableId));
    setConfirmDeleteTableId(null);
    setSelected(null);
    setDirty(false);
    flashOk('Table removed.');
    const res = await fetch('/api/restaurant/tables', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_table', tableId }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setTables(prevTables);
      setFeedback({ err: d.error || 'Could not remove table.' });
    }
  }

  async function saveFixtureDetails(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFixture) return;
    const prevFixtures = fixtures;
    setFixtures((prev) =>
      prev.map((f) =>
        f.id === selectedFixture.id
          ? { ...f, label: fLabel.trim(), kind: fKind, zone_id: fZone || null, width: fW, height: fH, rotation_deg: fR }
          : f
      )
    );
    setDirty(false);
    flashOk('Fixture saved.');
    const res = await fetch('/api/restaurant/tables', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_fixture',
        fixtureId: selectedFixture.id,
        label: fLabel.trim(),
        kind: fKind,
        zoneId: fZone || null,
        width: fW,
        height: fH,
        rotationDeg: fR,
      }),
    });
    if (!res.ok) {
      setFixtures(prevFixtures);
      setFeedback({ err: 'Could not update fixture.' });
    }
  }

  async function deleteFixture(fixtureId: string) {
    const prevFixtures = fixtures;
    setFixtures((prev) => prev.filter((f) => f.id !== fixtureId));
    setSelected(null);
    setDirty(false);
    flashOk('Fixture removed.');
    const res = await fetch('/api/restaurant/tables', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_fixture', fixtureId }),
    });
    if (!res.ok) {
      setFixtures(prevFixtures);
      setFeedback({ err: 'Could not remove fixture.' });
    }
  }

  async function setTableStatus(tableId: string, status: string) {
    const prevTables = tables;
    setTables((prev) => prev.map((t) => (t.id === tableId ? { ...t, status } : t)));
    const res = await fetch('/api/restaurant/tables', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_status', tableId, status }),
    });
    if (!res.ok) setTables(prevTables);
  }

  async function closeTableSession(tableId: string) {
    const prevTables = tables;
    setTables((prev) => prev.map((t) => (t.id === tableId ? { ...t, status: 'available', open_session_id: null } : t)));
    flashOk('Session closed.');
    const res = await fetch('/api/restaurant/tables', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'close_session', tableId }),
    });
    if (!res.ok) {
      setTables(prevTables);
      setFeedback({ err: 'Could not close session.' });
    }
  }

  async function regenerateTableQr(tableId: string) {
    setBusyAction(true);
    try {
      await fetch('/api/restaurant/tables', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'regenerate_qr', tableId, reason: 'Rotated from floor plan' }),
      });
      setConfirmRegenId(null);
      await onReload();
      flashOk('QR regenerated.');
    } finally {
      setBusyAction(false);
    }
  }

  async function printSingleQr(t: FloorTable) {
    if (!t.opaque_code) return;
    const baseUrl = resolveQrBaseUrl();
    const scanUrl = `${baseUrl}/q/${t.opaque_code}`;
    let img = qrPreviews[t.opaque_code];
    if (!img) {
      try {
        img = await QRCode.toDataURL(scanUrl, { width: 240, margin: 1 });
      } catch {
        return;
      }
    }
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const html = `<!DOCTYPE html><html><head><title>Table ${esc(t.table_number)} QR</title>
<style>body{font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:90vh;margin:0}
.card{border:1.5px solid #e4e4e7;border-radius:16px;padding:32px;text-align:center;width:300px}
.brand{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#c2410c}
h1{margin:8px 0 4px;font-size:28px}.sub{font-size:13px;color:#52525b;margin-bottom:16px}
img{width:200px;height:200px;display:block;margin:0 auto}.code{font-family:monospace;font-size:10px;color:#71717a;margin-top:8px;word-break:break-all}</style></head>
<body><div class="card"><div class="brand">QR Dine · Scan to Order</div>
<h1>Table ${esc(t.table_number)}</h1><div class="sub">${esc(t.display_name)} · ${t.seats_count} seats</div>
<img src="${img}" alt="QR" /><div class="code">${esc(scanUrl)}</div></div></body></html>`;
    await printHtmlDocument(html);
  }

  function resolveQrBaseUrl(): string {
    try {
      const saved = localStorage.getItem('qrdine_qr_base_url');
      const trimmed = saved?.trim() || '';
      const isStalePortalOrigin =
        /qrdine-(admin|staff|kitchen|super-admin)\.vercel\.app/i.test(trimmed);
      if (trimmed && !isStalePortalOrigin) return trimmed.replace(/\/+$/, '');
      if (isStalePortalOrigin) localStorage.removeItem('qrdine_qr_base_url');
    } catch {
      // ignore storage errors
    }
    return APP_URLS.customerQrOrigin;
  }

  function copyQrLink(code: string) {
    void navigator.clipboard?.writeText(`${resolveQrBaseUrl()}/q/${code}`);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 1600);
  }

  const visibleTables = useMemo(
    () => (activeZoneId === 'all' ? tables : tables.filter((t) => t.zone_id === activeZoneId)),
    [tables, activeZoneId]
  );
  const visibleFixtures = useMemo(
    () => (activeZoneId === 'all' ? fixtures : fixtures.filter((f) => f.zone_id === activeZoneId)),
    [fixtures, activeZoneId]
  );

  const waiterStats = useMemo(() => {
    const map = new Map<string, { tables: number; seats: number }>();
    for (const t of visibleTables) {
      if (!t.assigned_waiter_user_id) continue;
      const cur = map.get(t.assigned_waiter_user_id) ?? { tables: 0, seats: 0 };
      map.set(t.assigned_waiter_user_id, { tables: cur.tables + 1, seats: cur.seats + t.seats_count });
    }
    return map;
  }, [visibleTables]);

  const totalSeats = visibleTables.reduce((acc, t) => acc + t.seats_count, 0);
  const assignedCount = visibleTables.filter((t) => Boolean(t.assigned_waiter_user_id)).length;

  return (
    <div className="space-y-3">
      {/* Minimal Single-Row Studio Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] px-3 py-2">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveZoneId('all')}
            className={`h-7 rounded-md px-2.5 text-xs font-semibold transition ${
              activeZoneId === 'all' ? 'bg-zinc-900 text-white' : 'text-[var(--label-2)] hover:bg-[var(--fill-2)]'
            }`}
          >
            All
          </button>
          {zones.map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => setActiveZoneId(z.id)}
              className={`h-7 rounded-md px-2.5 text-xs font-semibold transition ${
                activeZoneId === z.id ? 'bg-zinc-900 text-white' : 'text-[var(--label-2)] hover:bg-[var(--fill-2)]'
              }`}
            >
              {z.name}
            </button>
          ))}
          {addingZone ? (
            <form onSubmit={createZone} className="inline-flex items-center gap-1">
              <input
                autoFocus
                value={newZoneName}
                onChange={(e) => setNewZoneName(e.target.value)}
                placeholder="Zone name"
                className="h-7 w-28 rounded-md border border-[var(--separator)] px-2 text-xs focus:border-[var(--accent)] focus:outline-none"
              />
              <button type="submit" disabled={busyAction} className="h-7 rounded-md bg-[var(--accent-fill)] px-2 text-xs font-semibold text-white">Add</button>
              <button type="button" onClick={() => setAddingZone(false)} className="h-7 px-1.5 text-xs text-[var(--label-2)]">Cancel</button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddingZone(true)}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-dashed border-[var(--separator)] px-2 text-[12px] font-medium text-[var(--label-2)] hover:border-zinc-400 hover:text-[var(--label)]"
            >
              <Plus className="h-3 w-3" />
              Zone
            </button>
          )}
          {mode === 'edit' && activeZoneId !== 'all' && !addingZone && (
            <div className="ml-1 inline-flex items-center gap-1 border-l border-[var(--separator)] pl-2">
              {renamingZone ? (
                <form onSubmit={renameActiveZone} className="inline-flex items-center gap-1">
                  <input autoFocus value={renameZoneName} onChange={(e) => setRenameZoneName(e.target.value)} className="h-7 w-24 rounded-md border border-[var(--separator)] px-2 text-xs" />
                  <button type="submit" className="h-7 rounded-md bg-zinc-900 px-2 text-[12px] font-semibold text-white">Save</button>
                  <button type="button" onClick={() => setRenamingZone(false)} className="h-7 px-1 text-[12px] text-[var(--label-2)]">×</button>
                </form>
              ) : confirmDeleteZone ? (
                <div className="inline-flex items-center gap-1">
                  <button type="button" onClick={() => void deleteActiveZone()} className="h-7 rounded-md bg-rose-700 px-2 text-[12px] font-semibold text-white">Delete</button>
                  <button type="button" onClick={() => setConfirmDeleteZone(false)} className="h-7 px-1 text-[12px] text-[var(--label-2)]">Cancel</button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => { setRenameZoneName(zones.find((x) => x.id === activeZoneId)?.name || ''); setRenamingZone(true); }}
                    title="Rename zone"
                    className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--label-2)] hover:bg-[var(--fill-2)] hover:text-[var(--label)]"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteZone(true)}
                    title="Delete zone"
                    className="flex h-7 w-7 items-center justify-center rounded-md text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-md border border-[var(--separator)] bg-[var(--fill-2)]/55 p-0.5">
            <button
              type="button"
              onClick={() => setMode('live')}
              className={`inline-flex h-6 items-center gap-1 rounded px-2 text-[12px] font-semibold transition ${
                mode === 'live' ? 'bg-[var(--bg-cell)] text-[var(--label)] shadow-xs' : 'text-[var(--label-2)]'
              }`}
            >
              <Eye className="h-3 w-3" />
              Live
            </button>
            <button
              type="button"
              onClick={() => setMode('edit')}
              className={`inline-flex h-6 items-center gap-1 rounded px-2 text-[12px] font-semibold transition ${
                mode === 'edit' ? 'bg-[var(--bg-cell)] text-[var(--accent-text)] shadow-xs' : 'text-[var(--label-2)]'
              }`}
            >
              <PencilRuler className="h-3 w-3" />
              Edit
            </button>
          </div>

          <select
            value={zoomMode}
            onChange={(e) => setZoomMode(e.target.value as typeof zoomMode)}
            aria-label="Zoom"
            className="h-7 rounded-md border border-[var(--separator)] bg-[var(--bg-cell)] px-2 text-[12px] font-medium text-[var(--label)]"
          >
            <option value="fit">Fit ({Math.round(fitZoom * 100)}%)</option>
            <option value="0.75">75%</option>
            <option value="1">100%</option>
            <option value="1.25">125%</option>
          </select>

          {mode === 'edit' && (
            <>
              <button type="button" onClick={handleUndo} disabled={undoStack.length === 0} title="Undo (Ctrl+Z)" className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--separator)] text-[var(--label-2)] hover:bg-[var(--fill-2)]/55 disabled:opacity-35">
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={handleRedo} disabled={redoStack.length === 0} title="Redo (Ctrl+Y)" className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--separator)] text-[var(--label-2)] hover:bg-[var(--fill-2)]/55 disabled:opacity-35">
                <Redo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void saveLayout()}
                disabled={savingLayout || !dirty}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition ${
                  dirty ? 'bg-[var(--accent-fill)] text-white hover:brightness-105' : 'border border-[var(--separator)] bg-[var(--fill-2)]/55 text-[var(--label-3)]'
                }`}
              >
                <Save className="h-3 w-3" />
                {savingLayout ? 'Saving...' : dirty ? 'Save Layout' : 'Saved'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Inline subtle feedback */}
      {(feedback.ok || feedback.err || dirty) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[12px]">
          <div>
            {feedback.err && <span className="font-medium text-rose-700">{feedback.err}</span>}
            {!feedback.err && feedback.ok && (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                <Check className="h-3 w-3" />
                {feedback.ok}
              </span>
            )}
          </div>
          {dirty && <span className="font-medium text-amber-700">Unsaved changes</span>}
        </div>
      )}

      {/* 3-Pane Minimal Studio */}
      <div className="grid gap-3 xl:grid-cols-[204px_1fr_292px]">
        {/* Left Tabbed Rail (Build | Staff) */}
        <aside className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-3">
          <div className="mb-3 grid grid-cols-2 rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/55 p-0.5 text-[12px] font-semibold">
            <button
              type="button"
              onClick={() => setLeftTab('build')}
              className={`h-7 rounded-md transition ${leftTab === 'build' ? 'bg-[var(--bg-cell)] text-[var(--label)] shadow-xs' : 'text-[var(--label-2)]'}`}
            >
              Build
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('staff')}
              className={`h-7 rounded-md transition ${leftTab === 'staff' ? 'bg-[var(--bg-cell)] text-[var(--label)] shadow-xs' : 'text-[var(--label-2)]'}`}
            >
              Staff
            </button>
          </div>

          {leftTab === 'build' ? (
            <div className="space-y-4">
              {mode === 'edit' && (
                <>
                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--label-3)]">Tables</p>
                    <div className="mt-1.5 space-y-1">
                      {TABLE_PRESETS.map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          disabled={busyAction}
                          onClick={() => void addPresetTable(p)}
                          className="flex w-full items-center justify-between rounded-lg border border-[var(--separator)] px-2.5 py-1.5 text-left text-xs font-medium text-[var(--label)] transition hover:border-[var(--accent)]/40 hover:bg-[var(--accent-soft)] disabled:opacity-50"
                        >
                          <span>{p.label}</span>
                          <span className="font-mono text-[12px] text-[var(--label-3)]">{p.seats}p</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--label-3)]">Fixtures</p>
                    <div className="mt-1.5 grid grid-cols-2 gap-1">
                      {FIXTURE_PRESETS.map((fp) => {
                        const Icon = fp.icon;
                        return (
                          <button
                            key={fp.kind}
                            type="button"
                            disabled={busyAction}
                            onClick={() => void addPresetFixture(fp)}
                            className="flex items-center gap-1 rounded-lg border border-[var(--separator)] px-2 py-1.5 text-[12px] font-medium text-[var(--label)] transition hover:border-zinc-400 hover:bg-[var(--fill-2)]/55 disabled:opacity-50"
                          >
                            <Icon className="h-3 w-3 shrink-0 text-[var(--label-2)]" />
                            <span className="truncate">{fp.label.split(' ')[0]}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {/* Canvas Customization Options */}
              <div className="space-y-2 border-t border-[var(--separator)] pt-3">
                <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--label-3)]">Canvas</p>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[var(--label-2)]">Grid Snap</span>
                  <div className="inline-flex rounded border border-[var(--separator)] bg-[var(--fill-2)]/55 p-0.5 text-[12px] font-semibold">
                    {[0, 8, 16, 24].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setSnapStep(st)}
                        className={`rounded px-1.5 py-0.5 ${snapStep === st ? 'bg-zinc-900 text-white' : 'text-[var(--label-2)]'}`}
                      >
                        {st === 0 ? 'Free' : st}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="flex cursor-pointer items-center justify-between text-[12px] text-[var(--label-2)]">
                  <span>Smart Guides</span>
                  <input type="checkbox" checked={smartGuidesEnabled} onChange={(e) => setSmartGuidesEnabled(e.target.checked)} className="h-3.5 w-3.5 accent-[#C2410C]" />
                </label>
                <label className="flex cursor-pointer items-center justify-between text-[12px] text-[var(--label-2)]">
                  <span>Show Chairs</span>
                  <input type="checkbox" checked={showChairs} onChange={(e) => setShowChairs(e.target.checked)} className="h-3.5 w-3.5 accent-[#C2410C]" />
                </label>
                <label className="flex cursor-pointer items-center justify-between text-[12px] text-[var(--label-2)]">
                  <span>Waiter Colors</span>
                  <input type="checkbox" checked={showWaiterColors} onChange={(e) => setShowWaiterColors(e.target.checked)} className="h-3.5 w-3.5 accent-[#C2410C]" />
                </label>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              {highlightWaiterId && (
                <button type="button" onClick={() => setHighlightWaiterId(null)} className="mb-1 text-[12px] font-semibold text-[var(--accent-text)] hover:underline">
                  Clear highlight
                </button>
              )}
              {staffMembers.map((st) => {
                const c = getWaiterColor(st.user_id, staffMembers);
                const stats = waiterStats.get(st.user_id) ?? { tables: 0, seats: 0 };
                const active = highlightWaiterId === st.user_id;
                const canQuickAssign = selectedTable && tWaiter !== st.user_id;
                return (
                  <div
                    key={st.user_id}
                    className={`rounded-lg border p-2 transition ${active ? 'border-zinc-900 bg-[var(--fill-2)]/55' : 'border-[var(--separator)] hover:bg-[var(--fill-2)]/55'}`}
                  >
                    <button
                      type="button"
                      onClick={() => setHighlightWaiterId((prev) => (prev === st.user_id ? null : st.user_id))}
                      className="flex w-full items-center justify-between text-left"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold"
                          style={{ backgroundColor: c.bg, color: c.text, border: `1px solid ${c.border}` }}
                        >
                          {getInitials(st.full_name, st.email)}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[12px] font-semibold text-[var(--label)]">
                            {st.full_name || st.email.split('@')[0]}
                          </span>
                          <span className="block text-[12px] capitalize text-[var(--label-3)]">{st.role_code}</span>
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[12px] text-[var(--label-2)] tabular-nums">{stats.tables}t</span>
                    </button>
                    {canQuickAssign && (
                      <button
                        type="button"
                        onClick={() => {
                          setTWaiter(st.user_id);
                          flashOk(`Previewing ${st.full_name || st.email} on ${tNum || selectedTable.table_number} — click Save Table.`);
                        }}
                        className="mt-1.5 w-full rounded border border-[var(--separator)] bg-[var(--bg-cell)] py-1 text-[12px] font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-soft)]"
                      >
                        Assign to {tNum || selectedTable.table_number}
                      </button>
                    )}
                  </div>
                );
              })}
              {staffMembers.length === 0 && <p className="text-[12px] text-[var(--label-3)]">No active staff.</p>}
            </div>
          )}
        </aside>

        {/* Center Auto-Fit Canvas */}
        <div ref={viewportRef} className="min-w-0 overflow-auto rounded-xl border border-[var(--separator)] bg-[#F3F0EB] p-3">
          <div
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerDown={() => setSelected(null)}
            style={{ width: CANVAS_W * zoom, height: CANVAS_H * zoom }}
            className="relative mx-auto overflow-hidden rounded-lg border border-[var(--separator)]/70 bg-[#FCFBF9] shadow-xs"
          >
            <div
              style={{
                width: CANVAS_W,
                height: CANVAS_H,
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
                backgroundImage: 'radial-gradient(rgba(24,24,27,0.12) 1px, transparent 1px)',
                backgroundSize: `${snapStep > 0 ? snapStep : 16}px ${snapStep > 0 ? snapStep : 16}px`,
              }}
              className="relative select-none"
            >
              {/* Smart Alignment Guides */}
              {guides.v !== null && (
                <div style={{ left: guides.v }} className="pointer-events-none absolute inset-y-0 z-30 border-l border-dashed border-[var(--accent)]" />
              )}
              {guides.h !== null && (
                <div style={{ top: guides.h }} className="pointer-events-none absolute inset-x-0 z-30 border-t border-dashed border-[var(--accent)]" />
              )}
              {guides.gap && (
                guides.gap.axis === 'v' ? (
                  <div
                    style={{ left: guides.gap.x, top: guides.gap.y, height: guides.gap.h }}
                    className="pointer-events-none absolute z-30 flex items-center justify-center border-l border-[var(--accent)]"
                  >
                    <span className="rounded bg-[var(--accent-fill)] px-1 py-0.5 font-mono text-[9px] font-semibold text-white tabular-nums">
                      {guides.gap.label}
                    </span>
                  </div>
                ) : (
                  <div
                    style={{ left: guides.gap.x, top: guides.gap.y, width: guides.gap.w }}
                    className="pointer-events-none absolute z-30 flex items-center justify-center border-t border-[var(--accent)]"
                  >
                    <span className="-mt-0.5 rounded bg-[var(--accent-fill)] px-1 py-0.5 font-mono text-[9px] font-semibold text-white tabular-nums">
                      {guides.gap.label}
                    </span>
                  </div>
                )
              )}

              {/* Live Coordinate / Size HUD */}
              {hud && (
                <div
                  style={{ left: hud.x, top: hud.y }}
                  className="pointer-events-none absolute z-40 -translate-x-1/2 rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-white tabular-nums shadow-sm"
                >
                  {hud.label}
                </div>
              )}

              {/* Fixtures */}
              {visibleFixtures.map((fx) => {
                const g = draft.fixtures[fx.id] ?? { x: fx.pos_x, y: fx.pos_y, w: fx.width, h: fx.height, r: fx.rotation_deg };
                const isSel = selected?.kind === 'fixture' && selected.id === fx.id;
                const liveKind = isSel ? fKind : fx.kind;
                const liveLabel = isSel ? fLabel : fx.label;
                return (
                  <React.Fragment key={fx.id}>
                    <div
                      onPointerDown={(e) => startPointerOp(e, 'move', 'fixture', fx.id)}
                      style={{ left: g.x, top: g.y, width: g.w, height: g.h, transform: `rotate(${g.r}deg)` }}
                      className={`absolute flex items-center justify-center rounded border text-[12px] font-semibold uppercase tracking-wide ${
                        interacting ? '' : 'transition-shadow'
                      } ${fixtureStyle(liveKind)} ${mode === 'edit' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} ${
                        isSel ? 'z-20 ring-2 ring-[var(--accent)] ring-offset-1' : 'z-10'
                      }`}
                    >
                      <span className="truncate px-1">{liveLabel || liveKind}</span>
                      {mode === 'edit' && isSel && renderResizeHandles('fixture', fx.id)}
                    </div>
                    {mode === 'edit' && isSel && !interacting && (
                      <div
                        onPointerDown={(e) => e.stopPropagation()}
                        style={{ left: g.x + g.w / 2, top: Math.max(4, g.y - 34) }}
                        className="absolute z-40 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] p-0.5 shadow-sm"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const nr = (g.r + 45) % 360;
                            setFR(nr);
                            pushHistory(draft);
                            applyFixtureGeo(fx.id, { r: nr });
                          }}
                          title="Rotate 45°"
                          className="flex h-6 w-6 items-center justify-center rounded text-[var(--label-2)] hover:bg-[var(--fill-2)]"
                        >
                          <RotateCw className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void duplicateSelectedFixture(fx)}
                          title="Duplicate"
                          className="flex h-6 w-6 items-center justify-center rounded text-[var(--label-2)] hover:bg-[var(--fill-2)]"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteFixture(fx.id)}
                          title="Delete"
                          className="flex h-6 w-6 items-center justify-center rounded text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </React.Fragment>
                );
              })}

              {/* Tables & Chairs */}
              {visibleTables.map((t) => {
                const g = draft.tables[t.id] ?? { x: 64, y: 64, w: 96, h: 96, r: 0 };
                const isSel = selected?.kind === 'table' && selected.id === t.id;
                const liveNumber = isSel ? tNum.trim() || t.table_number : t.table_number;
                const liveSeats = isSel ? tSeats : t.seats_count;
                const liveShape = isSel ? tShape : t.shape;
                const liveWaiterId = isSel ? (tWaiter || null) : t.assigned_waiter_user_id;
                const wm = isSel ? staffMembers.find((s) => s.user_id === liveWaiterId) ?? null : null;
                const liveWaiterName = isSel ? (wm?.full_name ?? null) : t.waiter_name;
                const liveWaiterEmail = isSel ? (wm?.email ?? null) : t.waiter_email;
                const sc = tableStatusColors(t.status);
                const wc = getWaiterColor(liveWaiterId, staffMembers);
                const dimmed = Boolean(highlightWaiterId && liveWaiterId !== highlightWaiterId);
                const chairs = showChairs ? computeChairPositions(liveShape, g.w, g.h, liveSeats) : [];

                return (
                  <React.Fragment key={t.id}>
                    <div
                      onPointerDown={(e) => startPointerOp(e, 'move', 'table', t.id)}
                      style={{
                        left: g.x,
                        top: g.y,
                        width: g.w,
                        height: g.h,
                        transform: `rotate(${g.r}deg)`,
                        opacity: dimmed ? 0.25 : 1,
                      }}
                      className={`absolute touch-none ${isSel ? 'z-20' : 'z-10'} ${
                        mode === 'edit' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                      }`}
                    >
                      {chairs.map((ch, idx) => (
                        <div
                          key={idx}
                          style={{ left: ch.x, top: ch.y, width: ch.w, height: ch.h, transform: `rotate(${ch.r}deg)` }}
                          className="pointer-events-none absolute rounded-[3px] border border-stone-400/80 bg-stone-200/95"
                        />
                      ))}

                      <div
                        style={{
                          backgroundColor: sc.bg,
                          borderColor: showWaiterColors && liveWaiterId ? wc.border : sc.border,
                        }}
                        className={`relative flex h-full w-full flex-col items-center justify-center border-2 p-1.5 text-center shadow-xs ${
                          interacting ? '' : 'transition-all duration-150'
                        } ${liveShape === 'round' ? 'rounded-full' : 'rounded-xl'} ${
                          isSel ? 'ring-2 ring-[var(--accent)] ring-offset-2' : ''
                        } ${t.status === 'needs_service' ? 'ring-2 ring-rose-500 ring-offset-1' : ''}`}
                      >
                        <span className="font-mono text-sm font-bold leading-none text-[var(--label)]">{liveNumber}</span>
                        <span className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium leading-none text-[var(--label-2)] tabular-nums">
                          <span
                            title={t.opaque_code ? 'QR Active' : 'No QR'}
                            className={`h-1.5 w-1.5 rounded-full ${t.opaque_code ? 'bg-emerald-500' : 'bg-zinc-300'}`}
                          />
                          {liveSeats} seats
                        </span>
                        {liveWaiterId && (
                          <span
                            style={{ backgroundColor: wc.bg, color: wc.text, borderColor: wc.border }}
                            className="mt-1 inline-flex items-center rounded-full border px-1.5 py-0.5 text-[9px] font-bold leading-none"
                          >
                            {getInitials(liveWaiterName, liveWaiterEmail)}
                          </span>
                        )}
                      </div>

                      {mode === 'edit' && isSel && renderResizeHandles('table', t.id)}
                    </div>

                    {mode === 'edit' && isSel && !interacting && (
                      <div
                        onPointerDown={(e) => e.stopPropagation()}
                        style={{ left: g.x + g.w / 2, top: Math.max(4, g.y - 46) }}
                        className="absolute z-40 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] p-0.5 shadow-sm"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const nr = (g.r + 45) % 360;
                            setTR(nr);
                            pushHistory(draft);
                            applyTableGeo(t.id, { r: nr });
                          }}
                          title="Rotate 45°"
                          className="flex h-6 w-6 items-center justify-center rounded text-[var(--label-2)] hover:bg-[var(--fill-2)]"
                        >
                          <RotateCw className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void duplicateSelectedTable(t)}
                          title="Duplicate table"
                          className="flex h-6 w-6 items-center justify-center rounded text-[var(--label-2)] hover:bg-[var(--fill-2)]"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTableId(t.id)}
                          title="Remove table"
                          className="flex h-6 w-6 items-center justify-center rounded text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </React.Fragment>
                );
              })}

              {visibleTables.length === 0 && visibleFixtures.length === 0 && (
                <div className="flex h-full flex-col items-center justify-center text-[var(--label-3)]">
                  <p className="text-sm font-semibold text-[var(--label-2)]">Empty Floor Zone</p>
                  <p className="mt-1 text-xs">Add a table or fixture from the Build panel.</p>
                </div>
              )}
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[12px] text-[var(--label-2)]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm border border-zinc-400 bg-[var(--bg-cell)]" /> Available</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm border border-amber-600 bg-amber-100" /> Occupied</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm border border-sky-600 bg-sky-100" /> Ordering</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm border border-rose-600 bg-rose-100" /> Alert</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> QR</span>
            </div>
            {mode === 'edit' && <span>Arrows nudge · Shift fine · R rotate · Ctrl+Z undo</span>}
          </div>
        </div>

        {/* Right Contextual Inspector */}
        <aside className="space-y-3">
          {selectedTable ? (
            <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-4">
              <div className="flex items-start justify-between gap-2 border-b border-[var(--separator)] pb-2.5">
                <div>
                  <h3 className="text-sm font-bold text-[var(--label)]">Table {tNum || selectedTable.table_number}</h3>
                  <p className="text-[12px] text-[var(--label-2)]">{tName || selectedTable.display_name}</p>
                </div>
                <StatusBadge tone={orderStatusTone(selectedTable.status)}>
                  {selectedTable.status.replace('_', ' ')}
                </StatusBadge>
              </div>

              <form onSubmit={saveTableDetails} className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[12px] font-medium text-[var(--label-2)]">Table #</label>
                    <input required value={tNum} onChange={(e) => setTNum(e.target.value)} className="mt-0.5 h-8 w-full rounded-lg border border-[var(--separator)] px-2 font-mono text-xs" />
                  </div>
                  <div>
                    <label className="text-[12px] font-medium text-[var(--label-2)]">Zone</label>
                    <select value={tZone} onChange={(e) => setTZone(e.target.value)} className="mt-0.5 h-8 w-full rounded-lg border border-[var(--separator)] px-2 text-xs">
                      <option value="">Unassigned</option>
                      {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[12px] font-medium text-[var(--label-2)]">Name</label>
                  <input required value={tName} onChange={(e) => setTName(e.target.value)} className="mt-0.5 h-8 w-full rounded-lg border border-[var(--separator)] px-2 text-xs" />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-[12px] font-medium text-[var(--label-2)]">Seats (Chairs)</label>
                    <div className="flex gap-1">
                      {[2, 4, 6, 8].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setTSeats(s)}
                          className={`h-5 rounded px-1.5 font-mono text-[12px] font-semibold ${
                            tSeats === s ? 'bg-zinc-900 text-white' : 'bg-[var(--fill-2)] text-[var(--label-2)] hover:bg-[var(--fill)]'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-1 flex h-8 items-center justify-between rounded-lg border border-[var(--separator)] px-1">
                    <button type="button" onClick={() => setTSeats((s) => Math.max(1, s - 1))} className="flex h-6 w-7 items-center justify-center rounded hover:bg-[var(--fill-2)]">-</button>
                    <span className="font-mono text-xs font-bold tabular-nums">{tSeats} chairs</span>
                    <button type="button" onClick={() => setTSeats((s) => Math.min(20, s + 1))} className="flex h-6 w-7 items-center justify-center rounded hover:bg-[var(--fill-2)]">+</button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {(['round', 'square', 'rectangle'] as const).map((sh) => (
                    <button
                      key={sh}
                      type="button"
                      onClick={() => setTShape(sh)}
                      className={`h-7 rounded-md border text-[12px] font-semibold capitalize ${
                        tShape === sh ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-[var(--separator)] text-[var(--label-2)] hover:bg-[var(--fill-2)]/55'
                      }`}
                    >
                      {sh}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="text-[12px] font-medium text-[var(--label-2)]">Assigned Waiter</label>
                  <select value={tWaiter} onChange={(e) => setTWaiter(e.target.value)} className="mt-0.5 h-8 w-full rounded-lg border border-[var(--separator)] px-2 text-xs">
                    <option value="">Unassigned</option>
                    {staffMembers.map((st) => (
                      <option key={st.user_id} value={st.user_id}>{st.full_name || st.email} ({st.role_code})</option>
                    ))}
                  </select>
                </div>

                {/* Size presets + W/H */}
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-[12px] font-medium text-[var(--label-2)]">Size (px)</label>
                    <div className="flex gap-1">
                      {TABLE_SIZE_PRESETS.map((sp) => (
                        <button
                          key={sp.label}
                          type="button"
                          onClick={() => {
                            setTW(sp.w);
                            setTH(sp.h);
                            applyTableGeo(selectedTable.id, { w: sp.w, h: sp.h });
                          }}
                          className="h-5 rounded bg-[var(--fill-2)] px-1.5 text-[12px] font-semibold text-[var(--label-2)] hover:bg-[var(--fill)]"
                        >
                          {sp.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <input
                      type="number" min={48} max={400} value={tW}
                      onChange={(e) => {
                        const v = clamp(Number(e.target.value) || 96, 48, 400);
                        setTW(v);
                        applyTableGeo(selectedTable.id, { w: v });
                      }}
                      className="h-8 w-full rounded-lg border border-[var(--separator)] px-2 font-mono text-xs tabular-nums"
                    />
                    <input
                      type="number" min={48} max={400} value={tH}
                      onChange={(e) => {
                        const v = clamp(Number(e.target.value) || 96, 48, 400);
                        setTH(v);
                        applyTableGeo(selectedTable.id, { h: v });
                      }}
                      className="h-8 w-full rounded-lg border border-[var(--separator)] px-2 font-mono text-xs tabular-nums"
                    />
                  </div>
                </div>

                {/* Smooth Rotation Slider */}
                <div>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-medium text-[var(--label-2)]">Rotation</span>
                    <span className="font-mono font-semibold text-[var(--label)] tabular-nums">{tR}°</span>
                  </div>
                  <input
                    type="range" min={0} max={345} step={15} value={tR}
                    onChange={(e) => {
                      const nr = Number(e.target.value);
                      setTR(nr);
                      applyTableGeo(selectedTable.id, { r: nr });
                    }}
                    className="mt-1 w-full accent-[#C2410C]"
                  />
                </div>

                <div className="flex gap-1.5">
                  <button type="submit" disabled={busyAction} className="h-8 flex-1 rounded-lg bg-zinc-900 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50">
                    Save Table
                  </button>
                  <button type="button" disabled={busyAction} onClick={() => void duplicateSelectedTable(selectedTable)} title="Duplicate table" className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--separator)] text-[var(--label-2)] hover:bg-[var(--fill-2)]/55">
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </form>

              {/* Assigned QR */}
              <div className="mt-3.5 border-t border-[var(--separator)] pt-3">
                <div className="flex items-center justify-between text-[12px] font-semibold uppercase tracking-wide text-[var(--label-2)]">
                  <span className="inline-flex items-center gap-1"><QrCode className="h-3 w-3" /> QR Code</span>
                  {selectedTable.token_version && <span className="font-mono text-[var(--label-3)]">v{selectedTable.token_version}</span>}
                </div>
                {selectedTable.opaque_code ? (
                  <div className="mt-2 flex items-center gap-2.5 rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/55 p-2">
                    {qrPreviews[selectedTable.opaque_code] && (
                      <img src={qrPreviews[selectedTable.opaque_code]} alt="QR" className="h-14 w-14 shrink-0 rounded border border-[var(--separator)] bg-[var(--bg-cell)] p-0.5" />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate font-mono text-[12px] text-[var(--label-2)]">{selectedTable.opaque_code}</p>
                      <div className="flex flex-wrap gap-1">
                        <button type="button" onClick={() => copyQrLink(selectedTable.opaque_code!)} className="inline-flex h-6 items-center gap-1 rounded border border-[var(--separator)] bg-[var(--bg-cell)] px-1.5 text-[12px] font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]">
                          {copiedCode === selectedTable.opaque_code ? <><Check className="h-2.5 w-2.5 text-emerald-600" /> Copied</> : <><Copy className="h-2.5 w-2.5" /> Link</>}
                        </button>
                        <a href={`${resolveQrBaseUrl()}/q/${selectedTable.opaque_code}`} target="_blank" rel="noreferrer" className="inline-flex h-6 items-center gap-1 rounded border border-[var(--separator)] bg-[var(--bg-cell)] px-1.5 text-[12px] font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]">
                          <ExternalLink className="h-2.5 w-2.5" /> Test
                        </a>
                        <button type="button" onClick={() => printSingleQr(selectedTable)} className="inline-flex h-6 items-center gap-1 rounded border border-[var(--separator)] bg-[var(--bg-cell)] px-1.5 text-[12px] font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]">
                          <Printer className="h-2.5 w-2.5" /> Tent
                        </button>
                      </div>
                      {confirmRegenId === selectedTable.id ? (
                        <div className="flex gap-1">
                          <button type="button" onClick={() => void regenerateTableQr(selectedTable.id)} className="h-5 rounded bg-rose-700 px-2 text-[12px] font-semibold text-white">Confirm</button>
                          <button type="button" onClick={() => setConfirmRegenId(null)} className="h-5 rounded border border-[var(--separator)] bg-[var(--bg-cell)] px-2 text-[12px]">Cancel</button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setConfirmRegenId(selectedTable.id)} className="inline-flex items-center gap-1 text-[12px] font-semibold text-rose-700 hover:underline">
                          <RefreshCw className="h-2.5 w-2.5" /> Regenerate
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-[var(--label-3)]">No active QR.</p>
                )}
              </div>

              {/* Status + Close Session + Delete */}
              <div className="mt-3.5 border-t border-[var(--separator)] pt-3">
                <div className="grid grid-cols-3 gap-1">
                  {['available', 'occupied', 'ordering', 'needs_service', 'closed'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={busyAction}
                      onClick={() => void setTableStatus(selectedTable.id, st)}
                      className={`h-6 rounded border text-[12px] font-semibold capitalize ${
                        selectedTable.status === st ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-[var(--separator)] text-[var(--label-2)] hover:bg-[var(--fill-2)]/55'
                      }`}
                    >
                      {st.replace('_', ' ')}
                    </button>
                  ))}
                </div>
                {selectedTable.open_session_id && (
                  <button type="button" onClick={() => void closeTableSession(selectedTable.id)} className="mt-2 inline-flex h-7 w-full items-center justify-center gap-1 rounded-lg border border-[var(--separator)] text-[12px] font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55">
                    <Lock className="h-3 w-3" /> Close Session
                  </button>
                )}
                <div className="mt-2">
                  {confirmDeleteTableId === selectedTable.id ? (
                    <div className="flex gap-1.5 rounded-lg border border-rose-200 bg-rose-50 p-2">
                      <button type="button" onClick={() => void deleteTable(selectedTable.id)} className="h-7 flex-1 rounded bg-rose-700 text-[12px] font-semibold text-white">Confirm Remove</button>
                      <button type="button" onClick={() => setConfirmDeleteTableId(null)} className="h-7 rounded border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-[12px]">Cancel</button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => setConfirmDeleteTableId(selectedTable.id)} className="inline-flex h-7 w-full items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50 text-[12px] font-semibold text-rose-700 hover:bg-rose-100">
                      <Trash2 className="h-3 w-3" /> Remove Table
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : selectedFixture ? (
            <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-4">
              <div className="flex items-center justify-between border-b border-[var(--separator)] pb-2.5">
                <h3 className="text-sm font-bold text-[var(--label)]">Edit Fixture</h3>
                <span className="rounded bg-[var(--fill-2)] px-2 py-0.5 font-mono text-[12px] uppercase text-[var(--label-2)]">{fKind}</span>
              </div>
              <form onSubmit={saveFixtureDetails} className="mt-3 space-y-3">
                <div>
                  <label className="text-[12px] font-medium text-[var(--label-2)]">Label</label>
                  <input value={fLabel} onChange={(e) => setFLabel(e.target.value)} className="mt-0.5 h-8 w-full rounded-lg border border-[var(--separator)] px-2 text-xs" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[12px] font-medium text-[var(--label-2)]">Type</label>
                    <select value={fKind} onChange={(e) => setFKind(e.target.value as FixtureKind)} className="mt-0.5 h-8 w-full rounded-lg border border-[var(--separator)] px-2 text-xs">
                      {FIXTURE_PRESETS.map((fp) => <option key={fp.kind} value={fp.kind}>{fp.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[12px] font-medium text-[var(--label-2)]">Zone</label>
                    <select value={fZone} onChange={(e) => setFZone(e.target.value)} className="mt-0.5 h-8 w-full rounded-lg border border-[var(--separator)] px-2 text-xs">
                      <option value="">Unassigned</option>
                      {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-[12px] font-medium text-[var(--label-2)]">Size (px)</label>
                    <div className="flex gap-1">
                      {FIXTURE_SIZE_PRESETS.map((sp) => (
                        <button
                          key={sp.label}
                          type="button"
                          onClick={() => {
                            setFW(sp.w);
                            setFH(sp.h);
                            applyFixtureGeo(selectedFixture.id, { w: sp.w, h: sp.h });
                          }}
                          className="h-5 rounded bg-[var(--fill-2)] px-1.5 text-[12px] font-semibold text-[var(--label-2)] hover:bg-[var(--fill)]"
                        >
                          {sp.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <input
                      type="number" min={8} max={920} value={fW}
                      onChange={(e) => {
                        const v = clamp(Number(e.target.value) || 80, 8, 920);
                        setFW(v);
                        applyFixtureGeo(selectedFixture.id, { w: v });
                      }}
                      className="h-8 w-full rounded-lg border border-[var(--separator)] px-2 font-mono text-xs tabular-nums"
                    />
                    <input
                      type="number" min={8} max={580} value={fH}
                      onChange={(e) => {
                        const v = clamp(Number(e.target.value) || 40, 8, 580);
                        setFH(v);
                        applyFixtureGeo(selectedFixture.id, { h: v });
                      }}
                      className="h-8 w-full rounded-lg border border-[var(--separator)] px-2 font-mono text-xs tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-medium text-[var(--label-2)]">Rotation</span>
                    <span className="font-mono font-semibold text-[var(--label)] tabular-nums">{fR}°</span>
                  </div>
                  <input
                    type="range" min={0} max={345} step={15} value={fR}
                    onChange={(e) => {
                      const nr = Number(e.target.value);
                      setFR(nr);
                      applyFixtureGeo(selectedFixture.id, { r: nr });
                    }}
                    className="mt-1 w-full accent-[#C2410C]"
                  />
                </div>
                <div className="flex gap-1.5">
                  <button type="submit" disabled={busyAction} className="h-8 flex-1 rounded-lg bg-zinc-900 text-xs font-semibold text-white hover:bg-zinc-800">Save Fixture</button>
                  <button type="button" disabled={busyAction} onClick={() => void duplicateSelectedFixture(selectedFixture)} title="Duplicate fixture" className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--separator)] text-[var(--label-2)] hover:bg-[var(--fill-2)]/55">
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button type="button" disabled={busyAction} onClick={() => void deleteFixture(selectedFixture.id)} className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100">
                  <Trash2 className="h-3.5 w-3.5" /> Delete Fixture
                </button>
              </form>
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-4">
              <h3 className="text-sm font-bold text-[var(--label)]">Floor Summary</h3>
              <p className="mt-0.5 text-[12px] text-[var(--label-2)]">Select any table or fixture to customize it.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-[var(--fill-2)]/55 p-2.5">
                  <p className="text-[12px] uppercase text-[var(--label-3)]">Tables</p>
                  <p className="font-mono text-lg font-bold text-[var(--label)] tabular-nums">{visibleTables.length}</p>
                </div>
                <div className="rounded-lg bg-[var(--fill-2)]/55 p-2.5">
                  <p className="text-[12px] uppercase text-[var(--label-3)]">Seats</p>
                  <p className="font-mono text-lg font-bold text-[var(--label)] tabular-nums">{totalSeats}</p>
                </div>
                <div className="rounded-lg bg-[var(--fill-2)]/55 p-2.5">
                  <p className="text-[12px] uppercase text-[var(--label-3)]">Assigned</p>
                  <p className="font-mono text-lg font-bold text-emerald-700 tabular-nums">{assignedCount}/{visibleTables.length}</p>
                </div>
                <div className="rounded-lg bg-[var(--fill-2)]/55 p-2.5">
                  <p className="text-[12px] uppercase text-[var(--label-3)]">Requests</p>
                  <p className="font-mono text-lg font-bold text-amber-700 tabular-nums">{openRequestsCount}</p>
                </div>
              </div>
              <button type="button" onClick={onPrintAll} className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55">
                <Printer className="h-3.5 w-3.5" />
                Print All QR Tents
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
