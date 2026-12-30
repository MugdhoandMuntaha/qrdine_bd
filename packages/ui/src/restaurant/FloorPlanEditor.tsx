'use client';

import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Undo2,
  Redo2,
  Save,
  Plus,
  Copy,
  Check,
  Trash2,
  Eye,
  PencilRuler,
  Pencil,
  Download,
  Maximize2,
  Minimize2,
  RotateCw,
  ArrowUpToLine,
  ArrowDownToLine,
  Lock,
  Unlock,
  EyeOff,
  ClipboardPaste,
} from 'lucide-react';
import QRCode from 'qrcode';
import { APP_URLS } from '../urls';
import { printHtmlDocument } from '../printHtml';
import {
  ALIGN_THRESHOLD,
  CANVAS_H,
  CANVAS_W,
  FIXTURE_MAX_H,
  FIXTURE_MAX_W,
  FIXTURE_MIN_H,
  FIXTURE_MIN_W,
  FIXTURE_PRESETS,
  RULER_SIZE,
  TABLE_MAX_SIZE,
  TABLE_MIN_SIZE,
  TABLE_PRESETS,
  TOOL_META,
  buildSnapshot,
  clamp,
  computeChairPositions,
  fixtureStyle,
  getInitials,
  getWaiterColor,
  selectionKey,
  tableStatusColors,
  type AlignMode,
  type CanvasBackdrop,
  type CustomGuide,
  type DistributeAxis,
  type FixtureKind,
  type FloorFixture,
  type FloorTable,
  type FloorZone,
  type Geometry,
  type HistoryEntry,
  type LayerMetaMap,
  type LayoutSnapshot,
  type MatchSizeDim,
  type SelectionItem,
  type StaffMember,
  type ToolId,
} from './floor-plan/types';
import {
  alignSelection,
  clampRotatedPos,
  cloneSnapshot,
  computeAngleFromPointer,
  computeWallDrawGeometry,
  distributeSelection,
  getItemGeo,
  getSelectionBounds,
  getVisualBounds,
  itemsInMarquee,
  matchSelectionSize,
  normalizeAngle,
  normalizeRect,
  snapValue,
  type Rect,
} from './floor-plan/geometry';
import { exportFloorPlanPng } from './floor-plan/exportFloorPlanPng';
import { PhotoshopToolRail } from './floor-plan/PhotoshopToolRail';
import { ArtboardRulers, CustomGuidesOverlay } from './floor-plan/RulersAndGuides';
import { AlignIcon, DistributeIcon, StudioRightPanels, type RightPanelTab } from './floor-plan/StudioRightPanels';

export type { FloorZone, FloorTable, FloorFixture, FixtureKind, StaffMember };

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const RESIZE_HANDLES: Array<{ h: ResizeHandle; cls: string; sx: number; sy: number; cursor: string }> = [
  { h: 'nw', cls: '-top-1.5 -left-1.5', sx: -1, sy: -1, cursor: 'nwse-resize' },
  { h: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2', sx: 0, sy: -1, cursor: 'ns-resize' },
  { h: 'ne', cls: '-top-1.5 -right-1.5', sx: 1, sy: -1, cursor: 'nesw-resize' },
  { h: 'e', cls: 'top-1/2 -right-1.5 -translate-y-1/2', sx: 1, sy: 0, cursor: 'ew-resize' },
  { h: 'se', cls: '-bottom-1.5 -right-1.5', sx: 1, sy: 1, cursor: 'nwse-resize' },
  { h: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2', sx: 0, sy: 1, cursor: 'ns-resize' },
  { h: 'sw', cls: '-bottom-1.5 -left-1.5', sx: -1, sy: 1, cursor: 'nesw-resize' },
  { h: 'w', cls: 'top-1/2 -left-1.5 -translate-y-1/2', sx: -1, sy: 0, cursor: 'ew-resize' },
];

type DragState =
  | {
      type: 'move';
      startClientX: number;
      startClientY: number;
      items: SelectionItem[];
      origins: Record<string, Geometry>;
      preSnapshot: LayoutSnapshot;
      moved: boolean;
    }
  | {
      type: 'resize';
      handle: ResizeHandle;
      sx: number;
      sy: number;
      kind: 'table' | 'fixture';
      id: string;
      startClientX: number;
      startClientY: number;
      orig: Geometry;
      preSnapshot: LayoutSnapshot;
      moved: boolean;
    }
  | {
      type: 'rotate';
      kind: 'table' | 'fixture';
      id: string;
      cx: number;
      cy: number;
      orig: Geometry;
      preSnapshot: LayoutSnapshot;
      moved: boolean;
    }
  | {
      type: 'marquee';
      startX: number;
      startY: number;
      additive: boolean;
      baseSelection: SelectionItem[];
    }
  | {
      type: 'wallDraw';
      kind: FixtureKind;
      startX: number;
      startY: number;
      curX: number;
      curY: number;
      shiftKey: boolean;
    }
  | {
      type: 'pan';
      startClientX: number;
      startClientY: number;
      startScrollLeft: number;
      startScrollTop: number;
    }
  | {
      type: 'guide';
      guideId: string;
      axis: 'v' | 'h';
      isNew: boolean;
    };

interface ClipboardItem {
  kind: 'table' | 'fixture';
  tableData?: Omit<FloorTable, 'id'> & { geo: Geometry };
  fixtureData?: Omit<FloorFixture, 'id'> & { geo: Geometry };
}

const MAX_HISTORY = 40;
const STORAGE_PREFS_KEY = 'qrdine_floor_studio_prefs_v1';
const STORAGE_LAYERS_KEY = 'qrdine_floor_studio_layers_v1';

function backdropCss(backdrop: CanvasBackdrop, snapStep: number): React.CSSProperties {
  const step = snapStep > 0 ? snapStep : 16;
  if (backdrop === 'blueprint') {
    return {
      backgroundColor: '#0F2540',
      backgroundImage:
        'linear-gradient(rgba(147,197,253,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(147,197,253,0.14) 1px, transparent 1px), linear-gradient(rgba(147,197,253,0.28) 1px, transparent 1px), linear-gradient(90deg, rgba(147,197,253,0.28) 1px, transparent 1px)',
      backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
    };
  }
  if (backdrop === 'dark') {
    return {
      backgroundColor: '#1E1E24',
      backgroundImage: 'radial-gradient(rgba(255,255,255,0.14) 1px, transparent 1px)',
      backgroundSize: `${step}px ${step}px`,
    };
  }
  if (backdrop === 'checker') {
    return {
      backgroundColor: '#FFFFFF',
      backgroundImage:
        'linear-gradient(45deg, #e5e7eb 25%, transparent 25%), linear-gradient(-45deg, #e5e7eb 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e7eb 75%), linear-gradient(-45deg, transparent 75%, #e5e7eb 75%)',
      backgroundSize: '24px 24px',
      backgroundPosition: '0 0, 0 12px, 12px -12px, -12px 0',
    };
  }
  return {
    backgroundColor: '#FCFBF9',
    backgroundImage: 'radial-gradient(rgba(24,24,27,0.13) 1px, transparent 1px)',
    backgroundSize: `${step}px ${step}px`,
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
  const [activeTool, setActiveTool] = useState<ToolId>('move');
  const [spacePanActive, setSpacePanActive] = useState(false);
  const [rightTab, setRightTab] = useState<RightPanelTab>('props');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [activeZoneId, setActiveZoneId] = useState<string>('all');
  const [backdrop, setBackdrop] = useState<CanvasBackdrop>('paper');
  const [snapStep, setSnapStep] = useState<number>(0);
  const [showRulers, setShowRulers] = useState(true);
  const [smartGuidesEnabled, setSmartGuidesEnabled] = useState(true);
  const [showChairs, setShowChairs] = useState(true);
  const [showWaiterColors, setShowWaiterColors] = useState(true);
  const [customGuides, setCustomGuides] = useState<CustomGuide[]>([]);

  const [zoomMode, setZoomMode] = useState<'fit' | 'manual'>('fit');
  const [manualZoom, setManualZoom] = useState<number>(1);
  const [fitZoom, setFitZoom] = useState<number>(0.85);
  const zoom = zoomMode === 'fit' ? fitZoom : manualZoom;

  const [activeTablePresetIdx, setActiveTablePresetIdx] = useState<number>(1); // 4-Top Square
  const [activeWallKind, setActiveWallKind] = useState<FixtureKind>('wall');
  const [paintWaiterId, setPaintWaiterId] = useState<string | null>(null);
  const [highlightWaiterId, setHighlightWaiterId] = useState<string | null>(null);

  const [layerMeta, setLayerMeta] = useState<LayerMetaMap>({});
  const [selection, setSelection] = useState<SelectionItem[]>([]);
  const [clipboard, setClipboard] = useState<ClipboardItem[]>([]);

  const initialSnapRef = useRef<LayoutSnapshot | null>(null);
  if (!initialSnapRef.current) {
    initialSnapRef.current = buildSnapshot(tables, fixtures);
  }
  const [draft, setDraft] = useState<LayoutSnapshot>(() => cloneSnapshot(initialSnapRef.current!));
  const [dirty, setDirty] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>(() => [
    { id: 'init', label: 'Initial Layout', timestamp: Date.now(), snapshot: cloneSnapshot(initialSnapRef.current!) },
  ]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);

  const [interacting, setInteracting] = useState(false);
  const [marqueeRect, setMarqueeRect] = useState<Rect | null>(null);
  const [wallPreview, setWallPreview] = useState<Geometry | null>(null);
  const [cursorArt, setCursorArt] = useState<{ x: number; y: number } | null>(null);
  const [guides, setGuides] = useState<{
    v: number | null;
    h: number | null;
    gap: { axis: 'h' | 'v'; x: number; y: number; w: number; h: number; label: string } | null;
  }>({ v: null, h: null, gap: null });
  const [hud, setHud] = useState<{ label: string; x: number; y: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; target: SelectionItem | null } | null>(null);

  // Feedback & busy states
  const [savingLayout, setSavingLayout] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [feedback, setFeedback] = useState<{ ok?: string; err?: string }>({});
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [confirmRegenId, setConfirmRegenId] = useState<string | null>(null);
  const [confirmDeleteTableId, setConfirmDeleteTableId] = useState<string | null>(null);

  // Zone CRUD state
  const [addingZone, setAddingZone] = useState(false);
  const [newZoneName, setNewZoneName] = useState('');
  const [renamingZone, setRenamingZone] = useState(false);
  const [renameZoneName, setRenameZoneName] = useState('');
  const [confirmDeleteZone, setConfirmDeleteZone] = useState(false);

  // Single-item inspector state
  const [tNum, setTNum] = useState('');
  const [tName, setTName] = useState('');
  const [tZone, setTZone] = useState('');
  const [tSeats, setTSeats] = useState(4);
  const [tShape, setTShape] = useState<'round' | 'square' | 'rectangle'>('square');
  const [tWaiter, setTWaiter] = useState('');
  const [tW, setTW] = useState(96);
  const [tH, setTH] = useState(96);
  const [tR, setTR] = useState(0);

  const [fLabel, setFLabel] = useState('');
  const [fKind, setFKind] = useState<FixtureKind>('wall');
  const [fZone, setFZone] = useState('');
  const [fW, setFW] = useState(120);
  const [fH, setFH] = useState(40);
  const [fR, setFR] = useState(0);

  const viewportRef = useRef<HTMLDivElement>(null);
  const artboardRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const historySeqRef = useRef(1);

  const flashOk = useCallback((msg: string) => {
    setFeedback({ ok: msg });
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFeedback({}), 2600);
  }, []);

  // Load persisted studio preferences & layer metadata
  useEffect(() => {
    const syncAutoBackdrop = () => {
      const isDark =
        document.documentElement.getAttribute('data-theme') === 'dark' ||
        (!document.documentElement.getAttribute('data-theme') &&
          window.matchMedia?.('(prefers-color-scheme: dark)').matches);
      setBackdrop((prev) => (prev === 'blueprint' || prev === 'checker' ? prev : isDark ? 'dark' : 'paper'));
    };

    try {
      const rawPrefs = localStorage.getItem(STORAGE_PREFS_KEY);
      if (rawPrefs) {
        const p = JSON.parse(rawPrefs);
        if (p.backdrop && ['blueprint', 'checker'].includes(p.backdrop)) {
          setBackdrop(p.backdrop);
        } else {
          syncAutoBackdrop();
        }
        if (typeof p.showRulers === 'boolean') setShowRulers(p.showRulers);
        if (typeof p.snapStep === 'number') setSnapStep(p.snapStep);
        if (typeof p.smartGuidesEnabled === 'boolean') setSmartGuidesEnabled(p.smartGuidesEnabled);
        if (typeof p.showChairs === 'boolean') setShowChairs(p.showChairs);
        if (typeof p.showWaiterColors === 'boolean') setShowWaiterColors(p.showWaiterColors);
      } else {
        syncAutoBackdrop();
      }
      const rawLayers = localStorage.getItem(STORAGE_LAYERS_KEY);
      if (rawLayers) {
        const parsed = JSON.parse(rawLayers);
        if (parsed && typeof parsed === 'object') setLayerMeta(parsed);
      }
    } catch {
      syncAutoBackdrop();
    }

    const observer = new MutationObserver(() => syncAutoBackdrop());
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_PREFS_KEY,
        JSON.stringify({ backdrop, showRulers, snapStep, smartGuidesEnabled, showChairs, showWaiterColors })
      );
    } catch {
      // ignore
    }
  }, [backdrop, showRulers, snapStep, smartGuidesEnabled, showChairs, showWaiterColors]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LAYERS_KEY, JSON.stringify(layerMeta));
    } catch {
      // ignore
    }
  }, [layerMeta]);

  // Body scroll lock when fullscreen studio is active
  useEffect(() => {
    if (!isFullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isFullscreen]);

  // Sync draft when backend tables/fixtures change (and not dirty)
  useEffect(() => {
    if (dirty || interacting) return;
    const snap = buildSnapshot(tables, fixtures);
    setDraft(snap);
  }, [tables, fixtures, dirty, interacting]);

  // Auto-fit zoom calculation
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const computeFit = () => {
      const rulerPad = showRulers ? RULER_SIZE : 0;
      const availW = Math.max(280, el.clientWidth - 40 - rulerPad);
      const availH = Math.max(220, el.clientHeight - 40 - rulerPad);
      const z = Math.min(availW / CANVAS_W, availH / CANVAS_H, 1.35);
      setFitZoom(clamp(Math.round(z * 100) / 100, 0.35, 1.35));
    };
    computeFit();
    const ro = new ResizeObserver(computeFit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showRulers, isFullscreen]);

  // Clear paint waiter if staff list changes
  useEffect(() => {
    if (paintWaiterId && !staffMembers.some((s) => s.user_id === paintWaiterId)) {
      setPaintWaiterId(null);
    }
  }, [staffMembers, paintWaiterId]);

  const singleItem = selection.length === 1 ? selection[0] : null;
  const selectedTable = useMemo(
    () => (singleItem?.kind === 'table' ? tables.find((t) => t.id === singleItem.id) ?? null : null),
    [singleItem, tables]
  );
  const selectedFixture = useMemo(
    () => (singleItem?.kind === 'fixture' ? fixtures.find((f) => f.id === singleItem.id) ?? null : null),
    [singleItem, fixtures]
  );

  // Sync inspector fields when single selection changes
  useEffect(() => {
    if (selectedTable) {
      const g = draft.tables[selectedTable.id] ?? { x: 64, y: 64, w: 96, h: 96, r: 0 };
      setTNum(selectedTable.table_number);
      setTName(selectedTable.display_name);
      setTZone(selectedTable.zone_id || '');
      setTSeats(selectedTable.seats_count);
      setTShape(selectedTable.shape);
      setTWaiter(selectedTable.assigned_waiter_user_id || '');
      setTW(Math.round(g.w));
      setTH(Math.round(g.h));
      setTR(normalizeAngle(g.r));
      setConfirmRegenId(null);
      setConfirmDeleteTableId(null);
    } else if (selectedFixture) {
      const g = draft.fixtures[selectedFixture.id] ?? {
        x: selectedFixture.pos_x,
        y: selectedFixture.pos_y,
        w: selectedFixture.width,
        h: selectedFixture.height,
        r: selectedFixture.rotation_deg,
      };
      setFLabel(selectedFixture.label || '');
      setFKind(selectedFixture.kind);
      setFZone(selectedFixture.zone_id || '');
      setFW(Math.round(g.w));
      setFH(Math.round(g.h));
      setFR(normalizeAngle(g.r));
    }
  }, [selectedTable?.id, selectedFixture?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const commitHistory = useCallback(
    (label: string, nextSnapshot: LayoutSnapshot, markDirty = true) => {
      const entry: HistoryEntry = {
        id: `h-${historySeqRef.current++}`,
        label,
        timestamp: Date.now(),
        snapshot: cloneSnapshot(nextSnapshot),
      };
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        const appended = [...sliced, entry];
        return appended.length > MAX_HISTORY ? appended.slice(appended.length - MAX_HISTORY) : appended;
      });
      setHistoryIndex((prev) => Math.min(MAX_HISTORY - 1, prev + 1));
      setDraft(cloneSnapshot(nextSnapshot));
      if (markDirty) setDirty(true);
    },
    [historyIndex]
  );

  const handleJumpHistory = useCallback(
    (idx: number) => {
      const target = history[idx];
      if (!target) return;
      setHistoryIndex(idx);
      setDraft(cloneSnapshot(target.snapshot));
      setDirty(true);
      flashOk(`Restored: ${target.label}`);
    },
    [history, flashOk]
  );

  const handleUndo = useCallback(() => {
    if (historyIndex <= 0) return;
    handleJumpHistory(historyIndex - 1);
  }, [historyIndex, handleJumpHistory]);

  const handleRedo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    handleJumpHistory(historyIndex + 1);
  }, [historyIndex, history.length, handleJumpHistory]);

  const visibleTables = useMemo(
    () => (activeZoneId === 'all' ? tables : tables.filter((t) => t.zone_id === activeZoneId)),
    [tables, activeZoneId]
  );
  const visibleFixtures = useMemo(
    () => (activeZoneId === 'all' ? fixtures : fixtures.filter((f) => f.zone_id === activeZoneId)),
    [fixtures, activeZoneId]
  );

  const selectedKeys = useMemo(() => new Set(selection.map(selectionKey)), [selection]);

  const getZIndex = useCallback(
    (item: SelectionItem): number => {
      const meta = layerMeta[selectionKey(item)];
      if (meta?.zIndex !== undefined) return meta.zIndex;
      if (item.kind === 'fixture') {
        const idx = fixtures.findIndex((f) => f.id === item.id);
        return idx >= 0 ? idx : 1;
      }
      const idx = tables.findIndex((t) => t.id === item.id);
      return fixtures.length + (idx >= 0 ? idx : 1);
    },
    [layerMeta, fixtures, tables]
  );

  const clientToArtboard = useCallback(
    (clientX: number, clientY: number) => {
      const el = artboardRef.current;
      if (!el) return { x: 0, y: 0 };
      const rect = el.getBoundingClientRect();
      return {
        x: (clientX - rect.left) / zoom,
        y: (clientY - rect.top) / zoom,
      };
    },
    [zoom]
  );

  const resolveQrBaseUrl = useCallback((): string => {
    try {
      const saved = localStorage.getItem('qrdine_qr_base_url');
      const trimmed = saved?.trim() || '';
      const isStalePortalOrigin = /qrdine-(admin|staff|kitchen|super-admin)\.vercel\.app/i.test(trimmed);
      if (trimmed && !isStalePortalOrigin) return trimmed.replace(/\/+$/, '');
      if (isStalePortalOrigin) localStorage.removeItem('qrdine_qr_base_url');
    } catch {
      // ignore
    }
    return APP_URLS.customerQrOrigin;
  }, []);

  const applyTableGeo = useCallback(
    (id: string, patch: Partial<Geometry>) => {
      setDraft((prev) => {
        const cur = prev.tables[id];
        if (!cur) return prev;
        const w = patch.w !== undefined ? clamp(Math.round(patch.w), TABLE_MIN_SIZE, TABLE_MAX_SIZE) : cur.w;
        const h = patch.h !== undefined ? clamp(Math.round(patch.h), TABLE_MIN_SIZE, TABLE_MAX_SIZE) : cur.h;
        const r = patch.r !== undefined ? normalizeAngle(patch.r) : cur.r;
        const pos = clampRotatedPos(patch.x !== undefined ? patch.x : cur.x, patch.y !== undefined ? patch.y : cur.y, w, h, r);
        return {
          ...prev,
          tables: { ...prev.tables, [id]: { x: pos.x, y: pos.y, w, h, r } },
        };
      });
      setDirty(true);
    },
    []
  );

  const applyFixtureGeo = useCallback(
    (id: string, patch: Partial<Geometry>) => {
      setDraft((prev) => {
        const cur = prev.fixtures[id];
        if (!cur) return prev;
        const w = patch.w !== undefined ? clamp(Math.round(patch.w), FIXTURE_MIN_W, FIXTURE_MAX_W) : cur.w;
        const h = patch.h !== undefined ? clamp(Math.round(patch.h), FIXTURE_MIN_H, FIXTURE_MAX_H) : cur.h;
        const r = patch.r !== undefined ? normalizeAngle(patch.r) : cur.r;
        const pos = clampRotatedPos(patch.x !== undefined ? patch.x : cur.x, patch.y !== undefined ? patch.y : cur.y, w, h, r);
        return {
          ...prev,
          fixtures: { ...prev.fixtures, [id]: { x: pos.x, y: pos.y, w, h, r } },
        };
      });
      setDirty(true);
    },
    []
  );

  const nextTableNumber = useCallback(() => {
    let n = tables.length + 1;
    const used = new Set(tables.map((t) => t.table_number.toUpperCase()));
    while (used.has(`T${n}`)) n++;
    return { num: `T${n}`, name: `Table ${n}` };
  }, [tables]);

  // API Helpers
  const saveLayout = useCallback(async () => {
    setSavingLayout(true);
    setFeedback({});
    try {
      const res = await fetch('/api/restaurant/tables', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_floor_layout',
          tables: tables.map((t) => {
            const g = draft.tables[t.id] ?? { x: 64, y: 64, w: 96, h: 96, r: 0 };
            return {
              tableId: t.id,
              posX: Math.round(g.x),
              posY: Math.round(g.y),
              width: clamp(Math.round(g.w), TABLE_MIN_SIZE, TABLE_MAX_SIZE),
              height: clamp(Math.round(g.h), TABLE_MIN_SIZE, TABLE_MAX_SIZE),
              rotationDeg: normalizeAngle(g.r),
            };
          }),
          fixtures: fixtures.map((f) => {
            const g = draft.fixtures[f.id] ?? { x: f.pos_x, y: f.pos_y, w: f.width, h: f.height, r: f.rotation_deg };
            return {
              fixtureId: f.id,
              posX: Math.round(g.x),
              posY: Math.round(g.y),
              width: clamp(Math.round(g.w), FIXTURE_MIN_W, FIXTURE_MAX_W),
              height: clamp(Math.round(g.h), FIXTURE_MIN_H, FIXTURE_MAX_H),
              rotationDeg: normalizeAngle(g.r),
            };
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
          return g
            ? { ...t, pos_x: Math.round(g.x), pos_y: Math.round(g.y), width: Math.round(g.w), height: Math.round(g.h), rotation_deg: normalizeAngle(g.r) }
            : t;
        })
      );
      setFixtures((prev) =>
        prev.map((f) => {
          const g = draft.fixtures[f.id];
          return g
            ? { ...f, pos_x: Math.round(g.x), pos_y: Math.round(g.y), width: Math.round(g.w), height: Math.round(g.h), rotation_deg: normalizeAngle(g.r) }
            : f;
        })
      );
      setDirty(false);
      flashOk('Layout saved to database.');
    } finally {
      setSavingLayout(false);
    }
  }, [tables, fixtures, draft, setTables, setFixtures, flashOk]);

  const createTableAt = useCallback(
    async (
      preset: (typeof TABLE_PRESETS)[number],
      pos?: { x: number; y: number },
      overrides?: Partial<{ seats: number; shape: FloorTable['shape']; w: number; h: number; r: number; waiterId: string | null; zoneId: string | null; displayName: string }>
    ) => {
      setBusyAction(true);
      setFeedback({});
      try {
        const next = nextTableNumber();
        const w = clamp(Math.round(overrides?.w ?? preset.w), TABLE_MIN_SIZE, TABLE_MAX_SIZE);
        const h = clamp(Math.round(overrides?.h ?? preset.h), TABLE_MIN_SIZE, TABLE_MAX_SIZE);
        const r = normalizeAngle(overrides?.r ?? 0);
        const offset = (tables.length % 5) * 24;
        const rawX = pos ? snapValue(pos.x - w / 2, snapStep) : snapValue(96 + offset, snapStep);
        const rawY = pos ? snapValue(pos.y - h / 2, snapStep) : snapValue(96 + offset, snapStep);
        const clamped = clampRotatedPos(rawX, rawY, w, h, r);

        const res = await fetch('/api/restaurant/tables', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create_table',
            tableNumber: next.num,
            displayName: overrides?.displayName ?? next.name,
            zoneId: overrides?.zoneId !== undefined ? overrides.zoneId : activeZoneId !== 'all' ? activeZoneId : null,
            seatsCount: overrides?.seats ?? preset.seats,
            shape: overrides?.shape ?? preset.shape,
            assignedWaiterUserId: overrides?.waiterId ?? null,
            posX: clamped.x,
            posY: clamped.y,
            width: w,
            height: h,
            rotationDeg: r,
          }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFeedback({ err: d.error || 'Could not add table.' });
          return null;
        }
        const wm = overrides?.waiterId ? staffMembers.find((s) => s.user_id === overrides.waiterId) : null;
        const created: FloorTable = {
          ...d.created,
          waiter_name: wm?.full_name ?? d.created?.waiter_name ?? null,
          waiter_email: wm?.email ?? d.created?.waiter_email ?? null,
        };
        if (created?.id) {
          setTables((prev) => [...prev, created]);
          const nextSnap = cloneSnapshot(draft);
          nextSnap.tables[created.id] = {
            x: created.pos_x ?? clamped.x,
            y: created.pos_y ?? clamped.y,
            w: created.width ?? w,
            h: created.height ?? h,
            r: normalizeAngle(created.rotation_deg ?? r),
          };
          commitHistory(`Add ${created.table_number}`, nextSnap, false);
          if (created.opaque_code) onEnsureQrPreview(created.opaque_code);
          setSelection([{ kind: 'table', id: created.id }]);
          flashOk(`Placed ${created.table_number}.`);
          return created;
        }
        return null;
      } finally {
        setBusyAction(false);
      }
    },
    [nextTableNumber, tables.length, snapStep, activeZoneId, staffMembers, setTables, draft, commitHistory, onEnsureQrPreview, flashOk]
  );

  const createFixtureFromGeo = useCallback(
    async (kind: FixtureKind, geo: Geometry, labelOverride?: string, zoneOverride?: string | null) => {
      setBusyAction(true);
      setFeedback({});
      try {
        const preset = FIXTURE_PRESETS.find((p) => p.kind === kind);
        const label = labelOverride !== undefined ? labelOverride : preset?.label ?? kind;
        const res = await fetch('/api/restaurant/tables', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create_fixture',
            kind,
            label,
            zoneId: zoneOverride !== undefined ? zoneOverride : activeZoneId !== 'all' ? activeZoneId : null,
            posX: Math.round(geo.x),
            posY: Math.round(geo.y),
            width: clamp(Math.round(geo.w), FIXTURE_MIN_W, FIXTURE_MAX_W),
            height: clamp(Math.round(geo.h), FIXTURE_MIN_H, FIXTURE_MAX_H),
            rotationDeg: normalizeAngle(geo.r),
          }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFeedback({ err: d.error || 'Could not add fixture.' });
          return null;
        }
        const created = d.created as FloorFixture;
        if (created?.id) {
          setFixtures((prev) => [...prev, created]);
          const nextSnap = cloneSnapshot(draft);
          nextSnap.fixtures[created.id] = {
            x: created.pos_x,
            y: created.pos_y,
            w: created.width,
            h: created.height,
            r: normalizeAngle(created.rotation_deg ?? 0),
          };
          commitHistory(`Draw ${label || kind}`, nextSnap, false);
          setSelection([{ kind: 'fixture', id: created.id }]);
          flashOk(`Added ${label || kind}.`);
          return created;
        }
        return null;
      } finally {
        setBusyAction(false);
      }
    },
    [activeZoneId, setFixtures, draft, commitHistory, flashOk]
  );

  const duplicateSelectedTable = useCallback(
    async (t: FloorTable) => {
      const g = draft.tables[t.id] ?? { x: 80, y: 80, w: 96, h: 96, r: 0 };
      await createTableAt(
        TABLE_PRESETS[0],
        { x: g.x + g.w / 2 + 28, y: g.y + g.h / 2 + 28 },
        {
          seats: t.seats_count,
          shape: t.shape,
          w: g.w,
          h: g.h,
          r: g.r,
          waiterId: t.assigned_waiter_user_id,
          zoneId: t.zone_id,
          displayName: `${t.display_name} Copy`,
        }
      );
    },
    [draft.tables, createTableAt]
  );

  const duplicateSelectedFixture = useCallback(
    async (fx: FloorFixture) => {
      const g = draft.fixtures[fx.id] ?? { x: fx.pos_x, y: fx.pos_y, w: fx.width, h: fx.height, r: fx.rotation_deg };
      const p = clampRotatedPos(g.x + 24, g.y + 24, g.w, g.h, g.r);
      await createFixtureFromGeo(fx.kind, { ...g, x: p.x, y: p.y }, fx.label, fx.zone_id);
    },
    [draft.fixtures, createFixtureFromGeo]
  );

  const duplicateSelection = useCallback(async () => {
    if (selection.length === 0) return;
    for (const item of selection) {
      if (item.kind === 'table') {
        const t = tables.find((x) => x.id === item.id);
        if (t) await duplicateSelectedTable(t);
      } else {
        const f = fixtures.find((x) => x.id === item.id);
        if (f) await duplicateSelectedFixture(f);
      }
    }
  }, [selection, tables, fixtures, duplicateSelectedTable, duplicateSelectedFixture]);

  const copySelectionToClipboard = useCallback(() => {
    if (selection.length === 0) return;
    const copied: ClipboardItem[] = [];
    for (const item of selection) {
      if (item.kind === 'table') {
        const t = tables.find((x) => x.id === item.id);
        const g = draft.tables[item.id];
        if (t && g) {
          const { id: _id, ...rest } = t;
          copied.push({ kind: 'table', tableData: { ...rest, geo: { ...g } } });
        }
      } else {
        const f = fixtures.find((x) => x.id === item.id);
        const g = draft.fixtures[item.id];
        if (f && g) {
          const { id: _id, ...rest } = f;
          copied.push({ kind: 'fixture', fixtureData: { ...rest, geo: { ...g } } });
        }
      }
    }
    setClipboard(copied);
    flashOk(`Copied ${copied.length} layer${copied.length === 1 ? '' : 's'}.`);
  }, [selection, tables, fixtures, draft, flashOk]);

  const pasteClipboard = useCallback(async () => {
    if (clipboard.length === 0) return;
    for (const ci of clipboard) {
      if (ci.kind === 'table' && ci.tableData) {
        const td = ci.tableData;
        await createTableAt(
          TABLE_PRESETS[0],
          { x: td.geo.x + td.geo.w / 2 + 28, y: td.geo.y + td.geo.h / 2 + 28 },
          {
            seats: td.seats_count,
            shape: td.shape,
            w: td.geo.w,
            h: td.geo.h,
            r: td.geo.r,
            waiterId: td.assigned_waiter_user_id,
            zoneId: td.zone_id,
            displayName: `${td.display_name} Copy`,
          }
        );
      } else if (ci.kind === 'fixture' && ci.fixtureData) {
        const fd = ci.fixtureData;
        const p = clampRotatedPos(fd.geo.x + 24, fd.geo.y + 24, fd.geo.w, fd.geo.h, fd.geo.r);
        await createFixtureFromGeo(fd.kind, { ...fd.geo, x: p.x, y: p.y }, fd.label, fd.zone_id);
      }
    }
  }, [clipboard, createTableAt, createFixtureFromGeo]);

  const deleteTable = useCallback(
    async (tableId: string) => {
      const prevTables = tables;
      setTables((prev) => prev.filter((t) => t.id !== tableId));
      setSelection((prev) => prev.filter((s) => !(s.kind === 'table' && s.id === tableId)));
      setConfirmDeleteTableId(null);
      flashOk('Table removed.');
      const res = await fetch('/api/restaurant/tables', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_table', tableId }),
      });
      if (!res.ok) {
        setTables(prevTables);
        setFeedback({ err: 'Could not remove table.' });
      }
    },
    [tables, setTables, flashOk]
  );

  const deleteFixture = useCallback(
    async (fixtureId: string) => {
      const prevFixtures = fixtures;
      setFixtures((prev) => prev.filter((f) => f.id !== fixtureId));
      setSelection((prev) => prev.filter((s) => !(s.kind === 'fixture' && s.id === fixtureId)));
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
    },
    [fixtures, setFixtures, flashOk]
  );

  const deleteSelection = useCallback(async () => {
    if (selection.length === 0) return;
    const toDelete = [...selection];
    for (const item of toDelete) {
      if (item.kind === 'table') await deleteTable(item.id);
      else await deleteFixture(item.id);
    }
  }, [selection, deleteTable, deleteFixture]);

  const assignWaiterToTables = useCallback(
    async (tableIds: string[], waiterId: string | null) => {
      if (tableIds.length === 0) return;
      const prevTables = tables;
      const wm = waiterId ? staffMembers.find((s) => s.user_id === waiterId) : null;
      setTables((prev) =>
        prev.map((t) =>
          tableIds.includes(t.id)
            ? { ...t, assigned_waiter_user_id: waiterId, waiter_name: wm?.full_name ?? null, waiter_email: wm?.email ?? null }
            : t
        )
      );
      if (tableIds.length === 1 && selectedTable?.id === tableIds[0]) {
        setTWaiter(waiterId || '');
      }
      flashOk(waiterId ? `Assigned ${wm?.full_name || wm?.email} to ${tableIds.length} table(s).` : `Unassigned ${tableIds.length} table(s).`);

      const results = await Promise.all(
        tableIds.map((id) => {
          const t = prevTables.find((x) => x.id === id);
          if (!t) return Promise.resolve(true);
          const g = draft.tables[id];
          return fetch('/api/restaurant/tables', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'update_table_details',
              tableId: id,
              tableNumber: t.table_number,
              displayName: t.display_name,
              zoneId: t.zone_id,
              seatsCount: t.seats_count,
              shape: t.shape,
              assignedWaiterUserId: waiterId,
              width: g ? clamp(Math.round(g.w), TABLE_MIN_SIZE, TABLE_MAX_SIZE) : t.width ?? 96,
              height: g ? clamp(Math.round(g.h), TABLE_MIN_SIZE, TABLE_MAX_SIZE) : t.height ?? 96,
              rotationDeg: g ? normalizeAngle(g.r) : t.rotation_deg ?? 0,
            }),
          }).then((r) => r.ok);
        })
      );
      if (results.some((ok) => !ok)) {
        setTables(prevTables);
        setFeedback({ err: 'Could not update waiter assignment.' });
      }
    },
    [tables, staffMembers, selectedTable?.id, draft.tables, setTables, flashOk]
  );

  // Align / Distribute / Match Size / Rotate
  const handleAlign = useCallback(
    (alignMode: AlignMode) => {
      if (selection.length === 0) return;
      const next = alignSelection(selection, draft, alignMode);
      commitHistory(`Align ${alignMode} (${selection.length})`, next);
    },
    [selection, draft, commitHistory]
  );

  const handleDistribute = useCallback(
    (axis: DistributeAxis) => {
      if (selection.length < 3) return;
      const next = distributeSelection(selection, draft, axis);
      commitHistory(`Distribute ${axis === 'h' ? 'H' : 'V'} (${selection.length})`, next);
    },
    [selection, draft, commitHistory]
  );

  const handleMatchSize = useCallback(
    (dim: MatchSizeDim) => {
      if (selection.length < 2) return;
      const next = matchSelectionSize(selection, draft, dim);
      commitHistory(`Match ${dim.toUpperCase()} (${selection.length})`, next);
    },
    [selection, draft, commitHistory]
  );

  const handleRotateSelection = useCallback(
    (delta: number) => {
      if (selection.length === 0) return;
      const next = cloneSnapshot(draft);
      for (const item of selection) {
        const g = getItemGeo(next, item);
        if (!g) continue;
        const nr = normalizeAngle(g.r + delta);
        const pos = clampRotatedPos(g.x, g.y, g.w, g.h, nr);
        const map = item.kind === 'table' ? next.tables : next.fixtures;
        map[item.id] = { ...g, x: pos.x, y: pos.y, r: nr };
        if (selection.length === 1) {
          if (item.kind === 'table') setTR(nr);
          else setFR(nr);
        }
      }
      commitHistory(`Rotate ${delta > 0 ? '+' : ''}${delta}°`, next);
    },
    [selection, draft, commitHistory]
  );

  // Layer meta actions
  const toggleLayerHidden = useCallback((item: SelectionItem) => {
    const key = selectionKey(item);
    setLayerMeta((prev) => ({ ...prev, [key]: { ...prev[key], hidden: !prev[key]?.hidden } }));
  }, []);

  const toggleLayerLocked = useCallback((item: SelectionItem) => {
    const key = selectionKey(item);
    setLayerMeta((prev) => ({ ...prev, [key]: { ...prev[key], locked: !prev[key]?.locked } }));
  }, []);

  const setLayerOpacity = useCallback((items: SelectionItem[], opacity: number) => {
    setLayerMeta((prev) => {
      const next = { ...prev };
      for (const item of items) {
        const key = selectionKey(item);
        next[key] = { ...next[key], opacity: clamp(opacity, 0.2, 1) };
      }
      return next;
    });
  }, []);

  const batchSetLocked = useCallback(
    (locked: boolean) => {
      setLayerMeta((prev) => {
        const next = { ...prev };
        for (const item of selection) {
          const key = selectionKey(item);
          next[key] = { ...next[key], locked };
        }
        return next;
      });
    },
    [selection]
  );

  const batchSetHidden = useCallback(
    (hidden: boolean) => {
      setLayerMeta((prev) => {
        const next = { ...prev };
        for (const item of selection) {
          const key = selectionKey(item);
          next[key] = { ...next[key], hidden };
        }
        return next;
      });
    },
    [selection]
  );

  const reorderZ = useCallback(
    (action: 'front' | 'forward' | 'backward' | 'back') => {
      if (selection.length === 0) return;
      const allItems: SelectionItem[] = [
        ...fixtures.map((f) => ({ kind: 'fixture' as const, id: f.id })),
        ...tables.map((t) => ({ kind: 'table' as const, id: t.id })),
      ];
      const sorted = allItems.sort((a, b) => getZIndex(a) - getZIndex(b));
      const selSet = new Set(selection.map(selectionKey));
      let nextOrder: SelectionItem[];

      if (action === 'front') {
        nextOrder = [...sorted.filter((i) => !selSet.has(selectionKey(i))), ...sorted.filter((i) => selSet.has(selectionKey(i)))];
      } else if (action === 'back') {
        nextOrder = [...sorted.filter((i) => selSet.has(selectionKey(i))), ...sorted.filter((i) => !selSet.has(selectionKey(i)))];
      } else if (action === 'forward') {
        nextOrder = [...sorted];
        for (let i = nextOrder.length - 2; i >= 0; i--) {
          if (selSet.has(selectionKey(nextOrder[i])) && !selSet.has(selectionKey(nextOrder[i + 1]))) {
            [nextOrder[i], nextOrder[i + 1]] = [nextOrder[i + 1], nextOrder[i]];
          }
        }
      } else {
        nextOrder = [...sorted];
        for (let i = 1; i < nextOrder.length; i++) {
          if (selSet.has(selectionKey(nextOrder[i])) && !selSet.has(selectionKey(nextOrder[i - 1]))) {
            [nextOrder[i], nextOrder[i - 1]] = [nextOrder[i - 1], nextOrder[i]];
          }
        }
      }

      setLayerMeta((prev) => {
        const next = { ...prev };
        nextOrder.forEach((item, idx) => {
          const key = selectionKey(item);
          next[key] = { ...next[key], zIndex: idx + 1 };
        });
        return next;
      });
    },
    [selection, fixtures, tables, getZIndex]
  );

  // Pointer Operations on Artboard & Objects
  const startObjectPointerDown = (e: React.PointerEvent, kind: 'table' | 'fixture', id: string) => {
    if (e.button === 2) {
      e.stopPropagation();
      const item: SelectionItem = { kind, id };
      if (!selectedKeys.has(selectionKey(item))) setSelection([item]);
      setContextMenu({ x: e.clientX, y: e.clientY, target: item });
      return;
    }
    if (e.button !== 0) return;
    setContextMenu(null);

    if (spacePanActive || activeTool === 'hand') return; // bubble to viewport pan
    if (activeTool === 'zoom') return; // bubble to zoom click

    e.stopPropagation();

    // Waiter Eyedropper tool
    if (activeTool === 'eyedropper' && mode === 'edit' && kind === 'table') {
      const tbl = tables.find((t) => t.id === id);
      if (!tbl) return;
      if (e.altKey) {
        setPaintWaiterId(tbl.assigned_waiter_user_id || null);
        flashOk(tbl.waiter_name ? `Picked waiter: ${tbl.waiter_name}` : 'Picked: Unassigned');
      } else {
        void assignWaiterToTables([tbl.id], paintWaiterId);
      }
      return;
    }

    const key = selectionKey({ kind, id });
    const meta = layerMeta[key];
    const additive = e.shiftKey || e.ctrlKey || e.metaKey;

    if (additive) {
      setSelection((prev) => {
        const exists = prev.some((s) => s.kind === kind && s.id === id);
        return exists ? prev.filter((s) => !(s.kind === kind && s.id === id)) : [...prev, { kind, id }];
      });
      return;
    }

    const isAlreadySelected = selectedKeys.has(key);
    const nextSel: SelectionItem[] = isAlreadySelected ? selection : [{ kind, id }];
    if (!isAlreadySelected) setSelection(nextSel);

    if (mode !== 'edit' || activeTool !== 'move' || meta?.locked) return;

    const movable = nextSel.filter((s) => !layerMeta[selectionKey(s)]?.locked);
    if (movable.length === 0) return;
    const origins: Record<string, Geometry> = {};
    for (const m of movable) {
      const g = getItemGeo(draft, m);
      if (g) origins[selectionKey(m)] = { ...g };
    }

    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setInteracting(true);
    dragRef.current = {
      type: 'move',
      startClientX: e.clientX,
      startClientY: e.clientY,
      items: movable,
      origins,
      preSnapshot: cloneSnapshot(draft),
      moved: false,
    };
  };

  const startResizePointerDown = (
    e: React.PointerEvent,
    handle: ResizeHandle,
    sx: number,
    sy: number,
    kind: 'table' | 'fixture',
    id: string
  ) => {
    e.stopPropagation();
    setContextMenu(null);
    const g = getItemGeo(draft, { kind, id });
    if (!g || layerMeta[selectionKey({ kind, id })]?.locked) return;
    setInteracting(true);
    dragRef.current = {
      type: 'resize',
      handle,
      sx,
      sy,
      kind,
      id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      orig: { ...g },
      preSnapshot: cloneSnapshot(draft),
      moved: false,
    };
  };

  const startRotatePointerDown = (e: React.PointerEvent, kind: 'table' | 'fixture', id: string) => {
    e.stopPropagation();
    setContextMenu(null);
    const g = getItemGeo(draft, { kind, id });
    if (!g || layerMeta[selectionKey({ kind, id })]?.locked) return;
    setInteracting(true);
    dragRef.current = {
      type: 'rotate',
      kind,
      id,
      cx: g.x + g.w / 2,
      cy: g.y + g.h / 2,
      orig: { ...g },
      preSnapshot: cloneSnapshot(draft),
      moved: false,
    };
  };

  const handleArtboardPointerDown = (e: React.PointerEvent) => {
    setContextMenu(null);
    if (e.button === 2) {
      e.stopPropagation();
      setContextMenu({ x: e.clientX, y: e.clientY, target: null });
      return;
    }
    if (e.button !== 0) return;

    if (spacePanActive || activeTool === 'hand') {
      const vp = viewportRef.current;
      if (!vp) return;
      e.stopPropagation();
      setInteracting(true);
      dragRef.current = {
        type: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startScrollLeft: vp.scrollLeft,
        startScrollTop: vp.scrollTop,
      };
      return;
    }

    if (activeTool === 'zoom') {
      e.stopPropagation();
      setZoomMode('manual');
      setManualZoom((z) => clamp(Math.round((z + (e.altKey ? -0.2 : 0.2)) * 100) / 100, 0.35, 2.2));
      return;
    }

    const pt = clientToArtboard(e.clientX, e.clientY);

    if (mode === 'edit' && activeTool === 'table') {
      e.stopPropagation();
      const preset = TABLE_PRESETS[activeTablePresetIdx] ?? TABLE_PRESETS[1];
      void createTableAt(preset, pt);
      return;
    }

    if (mode === 'edit' && activeTool === 'wall') {
      e.stopPropagation();
      setInteracting(true);
      const g = computeWallDrawGeometry(pt.x, pt.y, pt.x + 16, pt.y, activeWallKind, snapStep, e.shiftKey);
      setWallPreview(g);
      dragRef.current = {
        type: 'wallDraw',
        kind: activeWallKind,
        startX: pt.x,
        startY: pt.y,
        curX: pt.x,
        curY: pt.y,
        shiftKey: e.shiftKey,
      };
      return;
    }

    // Move or Marquee on empty canvas => drag selection box!
    if (activeTool === 'move' || activeTool === 'marquee') {
      e.stopPropagation();
      const additive = e.shiftKey;
      if (!additive) setSelection([]);
      setInteracting(true);
      setMarqueeRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
      dragRef.current = {
        type: 'marquee',
        startX: pt.x,
        startY: pt.y,
        additive,
        baseSelection: additive ? [...selection] : [],
      };
    }
  };

  const handleStartCreateGuide = (axis: 'v' | 'h', e: React.PointerEvent) => {
    e.stopPropagation();
    const id = `guide-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const pt = clientToArtboard(e.clientX, e.clientY);
    const pos = clamp(Math.round(axis === 'v' ? pt.x : pt.y), 0, axis === 'v' ? CANVAS_W : CANVAS_H);
    setCustomGuides((prev) => [...prev, { id, axis, pos }]);
    setInteracting(true);
    dragRef.current = { type: 'guide', guideId: id, axis, isNew: true };
  };

  const handleStartMoveGuide = (guide: CustomGuide, e: React.PointerEvent) => {
    e.stopPropagation();
    setInteracting(true);
    dragRef.current = { type: 'guide', guideId: guide.id, axis: guide.axis, isNew: false };
  };

  // Global window pointer move/up so dragging outside the artboard never drops
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const pt = clientToArtboard(e.clientX, e.clientY);
      setCursorArt({ x: Math.round(pt.x), y: Math.round(pt.y) });

      const drag = dragRef.current;
      if (!drag) return;

      if (drag.type === 'pan') {
        const vp = viewportRef.current;
        if (!vp) return;
        vp.scrollLeft = drag.startScrollLeft - (e.clientX - drag.startClientX);
        vp.scrollTop = drag.startScrollTop - (e.clientY - drag.startClientY);
        return;
      }

      if (drag.type === 'guide') {
        const raw = drag.axis === 'v' ? pt.x : pt.y;
        const limit = drag.axis === 'v' ? CANVAS_W : CANVAS_H;
        const snapped = snapStep > 0 ? snapValue(raw, snapStep) : Math.round(raw);
        setCustomGuides((prev) => prev.map((g) => (g.id === drag.guideId ? { ...g, pos: snapped } : g)));
        setHud({
          label: raw < 0 || raw > limit ? 'Release to delete guide' : `${drag.axis === 'v' ? 'X' : 'Y'}: ${snapped}px`,
          x: drag.axis === 'v' ? clamp(snapped, 48, CANVAS_W - 48) : CANVAS_W / 2,
          y: drag.axis === 'h' ? clamp(snapped - 22, 8, CANVAS_H - 24) : 16,
        });
        return;
      }

      if (drag.type === 'marquee') {
        const rect = normalizeRect(drag.startX, drag.startY, pt.x, pt.y);
        setMarqueeRect(rect);
        const inside = itemsInMarquee(rect, visibleTables, visibleFixtures, draft, layerMeta);
        if (drag.additive) {
          const map = new Map<string, SelectionItem>();
          for (const b of drag.baseSelection) map.set(selectionKey(b), b);
          for (const i of inside) map.set(selectionKey(i), i);
          setSelection(Array.from(map.values()));
        } else {
          setSelection(inside);
        }
        return;
      }

      if (drag.type === 'wallDraw') {
        const g = computeWallDrawGeometry(drag.startX, drag.startY, pt.x, pt.y, drag.kind, snapStep, e.shiftKey);
        drag.curX = pt.x;
        drag.curY = pt.y;
        drag.shiftKey = e.shiftKey;
        setWallPreview(g);
        const isLine = drag.kind === 'wall' || drag.kind === 'door';
        setHud({
          label: isLine ? `${g.w}px · ${g.r}°` : `${g.w} × ${g.h}`,
          x: clamp(g.x + g.w / 2, 48, CANVAS_W - 48),
          y: Math.max(8, g.y - 26),
        });
        return;
      }

      if (drag.type === 'move') {
        const rawDx = (e.clientX - drag.startClientX) / zoom;
        const rawDy = (e.clientY - drag.startClientY) / zoom;
        if (Math.hypot(rawDx, rawDy) > 2) drag.moved = true;

        let dx = rawDx;
        let dy = rawDy;
        let snapV: number | null = null;
        let snapH: number | null = null;
        let gapInfo: typeof guides.gap = null;

        // Smart & custom guide snapping for single-object move
        if (drag.items.length === 1 && smartGuidesEnabled) {
          const only = drag.items[0];
          const orig = drag.origins[selectionKey(only)];
          if (orig) {
            const vb = getVisualBounds({ ...orig, x: orig.x + dx, y: orig.y + dy });
            const candX: Array<{ val: number; line: number }> = [
              { val: CANVAS_W / 2 - vb.cx, line: CANVAS_W / 2 },
            ];
            const candY: Array<{ val: number; line: number }> = [
              { val: CANVAS_H / 2 - vb.cy, line: CANVAS_H / 2 },
            ];
            for (const cg of customGuides) {
              if (cg.axis === 'v') {
                candX.push({ val: cg.pos - vb.left, line: cg.pos });
                candX.push({ val: cg.pos - vb.cx, line: cg.pos });
                candX.push({ val: cg.pos - vb.right, line: cg.pos });
              } else {
                candY.push({ val: cg.pos - vb.top, line: cg.pos });
                candY.push({ val: cg.pos - vb.cy, line: cg.pos });
                candY.push({ val: cg.pos - vb.bottom, line: cg.pos });
              }
            }
            const selfKey = selectionKey(only);
            const others: Array<{ vb: ReturnType<typeof getVisualBounds> }> = [];
            for (const t of visibleTables) {
              if (selectionKey({ kind: 'table', id: t.id }) === selfKey) continue;
              const og = draft.tables[t.id];
              if (og && !layerMeta[selectionKey({ kind: 'table', id: t.id })]?.hidden) {
                others.push({ vb: getVisualBounds(og) });
              }
            }
            for (const f of visibleFixtures) {
              if (selectionKey({ kind: 'fixture', id: f.id }) === selfKey) continue;
              const og = draft.fixtures[f.id];
              if (og && !layerMeta[selectionKey({ kind: 'fixture', id: f.id })]?.hidden) {
                others.push({ vb: getVisualBounds(og) });
              }
            }
            for (const o of others) {
              candX.push({ val: o.vb.left - vb.left, line: o.vb.left });
              candX.push({ val: o.vb.cx - vb.cx, line: o.vb.cx });
              candX.push({ val: o.vb.right - vb.right, line: o.vb.right });
              candY.push({ val: o.vb.top - vb.top, line: o.vb.top });
              candY.push({ val: o.vb.cy - vb.cy, line: o.vb.cy });
              candY.push({ val: o.vb.bottom - vb.bottom, line: o.vb.bottom });
            }

            let bestX = ALIGN_THRESHOLD + 1;
            let bestY = ALIGN_THRESHOLD + 1;
            let offsetX = 0;
            let offsetY = 0;
            for (const c of candX) {
              const d = Math.abs(c.val);
              if (d < bestX) {
                bestX = d;
                offsetX = c.val;
                snapV = c.line;
              }
            }
            for (const c of candY) {
              const d = Math.abs(c.val);
              if (d < bestY) {
                bestY = d;
                offsetY = c.val;
                snapH = c.line;
              }
            }
            if (bestX <= ALIGN_THRESHOLD) dx += offsetX;
            else snapV = null;
            if (bestY <= ALIGN_THRESHOLD) dy += offsetY;
            else snapH = null;

            // Horizontal distance gap indicator to nearest neighbor
            if (others.length > 0) {
              const movedVb = getVisualBounds({ ...orig, x: orig.x + dx, y: orig.y + dy });
              let bestGap = 140;
              for (const o of others) {
                const overlapY = Math.min(movedVb.bottom, o.vb.bottom) - Math.max(movedVb.top, o.vb.top);
                if (overlapY > 8) {
                  if (o.vb.left >= movedVb.right && o.vb.left - movedVb.right < bestGap) {
                    const dist = Math.round(o.vb.left - movedVb.right);
                    bestGap = dist;
                    gapInfo = { axis: 'h', x: movedVb.right, y: (Math.max(movedVb.top, o.vb.top) + Math.min(movedVb.bottom, o.vb.bottom)) / 2, w: dist, h: 1, label: `${dist}px` };
                  } else if (movedVb.left >= o.vb.right && movedVb.left - o.vb.right < bestGap) {
                    const dist = Math.round(movedVb.left - o.vb.right);
                    bestGap = dist;
                    gapInfo = { axis: 'h', x: o.vb.right, y: (Math.max(movedVb.top, o.vb.top) + Math.min(movedVb.bottom, o.vb.bottom)) / 2, w: dist, h: 1, label: `${dist}px` };
                  }
                }
              }
            }
          }
        }

        if (snapStep > 0 && snapV === null && snapH === null) {
          dx = snapValue(dx, snapStep);
          dy = snapValue(dy, snapStep);
        }

        setGuides({ v: snapV, h: snapH, gap: gapInfo });
        setDraft((prev) => {
          const nextTables = { ...prev.tables };
          const nextFixtures = { ...prev.fixtures };
          for (const item of drag.items) {
            const orig = drag.origins[selectionKey(item)];
            if (!orig) continue;
            const pos = clampRotatedPos(orig.x + dx, orig.y + dy, orig.w, orig.h, orig.r);
            if (item.kind === 'table') nextTables[item.id] = { ...orig, x: pos.x, y: pos.y };
            else nextFixtures[item.id] = { ...orig, x: pos.x, y: pos.y };
          }
          return { tables: nextTables, fixtures: nextFixtures };
        });

        const firstOrig = drag.origins[selectionKey(drag.items[0])];
        if (firstOrig) {
          const p = clampRotatedPos(firstOrig.x + dx, firstOrig.y + dy, firstOrig.w, firstOrig.h, firstOrig.r);
          setHud({
            label: drag.items.length > 1 ? `Move ${drag.items.length} · Δ(${Math.round(dx)}, ${Math.round(dy)})` : `${p.x}, ${p.y}`,
            x: clamp(p.x + firstOrig.w / 2, 48, CANVAS_W - 48),
            y: Math.max(8, p.y - 24),
          });
        }
        return;
      }

      if (drag.type === 'rotate') {
        const angle = computeAngleFromPointer(drag.cx, drag.cy, pt.x, pt.y, e.shiftKey);
        drag.moved = angle !== drag.orig.r;
        const pos = clampRotatedPos(drag.orig.x, drag.orig.y, drag.orig.w, drag.orig.h, angle);
        const vb = getVisualBounds({ x: pos.x, y: pos.y, w: drag.orig.w, h: drag.orig.h, r: angle });
        setHud({
          label: `${angle}°${e.shiftKey ? ' (snap)' : ''}`,
          x: clamp(vb.cx, 48, CANVAS_W - 48),
          y: Math.max(8, vb.top - 28),
        });
        if (drag.kind === 'table') {
          setTR(angle);
          setDraft((prev) => ({
            ...prev,
            tables: { ...prev.tables, [drag.id]: { ...drag.orig, x: pos.x, y: pos.y, r: angle } },
          }));
        } else {
          setFR(angle);
          setDraft((prev) => ({
            ...prev,
            fixtures: { ...prev.fixtures, [drag.id]: { ...drag.orig, x: pos.x, y: pos.y, r: angle } },
          }));
        }
        return;
      }

      if (drag.type === 'resize') {
        const dxWorld = (e.clientX - drag.startClientX) / zoom;
        const dyWorld = (e.clientY - drag.startClientY) / zoom;
        const rad = (drag.orig.r * Math.PI) / 180;
        const cosR = Math.cos(rad);
        const sinR = Math.sin(rad);
        const dxLocal = dxWorld * cosR + dyWorld * sinR;
        const dyLocal = -dxWorld * sinR + dyWorld * cosR;

        const isTable = drag.kind === 'table';
        const minW = isTable ? TABLE_MIN_SIZE : FIXTURE_MIN_W;
        const maxW = isTable ? TABLE_MAX_SIZE : FIXTURE_MAX_W;
        const minH = isTable ? TABLE_MIN_SIZE : FIXTURE_MIN_H;
        const maxH = isTable ? TABLE_MAX_SIZE : FIXTURE_MAX_H;

        let nw = drag.orig.w + drag.sx * dxLocal;
        let nh = drag.orig.h + drag.sy * dyLocal;
        if (snapStep > 0) {
          if (drag.sx !== 0) nw = snapValue(nw, snapStep);
          if (drag.sy !== 0) nh = snapValue(nh, snapStep);
        }
        nw = clamp(Math.round(nw), minW, maxW);
        nh = clamp(Math.round(nh), minH, maxH);

        const dcx = (drag.sx * (nw - drag.orig.w)) / 2;
        const dcy = (drag.sy * (nh - drag.orig.h)) / 2;
        const origCx = drag.orig.x + drag.orig.w / 2;
        const origCy = drag.orig.y + drag.orig.h / 2;
        const newCx = origCx + dcx * cosR - dcy * sinR;
        const newCy = origCy + dcx * sinR + dcy * cosR;
        const pos = clampRotatedPos(Math.round(newCx - nw / 2), Math.round(newCy - nh / 2), nw, nh, drag.orig.r);

        drag.moved = true;
        setHud({
          label: `${nw} × ${nh}`,
          x: clamp(newCx, 48, CANVAS_W - 48),
          y: Math.max(8, newCy - nh / 2 - 22),
        });
        if (isTable) {
          setTW(nw);
          setTH(nh);
          setDraft((prev) => ({
            ...prev,
            tables: { ...prev.tables, [drag.id]: { ...drag.orig, x: pos.x, y: pos.y, w: nw, h: nh } },
          }));
        } else {
          setFW(nw);
          setFH(nh);
          setDraft((prev) => ({
            ...prev,
            fixtures: { ...prev.fixtures, [drag.id]: { ...drag.orig, x: pos.x, y: pos.y, w: nw, h: nh } },
          }));
        }
      }
    };

    const onUp = () => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      setInteracting(false);
      setGuides({ v: null, h: null, gap: null });
      setHud(null);

      if (drag.type === 'marquee') {
        setMarqueeRect(null);
        return;
      }

      if (drag.type === 'guide') {
        const limit = drag.axis === 'v' ? CANVAS_W : CANVAS_H;
        setCustomGuides((prev) => prev.filter((g) => (g.id === drag.guideId ? g.pos >= 0 && g.pos <= limit : true)));
        return;
      }

      if (drag.type === 'wallDraw') {
        const g = computeWallDrawGeometry(drag.startX, drag.startY, drag.curX, drag.curY, drag.kind, snapStep, drag.shiftKey);
        setWallPreview(null);
        if (Math.hypot(drag.curX - drag.startX, drag.curY - drag.startY) >= 10) {
          void createFixtureFromGeo(drag.kind, g);
        }
        return;
      }

      if ((drag.type === 'move' || drag.type === 'resize' || drag.type === 'rotate') && drag.moved) {
        const label =
          drag.type === 'move'
            ? drag.items.length > 1
              ? `Move ${drag.items.length} layers`
              : `Move ${drag.items[0].kind}`
            : drag.type === 'resize'
            ? `Resize ${drag.kind}`
            : `Rotate ${drag.kind}`;
        commitHistory(label, draft, true);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [clientToArtboard, zoom, snapStep, smartGuidesEnabled, customGuides, visibleTables, visibleFixtures, draft, layerMeta, commitHistory, createFixtureFromGeo]);

  // Ctrl+Wheel Zoom inside viewport
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setZoomMode('manual');
      setManualZoom((prev) => {
        const base = zoomMode === 'fit' ? fitZoom : prev;
        return clamp(Math.round((base + (e.deltaY < 0 ? 0.1 : -0.1)) * 100) / 100, 0.35, 2.2);
      });
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  }, [zoomMode, fitZoom]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

      if (e.code === 'Space' && !isInput) {
        e.preventDefault();
        setSpacePanActive(true);
        return;
      }

      if (isInput) return;

      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((mod && e.key.toLowerCase() === 'y') || (mod && e.shiftKey && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (dirty && mode === 'edit') void saveLayout();
        return;
      }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        const all: SelectionItem[] = [
          ...visibleTables
            .filter((t) => !layerMeta[selectionKey({ kind: 'table', id: t.id })]?.hidden && !layerMeta[selectionKey({ kind: 'table', id: t.id })]?.locked)
            .map((t) => ({ kind: 'table' as const, id: t.id })),
          ...visibleFixtures
            .filter((f) => !layerMeta[selectionKey({ kind: 'fixture', id: f.id })]?.hidden && !layerMeta[selectionKey({ kind: 'fixture', id: f.id })]?.locked)
            .map((f) => ({ kind: 'fixture' as const, id: f.id })),
        ];
        setSelection(all);
        return;
      }
      if (mod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copySelectionToClipboard();
        return;
      }
      if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        if (mode === 'edit') void pasteClipboard();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (mode === 'edit') void duplicateSelection();
        return;
      }

      if (e.key === 'Escape') {
        setContextMenu(null);
        setSelection([]);
        setActiveTool('move');
        return;
      }

      // Never intercept browser Ctrl+R reload
      if (!mod) {
        const lower = e.key.toLowerCase();
        if (lower === 'v') setActiveTool('move');
        else if (lower === 'm') setActiveTool('marquee');
        else if (lower === 'h') setActiveTool('hand');
        else if (lower === 'z') setActiveTool('zoom');
        else if (lower === 't' && mode === 'edit') setActiveTool('table');
        else if (lower === 'w' && mode === 'edit') setActiveTool('wall');
        else if (lower === 'i' && mode === 'edit') setActiveTool('eyedropper');
        else if (lower === 'f') setIsFullscreen((v) => !v);
        else if (e.key === 'R' && e.shiftKey) setShowRulers((v) => !v);
        else if (lower === 'r' && mode === 'edit' && selection.length > 0) handleRotateSelection(e.shiftKey ? 15 : 45);
        else if (e.key === ']') reorderZ('forward');
        else if (e.key === '[') reorderZ('backward');
        else if (e.key === '=' || e.key === '+') {
          setZoomMode('manual');
          setManualZoom((z) => clamp(Math.round((z + 0.15) * 100) / 100, 0.35, 2.2));
        } else if (e.key === '-') {
          setZoomMode('manual');
          setManualZoom((z) => clamp(Math.round((z - 0.15) * 100) / 100, 0.35, 2.2));
        } else if (e.key === '0') {
          setZoomMode('fit');
        } else if (e.key === '1') {
          setZoomMode('manual');
          setManualZoom(1);
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && mode === 'edit' && selection.length > 0) {
          e.preventDefault();
          void deleteSelection();
        } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && mode === 'edit' && selection.length > 0) {
          e.preventDefault();
          const step = e.shiftKey ? 1 : snapStep > 0 ? snapStep : 8;
          const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
          const next = cloneSnapshot(draft);
          for (const item of selection) {
            if (layerMeta[selectionKey(item)]?.locked) continue;
            const g = getItemGeo(next, item);
            if (!g) continue;
            const p = clampRotatedPos(g.x + dx, g.y + dy, g.w, g.h, g.r);
            const map = item.kind === 'table' ? next.tables : next.fixtures;
            map[item.id] = { ...g, x: p.x, y: p.y };
          }
          commitHistory(`Nudge (${dx}, ${dy})`, next, true);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePanActive(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    mode,
    dirty,
    selection,
    draft,
    snapStep,
    layerMeta,
    visibleTables,
    visibleFixtures,
    handleUndo,
    handleRedo,
    saveLayout,
    copySelectionToClipboard,
    pasteClipboard,
    duplicateSelection,
    handleRotateSelection,
    reorderZ,
    deleteSelection,
    commitHistory,
  ]);

  // Zone CRUD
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
      if (!res.ok) {
        setFeedback({ err: d.error || 'Could not create zone.' });
        return;
      }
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
    const res = await fetch('/api/restaurant/tables', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_zone', zoneId: activeZoneId, name: newName }),
    });
    if (!res.ok) {
      setZones(prevZones);
      setFeedback({ err: 'Could not rename zone.' });
    } else {
      flashOk('Zone renamed.');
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
    } else {
      flashOk('Zone deleted.');
    }
  }

  // Details & QR Actions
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
        width: clamp(tW, TABLE_MIN_SIZE, TABLE_MAX_SIZE),
        height: clamp(tH, TABLE_MIN_SIZE, TABLE_MAX_SIZE),
        rotationDeg: normalizeAngle(tR),
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setTables(prevTables);
      setFeedback({ err: d.error || 'Could not update table.' });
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
        width: clamp(fW, FIXTURE_MIN_W, FIXTURE_MAX_W),
        height: clamp(fH, FIXTURE_MIN_H, FIXTURE_MAX_H),
        rotationDeg: normalizeAngle(fR),
      }),
    });
    if (!res.ok) {
      setFixtures(prevFixtures);
      setFeedback({ err: 'Could not update fixture.' });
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
        body: JSON.stringify({ action: 'regenerate_qr', tableId, reason: 'Rotated from floor plan studio' }),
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
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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

  function copyQrLink(code: string) {
    void navigator.clipboard?.writeText(`${resolveQrBaseUrl()}/q/${code}`);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 1600);
  }

  const handleExportPng = () => {
    const zName = activeZoneId === 'all' ? 'All Zones' : zones.find((z) => z.id === activeZoneId)?.name ?? 'Zone';
    exportFloorPlanPng({
      zoneName: zName,
      backdrop,
      snapStep,
      showChairs,
      showWaiterColors,
      tables: visibleTables,
      fixtures: visibleFixtures,
      draft,
      staffMembers,
      layerMeta,
    });
    flashOk('Exported PNG.');
  };

  const renderTransformHandles = (kind: 'table' | 'fixture', id: string) => (
    <>
      {/* Interactive Rotation Handle */}
      <div
        onPointerDown={(e) => startRotatePointerDown(e, kind, id)}
        title="Drag to rotate (Shift snaps 15°)"
        className="absolute -top-8 left-1/2 z-40 flex -translate-x-1/2 cursor-grab flex-col items-center active:cursor-grabbing"
      >
        <div className="flex h-4 w-4 items-center justify-center rounded-full border-2 border-[#0d99ff] bg-white text-[#0d99ff] shadow-sm hover:scale-110">
          <RotateCw className="h-2.5 w-2.5" />
        </div>
        <div className="h-3.5 w-px bg-[#0d99ff]" />
      </div>
      {/* 8 Resize Handles */}
      {RESIZE_HANDLES.map((rh) => (
        <div
          key={rh.h}
          onPointerDown={(e) => startResizePointerDown(e, rh.h, rh.sx, rh.sy, kind, id)}
          style={{ cursor: rh.cursor }}
          className={`absolute ${rh.cls} z-30 h-2.5 w-2.5 rounded-[2px] border-[1.5px] border-[#0d99ff] bg-white shadow-xs`}
        />
      ))}
    </>
  );

  const selectionBounds = useMemo(() => (selection.length > 1 ? getSelectionBounds(selection, draft) : null), [selection, draft]);
  const rulerOffset = showRulers ? RULER_SIZE : 0;
  const effectiveCursor =
    spacePanActive || activeTool === 'hand'
      ? interacting
        ? 'grabbing'
        : 'grab'
      : activeTool === 'zoom'
      ? 'zoom-in'
      : activeTool === 'wall' || activeTool === 'marquee'
      ? 'crosshair'
      : activeTool === 'table'
      ? 'copy'
      : activeTool === 'eyedropper'
      ? 'cell'
      : 'default';

  const activeToolMeta = TOOL_META[spacePanActive ? 'hand' : activeTool];

  return (
    <div
      onClick={() => contextMenu && setContextMenu(null)}
      onContextMenu={(e) => e.preventDefault()}
      className={`flex flex-col overflow-hidden border border-[var(--fp-border)] bg-[var(--fp-shell)] text-[var(--fp-ink)] shadow-sm ${
        isFullscreen ? 'fixed inset-0 z-[60] rounded-none' : 'h-[760px] rounded-xl'
      }`}
    >
      {/* 1. TOP STUDIO MENU & DOCUMENT TAB BAR */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--fp-border)] bg-[var(--fp-bar)] px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1.5 inline-flex items-center gap-1 rounded bg-[#0d99ff]/20 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[var(--accent-text)] uppercase">
            Studio
          </span>
          <button
            type="button"
            onClick={() => setActiveZoneId('all')}
            className={`h-6 rounded px-2 text-[11px] font-semibold transition ${
              activeZoneId === 'all' ? 'bg-[var(--fp-accent)] text-[var(--fp-accent-text)]' : 'text-[var(--fp-ink)]/85 hover:bg-[var(--fp-hover)]'
            }`}
          >
            All Zones
          </button>
          {zones.map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => setActiveZoneId(z.id)}
              className={`h-6 rounded px-2 text-[11px] font-semibold transition ${
                activeZoneId === z.id ? 'bg-[var(--fp-accent)] text-[var(--fp-accent-text)]' : 'text-[var(--fp-ink)]/85 hover:bg-[var(--fp-hover)]'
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
                className="h-6 w-28 rounded border border-[var(--fp-border)] bg-[var(--fp-input)] px-2 text-[11px] text-[var(--fp-ink)] focus:border-[#0d99ff] focus:outline-none"
              />
              <button type="submit" disabled={busyAction} className="h-6 rounded bg-[#0d99ff] px-2 text-[11px] font-semibold text-white">Add</button>
              <button type="button" onClick={() => setAddingZone(false)} className="h-6 px-1 text-[11px] text-[var(--fp-muted)]">×</button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddingZone(true)}
              className="inline-flex h-6 items-center gap-0.5 rounded border border-dashed border-[var(--fp-border)] px-1.5 text-[11px] text-[var(--fp-ink)]/85 hover:border-[var(--fp-ink)]/40 hover:text-[var(--fp-ink)]"
            >
              <Plus className="h-3 w-3" /> Zone
            </button>
          )}
          {mode === 'edit' && activeZoneId !== 'all' && !addingZone && (
            <div className="ml-1 inline-flex items-center gap-0.5 border-l border-[var(--fp-border)] pl-1.5">
              {renamingZone ? (
                <form onSubmit={renameActiveZone} className="inline-flex items-center gap-1">
                  <input autoFocus value={renameZoneName} onChange={(e) => setRenameZoneName(e.target.value)} className="h-6 w-24 rounded border border-[var(--fp-border)] bg-[var(--fp-input)] px-2 text-[11px] text-[var(--fp-ink)]" />
                  <button type="submit" className="h-6 rounded bg-[#0d99ff] px-2 text-[11px] font-semibold text-white">Save</button>
                  <button type="button" onClick={() => setRenamingZone(false)} className="h-6 px-1 text-[var(--fp-muted)]">×</button>
                </form>
              ) : confirmDeleteZone ? (
                <div className="inline-flex items-center gap-1">
                  <button type="button" onClick={() => void deleteActiveZone()} className="h-6 rounded bg-rose-600 px-2 text-[11px] font-semibold text-white">Delete</button>
                  <button type="button" onClick={() => setConfirmDeleteZone(false)} className="h-6 px-1 text-[11px] text-[var(--fp-muted)]">Cancel</button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setRenameZoneName(zones.find((x) => x.id === activeZoneId)?.name || '');
                      setRenamingZone(true);
                    }}
                    title="Rename zone"
                    className="flex h-6 w-6 items-center justify-center rounded text-[var(--fp-ink)]/85 hover:bg-[var(--fp-hover)] hover:text-[var(--fp-ink)]"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteZone(true)}
                    title="Delete zone"
                    className="flex h-6 w-6 items-center justify-center rounded text-[var(--badge-danger-text)] hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded border border-[var(--fp-border)] bg-[var(--fp-panel-2)] p-0.5">
            <button
              type="button"
              onClick={() => setMode('live')}
              className={`inline-flex h-5 items-center gap-1 rounded px-2 text-[10px] font-semibold transition ${
                mode === 'live' ? 'bg-[var(--fp-hover)] text-[var(--fp-ink)]' : 'text-[var(--fp-muted)] hover:text-[var(--fp-ink)]'
              }`}
            >
              <Eye className="h-3 w-3" /> Live
            </button>
            <button
              type="button"
              onClick={() => setMode('edit')}
              className={`inline-flex h-5 items-center gap-1 rounded px-2 text-[10px] font-semibold transition ${
                mode === 'edit' ? 'bg-[var(--fp-accent)] text-[var(--fp-accent-text)]' : 'text-[var(--fp-muted)] hover:text-[var(--fp-ink)]'
              }`}
            >
              <PencilRuler className="h-3 w-3" /> Edit
            </button>
          </div>

          <button
            type="button"
            onClick={handleUndo}
            disabled={historyIndex <= 0}
            title="Undo (Ctrl+Z)"
            className="flex h-6 w-6 items-center justify-center rounded border border-[var(--fp-border)] bg-[var(--fp-panel)] text-[var(--fp-ink)] hover:bg-[var(--fp-hover)] disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyIndex >= history.length - 1}
            title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
            className="flex h-6 w-6 items-center justify-center rounded border border-[var(--fp-border)] bg-[var(--fp-panel)] text-[var(--fp-ink)] hover:bg-[var(--fp-hover)] disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleExportPng}
            title="Export high-DPI PNG"
            className="inline-flex h-6 items-center gap-1 rounded border border-[var(--fp-border)] bg-[var(--fp-panel)] px-2 text-[11px] font-semibold text-[var(--fp-ink)] hover:bg-[var(--fp-hover)]"
          >
            <Download className="h-3 w-3" /> PNG
          </button>
          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen Studio (F)'}
            className="flex h-6 w-6 items-center justify-center rounded border border-[var(--fp-border)] bg-[var(--fp-panel)] text-[var(--fp-ink)] hover:bg-[var(--fp-hover)]"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>

          {mode === 'edit' && (
            <button
              type="button"
              onClick={() => void saveLayout()}
              disabled={savingLayout || !dirty}
              className={`inline-flex h-6 items-center gap-1 rounded px-2.5 text-[11px] font-semibold transition ${
                dirty ? 'bg-[var(--fp-accent)] text-[var(--fp-accent-text)] hover:brightness-110' : 'border border-[var(--fp-border)] bg-[var(--fp-panel)] text-[var(--fp-muted)]'
              }`}
            >
              <Save className="h-3 w-3" />
              {savingLayout ? 'Saving...' : dirty ? 'Save Layout' : 'Saved'}
            </button>
          )}
        </div>
      </header>

      {/* 2. CONTEXTUAL TOOL OPTIONS BAR */}
      <div className="flex min-h-[34px] flex-wrap items-center justify-between gap-2 border-b border-[var(--fp-border)] bg-[var(--fp-bar-2)] px-3 py-1 text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-[var(--fp-ink)]/85">{activeToolMeta.label}</span>
          <span className="text-[var(--fp-muted)]/70">|</span>

          {activeTool === 'table' && mode === 'edit' ? (
            <div className="flex flex-wrap items-center gap-1">
              {TABLE_PRESETS.map((p, idx) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setActiveTablePresetIdx(idx)}
                  className={`h-6 rounded border px-2 text-[10px] font-semibold ${
                    activeTablePresetIdx === idx
                      ? 'border-[var(--fp-accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--fp-border)] bg-[var(--fp-panel-2)] text-[var(--fp-ink)]/85 hover:bg-[var(--fp-hover)]'
                  }`}
                >
                  {p.short}
                </button>
              ))}
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void createTableAt(TABLE_PRESETS[activeTablePresetIdx])}
                className="ml-1 h-6 rounded bg-[#0d99ff] px-2 text-[10px] font-semibold text-white hover:brightness-110"
              >
                + Stamp Center
              </button>
            </div>
          ) : activeTool === 'wall' && mode === 'edit' ? (
            <div className="flex flex-wrap items-center gap-1">
              {FIXTURE_PRESETS.map((fp) => {
                const Icon = fp.icon;
                return (
                  <button
                    key={fp.kind}
                    type="button"
                    onClick={() => setActiveWallKind(fp.kind)}
                    className={`inline-flex h-6 items-center gap-1 rounded border px-2 text-[10px] font-semibold ${
                      activeWallKind === fp.kind
                        ? 'border-[var(--fp-accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'border-[var(--fp-border)] bg-[var(--fp-panel-2)] text-[var(--fp-ink)]/85 hover:bg-[var(--fp-hover)]'
                    }`}
                  >
                    <Icon className="h-3 w-3" /> {fp.label.split(' ')[0]}
                  </button>
                );
              })}
              <span className="ml-1 text-[10px] text-[var(--fp-muted)]">Drag on artboard · Shift = 45°</span>
            </div>
          ) : activeTool === 'eyedropper' && mode === 'edit' ? (
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-[var(--fp-muted)]">Paint Waiter:</span>
              <select
                value={paintWaiterId || ''}
                onChange={(e) => setPaintWaiterId(e.target.value || null)}
                className="h-6 rounded border border-[var(--fp-border)] bg-[var(--fp-input)] px-2 text-[11px] text-[var(--fp-ink)]"
              >
                <option value="">Unassign Waiter</option>
                {staffMembers.map((st) => (
                  <option key={st.user_id} value={st.user_id}>
                    {st.full_name || st.email} ({st.role_code})
                  </option>
                ))}
              </select>
              <span className="text-[10px] text-[var(--fp-muted)]">Click table to paint · Alt+click to sample</span>
            </div>
          ) : activeTool === 'hand' || activeTool === 'zoom' || spacePanActive ? (
            <div className="flex items-center gap-1">
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => {
                    setZoomMode('manual');
                    setManualZoom(z);
                  }}
                  className={`h-6 rounded border px-1.5 font-mono text-[10px] font-semibold ${
                    zoomMode === 'manual' && Math.abs(manualZoom - z) < 0.02
                      ? 'border-[var(--fp-accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--fp-border)] bg-[var(--fp-panel-2)] text-[var(--fp-ink)]/85'
                  }`}
                >
                  {Math.round(z * 100)}%
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setZoomMode('fit');
                  viewportRef.current?.scrollTo({ top: 0, left: 0 });
                }}
                className="h-6 rounded border border-[var(--fp-border)] bg-[var(--fp-panel-2)] px-2 text-[10px] font-semibold text-[var(--fp-ink)] hover:bg-[var(--fp-hover)]"
              >
                Fit Screen
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1">
              {(['left', 'centerH', 'right', 'top', 'centerV', 'bottom'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={selection.length === 0}
                  onClick={() => handleAlign(m)}
                  title={`Align ${m}${selection.length === 1 ? ' to artboard' : ''}`}
                  className="flex h-6 w-6 items-center justify-center rounded border border-[var(--fp-border)] bg-[var(--fp-panel-2)] text-[var(--fp-ink)] hover:border-[#0d99ff] disabled:opacity-35"
                >
                  <AlignIcon mode={m} />
                </button>
              ))}
              <span className="mx-0.5 text-[var(--fp-muted)]/70">·</span>
              <button
                type="button"
                disabled={selection.length < 3}
                onClick={() => handleDistribute('h')}
                title="Distribute Horizontally (3+)"
                className="flex h-6 w-6 items-center justify-center rounded border border-[var(--fp-border)] bg-[var(--fp-panel-2)] text-[var(--fp-ink)] hover:border-[#0d99ff] disabled:opacity-35"
              >
                <DistributeIcon axis="h" />
              </button>
              <button
                type="button"
                disabled={selection.length < 3}
                onClick={() => handleDistribute('v')}
                title="Distribute Vertically (3+)"
                className="flex h-6 w-6 items-center justify-center rounded border border-[var(--fp-border)] bg-[var(--fp-panel-2)] text-[var(--fp-ink)] hover:border-[#0d99ff] disabled:opacity-35"
              >
                <DistributeIcon axis="v" />
              </button>
              <span className="mx-0.5 text-[var(--fp-muted)]/70">·</span>
              <select
                value={backdrop}
                onChange={(e) => setBackdrop(e.target.value as CanvasBackdrop)}
                aria-label="Artboard backdrop"
                className="h-6 rounded border border-[var(--fp-border)] bg-[var(--fp-input)] px-1.5 text-[10px] text-[var(--fp-ink)]"
              >
                <option value="paper">Paper Grid</option>
                <option value="blueprint">Blueprint</option>
                <option value="dark">Dark Studio</option>
                <option value="checker">Checker</option>
              </select>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 text-[10px]">
          {feedback.err && <span className="font-semibold text-[var(--badge-danger-text)]">{feedback.err}</span>}
          {!feedback.err && feedback.ok && (
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--badge-success-text)]">
              <Check className="h-3 w-3" /> {feedback.ok}
            </span>
          )}
        </div>
      </div>

      {/* 3. MAIN WORKSPACE: LEFT RAIL + PASTEBOARD + RIGHT PANELS */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <PhotoshopToolRail
          activeTool={activeTool}
          spacePanActive={spacePanActive}
          mode={mode}
          showRulers={showRulers}
          smartGuidesEnabled={smartGuidesEnabled}
          snapStep={snapStep}
          isFullscreen={isFullscreen}
          onSelectTool={setActiveTool}
          onToggleRulers={() => setShowRulers((v) => !v)}
          onToggleSmartGuides={() => setSmartGuidesEnabled((v) => !v)}
          onCycleSnap={() => setSnapStep((s) => (s === 0 ? 8 : s === 8 ? 16 : s === 16 ? 24 : 0))}
          onToggleFullscreen={() => setIsFullscreen((v) => !v)}
        />

        {/* Center Dark Pasteboard */}
        <div
          ref={viewportRef}
          onPointerDown={handleArtboardPointerDown}
          style={{ cursor: effectiveCursor }}
          className="relative min-w-0 flex-1 overflow-auto bg-[var(--fp-pasteboard)] p-5"
        >
          <div
            style={{
              width: CANVAS_W * zoom + rulerOffset,
              height: CANVAS_H * zoom + rulerOffset,
            }}
            className="relative mx-auto"
          >
            {showRulers && (
              <ArtboardRulers
                zoom={zoom}
                cursor={cursorArt}
                guidesCount={customGuides.length}
                onStartCreateGuide={handleStartCreateGuide}
                onClearGuides={() => setCustomGuides([])}
              />
            )}

            {/* Artboard Viewport Container */}
            <div
              style={{
                left: rulerOffset,
                top: rulerOffset,
                width: CANVAS_W * zoom,
                height: CANVAS_H * zoom,
              }}
              className="absolute overflow-hidden shadow-xl ring-1 ring-[var(--fp-border)]"
            >
              <div
                ref={artboardRef}
                onPointerDown={handleArtboardPointerDown}
                style={{
                  width: CANVAS_W,
                  height: CANVAS_H,
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                  ...backdropCss(backdrop, snapStep),
                }}
                className="relative select-none"
              >
                {/* Custom Draggable Cyan Guides */}
                {showRulers && (
                  <CustomGuidesOverlay
                    guides={customGuides}
                    onStartMoveGuide={handleStartMoveGuide}
                    onRemoveGuide={(id) => setCustomGuides((prev) => prev.filter((g) => g.id !== id))}
                  />
                )}

                {/* Smart Magenta Alignment Guides */}
                {guides.v !== null && (
                  <div style={{ left: guides.v }} className="pointer-events-none absolute inset-y-0 z-30 border-l border-[#ff2d87]" />
                )}
                {guides.h !== null && (
                  <div style={{ top: guides.h }} className="pointer-events-none absolute inset-x-0 z-30 border-t border-[#ff2d87]" />
                )}
                {guides.gap && (
                  <div
                    style={{ left: guides.gap.x, top: guides.gap.y, width: guides.gap.w }}
                    className="pointer-events-none absolute z-30 flex items-center justify-center border-t border-[#ff2d87]"
                  >
                    <span className="-mt-4 rounded bg-[#ff2d87] px-1 py-0.5 font-mono text-[9px] font-bold text-white tabular-nums">
                      {guides.gap.label}
                    </span>
                  </div>
                )}

                {/* Marquee Box Selection */}
                {marqueeRect && marqueeRect.w > 2 && marqueeRect.h > 2 && (
                  <div
                    style={{ left: marqueeRect.x, top: marqueeRect.y, width: marqueeRect.w, height: marqueeRect.h }}
                    className="pointer-events-none absolute z-40 border border-dashed border-[var(--fp-accent)] bg-[var(--accent-soft)]"
                  />
                )}

                {/* Rubber-band Wall/Fixture Draw Preview */}
                {wallPreview && (
                  <div
                    style={{
                      left: wallPreview.x,
                      top: wallPreview.y,
                      width: wallPreview.w,
                      height: wallPreview.h,
                      transform: `rotate(${wallPreview.r}deg)`,
                    }}
                    className="pointer-events-none absolute z-40 flex items-center justify-center rounded border-2 border-dashed border-[var(--fp-accent)] bg-[var(--accent-soft)] text-[10px] font-bold text-[#0d99ff]"
                  >
                    {activeWallKind.toUpperCase()}
                  </div>
                )}

                {/* Multi-Select Bounding Box */}
                {selectionBounds && (
                  <div
                    style={{
                      left: selectionBounds.left - 3,
                      top: selectionBounds.top - 3,
                      width: selectionBounds.visW + 6,
                      height: selectionBounds.visH + 6,
                    }}
                    className="pointer-events-none absolute z-30 rounded border border-dashed border-[#0d99ff]"
                  />
                )}

                {/* Live HUD Badge */}
                {hud && (
                  <div
                    style={{ left: hud.x, top: hud.y }}
                    className="pointer-events-none absolute z-50 -translate-x-1/2 rounded bg-[#0d99ff] px-1.5 py-0.5 font-mono text-[10px] font-bold whitespace-nowrap text-white tabular-nums shadow"
                  >
                    {hud.label}
                  </div>
                )}

                {/* Fixtures */}
                {visibleFixtures.map((fx) => {
                  const key = selectionKey({ kind: 'fixture', id: fx.id });
                  const meta = layerMeta[key];
                  if (meta?.hidden) return null;
                  const g = draft.fixtures[fx.id] ?? { x: fx.pos_x, y: fx.pos_y, w: fx.width, h: fx.height, r: fx.rotation_deg };
                  const isSel = selectedKeys.has(key);
                  const isSingle = selection.length === 1 && isSel;
                  const liveKind = isSingle ? fKind : fx.kind;
                  const liveLabel = isSingle ? fLabel : fx.label;

                  return (
                    <div
                      key={fx.id}
                      onPointerDown={(e) => startObjectPointerDown(e, 'fixture', fx.id)}
                      style={{
                        left: g.x,
                        top: g.y,
                        width: g.w,
                        height: g.h,
                        transform: `rotate(${g.r}deg)`,
                        opacity: meta?.opacity ?? 1,
                        zIndex: isSel ? 250 : 10 + getZIndex({ kind: 'fixture', id: fx.id }),
                      }}
                      className={`absolute flex items-center justify-center rounded border text-[11px] font-semibold uppercase tracking-wide ${
                        fixtureStyle(liveKind)
                      } ${isSel ? 'ring-2 ring-[#0d99ff] ring-offset-1' : ''} ${
                        meta?.locked ? 'cursor-not-allowed' : mode === 'edit' && activeTool === 'move' ? 'cursor-move' : ''
                      }`}
                    >
                      <span className="truncate px-1">{liveLabel || liveKind}</span>
                      {meta?.locked && <Lock className="ml-1 h-2.5 w-2.5 shrink-0 opacity-70" />}
                      {mode === 'edit' && isSingle && !meta?.locked && renderTransformHandles('fixture', fx.id)}
                    </div>
                  );
                })}

                {/* Tables & Chairs */}
                {visibleTables.map((t) => {
                  const key = selectionKey({ kind: 'table', id: t.id });
                  const meta = layerMeta[key];
                  if (meta?.hidden) return null;
                  const g = draft.tables[t.id] ?? { x: 64, y: 64, w: 96, h: 96, r: 0 };
                  const isSel = selectedKeys.has(key);
                  const isSingle = selection.length === 1 && isSel;
                  const liveNumber = isSingle ? tNum.trim() || t.table_number : t.table_number;
                  const liveSeats = isSingle ? tSeats : t.seats_count;
                  const liveShape = isSingle ? tShape : t.shape;
                  const liveWaiterId = isSingle ? tWaiter || null : t.assigned_waiter_user_id;
                  const wm = isSingle ? staffMembers.find((s) => s.user_id === liveWaiterId) ?? null : null;
                  const liveWaiterName = isSingle ? wm?.full_name ?? null : t.waiter_name;
                  const liveWaiterEmail = isSingle ? wm?.email ?? null : t.waiter_email;
                  const sc = tableStatusColors(t.status);
                  const wc = getWaiterColor(liveWaiterId, staffMembers);
                  const dimmed = Boolean(highlightWaiterId && liveWaiterId !== highlightWaiterId);
                  const chairs = showChairs ? computeChairPositions(liveShape, g.w, g.h, liveSeats) : [];

                  return (
                    <div
                      key={t.id}
                      onPointerDown={(e) => startObjectPointerDown(e, 'table', t.id)}
                      style={{
                        left: g.x,
                        top: g.y,
                        width: g.w,
                        height: g.h,
                        transform: `rotate(${g.r}deg)`,
                        opacity: dimmed ? 0.25 : meta?.opacity ?? 1,
                        zIndex: isSel ? 260 : 20 + getZIndex({ kind: 'table', id: t.id }),
                      }}
                      className={`absolute touch-none ${
                        meta?.locked ? 'cursor-not-allowed' : mode === 'edit' && activeTool === 'move' ? 'cursor-move' : ''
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
                          liveShape === 'round' ? 'rounded-full' : 'rounded-xl'
                        } ${isSel ? 'ring-2 ring-[#0d99ff] ring-offset-2' : ''} ${
                          t.status === 'needs_service' ? 'ring-2 ring-rose-500 ring-offset-1' : ''
                        }`}
                      >
                        <span className="font-mono text-sm leading-none font-bold text-zinc-900">{liveNumber}</span>
                        <span className="mt-1 inline-flex items-center gap-1 text-[11px] leading-none font-medium text-[var(--fp-muted)]/70 tabular-nums">
                          <span
                            title={t.opaque_code ? 'QR Active' : 'No QR'}
                            className={`h-1.5 w-1.5 rounded-full ${t.opaque_code ? 'bg-emerald-500' : 'bg-zinc-300'}`}
                          />
                          {liveSeats} seats
                        </span>
                        {liveWaiterId && (
                          <span
                            style={{ backgroundColor: wc.bg, color: wc.text, borderColor: wc.border }}
                            className="mt-1 inline-flex items-center rounded-full border px-1.5 py-0.5 text-[9px] leading-none font-bold"
                          >
                            {getInitials(liveWaiterName, liveWaiterEmail)}
                          </span>
                        )}
                        {meta?.locked && <Lock className="absolute top-1 right-1 h-2.5 w-2.5 text-amber-600" />}
                      </div>

                      {mode === 'edit' && isSingle && !meta?.locked && renderTransformHandles('table', t.id)}
                    </div>
                  );
                })}

                {visibleTables.length === 0 && visibleFixtures.length === 0 && (
                  <div className="pointer-events-none flex h-full flex-col items-center justify-center text-[var(--fp-muted)]">
                    <p className="text-sm font-semibold">Empty Floor Zone</p>
                    <p className="mt-1 text-xs">Use Table (T) or Wall (W) tools from the left rail to start designing.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Docked Photoshop Studio Panels */}
        <StudioRightPanels
          mode={mode}
          activeTab={rightTab}
          onChangeTab={setRightTab}
          zones={zones}
          visibleTables={visibleTables}
          visibleFixtures={visibleFixtures}
          staffMembers={staffMembers}
          draft={draft}
          selection={selection}
          layerMeta={layerMeta}
          history={history}
          historyIndex={historyIndex}
          zoom={zoom}
          fitZoom={fitZoom}
          backdrop={backdrop}
          snapStep={snapStep}
          smartGuidesEnabled={smartGuidesEnabled}
          showRulers={showRulers}
          showChairs={showChairs}
          showWaiterColors={showWaiterColors}
          customGuidesCount={customGuides.length}
          openRequestsCount={openRequestsCount}
          highlightWaiterId={highlightWaiterId}
          paintWaiterId={paintWaiterId}
          qrPreviews={qrPreviews}
          copiedCode={copiedCode}
          busyAction={busyAction}
          confirmRegenId={confirmRegenId}
          confirmDeleteTableId={confirmDeleteTableId}
          tNum={tNum}
          setTNum={setTNum}
          tName={tName}
          setTName={setTName}
          tZone={tZone}
          setTZone={setTZone}
          tSeats={tSeats}
          setTSeats={setTSeats}
          tShape={tShape}
          setTShape={setTShape}
          tWaiter={tWaiter}
          setTWaiter={setTWaiter}
          tW={tW}
          setTW={setTW}
          tH={tH}
          setTH={setTH}
          tR={tR}
          setTR={setTR}
          fLabel={fLabel}
          setFLabel={setFLabel}
          fKind={fKind}
          setFKind={setFKind}
          fZone={fZone}
          setFZone={setFZone}
          fW={fW}
          setFW={setFW}
          fH={fH}
          setFH={setFH}
          fR={fR}
          setFR={setFR}
          onSetZoom={(z) => {
            setZoomMode('manual');
            setManualZoom(clamp(z, 0.35, 2.2));
          }}
          onSetZoomFit={() => setZoomMode('fit')}
          onSetBackdrop={setBackdrop}
          onSetSnapStep={setSnapStep}
          onToggleSmartGuides={() => setSmartGuidesEnabled((v) => !v)}
          onToggleRulers={() => setShowRulers((v) => !v)}
          onToggleChairs={() => setShowChairs((v) => !v)}
          onToggleWaiterColors={() => setShowWaiterColors((v) => !v)}
          onClearGuides={() => setCustomGuides([])}
          onExportPng={handleExportPng}
          onPrintAll={() => void onPrintAll()}
          onSelectFromLayer={(item, additive) => {
            if (additive) {
              setSelection((prev) => {
                const exists = prev.some((s) => s.kind === item.kind && s.id === item.id);
                return exists ? prev.filter((s) => !(s.kind === item.kind && s.id === item.id)) : [...prev, item];
              });
            } else {
              setSelection([item]);
            }
          }}
          onToggleLayerHidden={toggleLayerHidden}
          onToggleLayerLocked={toggleLayerLocked}
          onSetLayerOpacity={setLayerOpacity}
          onReorderZ={reorderZ}
          onApplyTableGeo={applyTableGeo}
          onApplyFixtureGeo={applyFixtureGeo}
          onSaveTableDetails={saveTableDetails}
          onDuplicateTable={(t) => void duplicateSelectedTable(t)}
          onDeleteTable={(id) => void deleteTable(id)}
          onSetConfirmDeleteTableId={setConfirmDeleteTableId}
          onSetTableStatus={(id, status) => void setTableStatus(id, status)}
          onCloseTableSession={(id) => void closeTableSession(id)}
          onCopyQrLink={copyQrLink}
          onPrintSingleQr={(t) => void printSingleQr(t)}
          onRegenerateQr={(id) => void regenerateTableQr(id)}
          onSetConfirmRegenId={setConfirmRegenId}
          onSaveFixtureDetails={saveFixtureDetails}
          onDuplicateFixture={(f) => void duplicateSelectedFixture(f)}
          onDeleteFixture={(id) => void deleteFixture(id)}
          onAlign={handleAlign}
          onDistribute={handleDistribute}
          onMatchSize={handleMatchSize}
          onRotateSelection={handleRotateSelection}
          onDuplicateSelection={() => void duplicateSelection()}
          onDeleteSelection={() => void deleteSelection()}
          onBatchAssignWaiter={(waiterId) => {
            const ids = selection.filter((s) => s.kind === 'table').map((s) => s.id);
            void assignWaiterToTables(ids, waiterId);
          }}
          onBatchSetLocked={batchSetLocked}
          onBatchSetHidden={batchSetHidden}
          onJumpHistory={handleJumpHistory}
          onHighlightWaiter={setHighlightWaiterId}
          onActivateWaiterPaint={(id) => {
            setPaintWaiterId(id);
            setActiveTool('eyedropper');
            flashOk('Waiter Eyedropper active — click any table to paint.');
          }}
          onQuickAddTable={() => void createTableAt(TABLE_PRESETS[activeTablePresetIdx])}
          onQuickAddFixture={() => {
            const p = FIXTURE_PRESETS.find((x) => x.kind === activeWallKind) ?? FIXTURE_PRESETS[0];
            void createFixtureFromGeo(p.kind, { x: 160, y: 80, w: p.w, h: p.h, r: 0 });
          }}
          qrBaseUrl={resolveQrBaseUrl()}
        />
      </div>

      {/* 4. BOTTOM STATUS BAR */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--fp-border)] bg-[var(--fp-panel-2)] px-3 py-1 font-mono text-[10px] text-[var(--fp-muted)]">
        <div className="flex items-center gap-3">
          <span className="text-[var(--fp-ink)] tabular-nums">{Math.round(zoom * 100)}%</span>
          <span>{CANVAS_W} × {CANVAS_H} px</span>
          <span className="tabular-nums">
            {cursorArt && cursorArt.x >= 0 && cursorArt.x <= CANVAS_W && cursorArt.y >= 0 && cursorArt.y <= CANVAS_H
              ? `X:${cursorArt.x} Y:${cursorArt.y}`
              : 'X:— Y:—'}
          </span>
          <span className="text-[var(--fp-ink)]/85">{selection.length > 0 ? `${selection.length} selected` : 'No selection'}</span>
        </div>

        <div className="hidden items-center gap-2 font-sans text-[10px] text-[var(--fp-muted)] lg:flex">
          <span>{activeToolMeta.hint}</span>
        </div>

        <div className="flex items-center gap-2 font-sans">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-white" /> Free</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-amber-300" /> Occupied</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-sky-300" /> Ordering</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-rose-300" /> Alert</span>
          {dirty && <span className="ml-1 font-semibold text-[var(--badge-warning-text)]">● Unsaved</span>}
        </div>
      </footer>

      {/* Right-Click Photoshop Context Menu */}
      {contextMenu && (
        <div
          style={{ left: Math.min(contextMenu.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 200), top: Math.min(contextMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 260) }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-[80] w-48 rounded-lg border border-[var(--fp-border)] bg-[var(--fp-panel)] p-1 text-xs text-[var(--fp-ink)] shadow-2xl"
        >
          {selection.length > 0 && mode === 'edit' && (
            <>
              <button
                type="button"
                onClick={() => {
                  void duplicateSelection();
                  setContextMenu(null);
                }}
                className="flex w-full items-center justify-between rounded px-2 py-1.5 hover:bg-[var(--fp-sel)] hover:text-white"
              >
                <span className="inline-flex items-center gap-2"><Copy className="h-3.5 w-3.5" /> Duplicate</span>
                <span className="font-mono text-[10px] opacity-70">Ctrl+D</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  copySelectionToClipboard();
                  setContextMenu(null);
                }}
                className="flex w-full items-center justify-between rounded px-2 py-1.5 hover:bg-[var(--fp-sel)] hover:text-white"
              >
                <span className="inline-flex items-center gap-2"><Copy className="h-3.5 w-3.5" /> Copy</span>
                <span className="font-mono text-[10px] opacity-70">Ctrl+C</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleRotateSelection(45);
                  setContextMenu(null);
                }}
                className="flex w-full items-center justify-between rounded px-2 py-1.5 hover:bg-[var(--fp-sel)] hover:text-white"
              >
                <span className="inline-flex items-center gap-2"><RotateCw className="h-3.5 w-3.5" /> Rotate +45°</span>
                <span className="font-mono text-[10px] opacity-70">R</span>
              </button>
              <div className="my-1 border-t border-[var(--fp-border)]" />
              <button
                type="button"
                onClick={() => {
                  reorderZ('front');
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-[var(--fp-sel)] hover:text-white"
              >
                <ArrowUpToLine className="h-3.5 w-3.5" /> Bring to Front
              </button>
              <button
                type="button"
                onClick={() => {
                  reorderZ('back');
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-[var(--fp-sel)] hover:text-white"
              >
                <ArrowDownToLine className="h-3.5 w-3.5" /> Send to Back
              </button>
              <button
                type="button"
                onClick={() => {
                  const anyUnlocked = selection.some((s) => !layerMeta[selectionKey(s)]?.locked);
                  batchSetLocked(anyUnlocked);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-[var(--fp-sel)] hover:text-white"
              >
                {selection.some((s) => !layerMeta[selectionKey(s)]?.locked) ? (
                  <><Lock className="h-3.5 w-3.5" /> Lock Layer</>
                ) : (
                  <><Unlock className="h-3.5 w-3.5" /> Unlock Layer</>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  batchSetHidden(true);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-[var(--fp-sel)] hover:text-white"
              >
                <EyeOff className="h-3.5 w-3.5" /> Hide Layer
              </button>
              <div className="my-1 border-t border-[var(--fp-border)]" />
              <button
                type="button"
                onClick={() => {
                  void deleteSelection();
                  setContextMenu(null);
                }}
                className="flex w-full items-center justify-between rounded px-2 py-1.5 text-[var(--badge-danger-text)] hover:bg-rose-600 hover:text-white"
              >
                <span className="inline-flex items-center gap-2"><Trash2 className="h-3.5 w-3.5" /> Delete</span>
                <span className="font-mono text-[10px] opacity-70">Del</span>
              </button>
            </>
          )}
          {mode === 'edit' && (
            <button
              type="button"
              disabled={clipboard.length === 0}
              onClick={() => {
                void pasteClipboard();
                setContextMenu(null);
              }}
              className="flex w-full items-center justify-between rounded px-2 py-1.5 hover:bg-[var(--fp-sel)] hover:text-white disabled:opacity-35"
            >
              <span className="inline-flex items-center gap-2"><ClipboardPaste className="h-3.5 w-3.5" /> Paste</span>
              <span className="font-mono text-[10px] opacity-70">Ctrl+V</span>
            </button>
          )}
          {mode === 'edit' && selection.length === 0 && (
            <>
              <div className="my-1 border-t border-[var(--fp-border)]" />
              <button
                type="button"
                onClick={() => {
                  void createTableAt(TABLE_PRESETS[activeTablePresetIdx]);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-[var(--fp-sel)] hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add Table Here
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = FIXTURE_PRESETS.find((x) => x.kind === activeWallKind) ?? FIXTURE_PRESETS[0];
                  void createFixtureFromGeo(p.kind, { x: 180, y: 100, w: p.w, h: p.h, r: 0 });
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-[var(--fp-sel)] hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add {activeWallKind}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
