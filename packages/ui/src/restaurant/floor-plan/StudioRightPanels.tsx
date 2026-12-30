'use client';

import React, { useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Copy,
  Trash2,
  QrCode,
  ExternalLink,
  Printer,
  RefreshCw,
  Check,
  Search,
  ChevronDown,
  ChevronRight,
  Layers,
  SlidersHorizontal,
  History,
  Users,
  Download,
  Pipette,
  ArrowUpToLine,
  ArrowUp,
  ArrowDown,
  ArrowDownToLine,
  RotateCw,
  RotateCcw,
  Plus,
  Square,
  Circle,
  RectangleHorizontal,
} from 'lucide-react';
import {
  CANVAS_H,
  CANVAS_W,
  FIXTURE_PRESETS,
  FIXTURE_SIZE_PRESETS,
  TABLE_SIZE_PRESETS,
  clamp,
  getInitials,
  getWaiterColor,
  selectionKey,
  tableStatusColors,
  type AlignMode,
  type CanvasBackdrop,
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
} from './types';

export type RightPanelTab = 'props' | 'layers' | 'history' | 'staff';

export function AlignIcon({ mode }: { mode: AlignMode }) {
  switch (mode) {
    case 'left':
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor">
          <rect x="2" y="2" width="1.5" height="12" rx="0.5" />
          <rect x="5" y="4" width="9" height="3" rx="0.7" />
          <rect x="5" y="9" width="6" height="3" rx="0.7" />
        </svg>
      );
    case 'centerH':
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor">
          <rect x="7.25" y="1.5" width="1.5" height="13" rx="0.5" />
          <rect x="2.5" y="4" width="11" height="3" rx="0.7" />
          <rect x="4.5" y="9" width="7" height="3" rx="0.7" />
        </svg>
      );
    case 'right':
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor">
          <rect x="12.5" y="2" width="1.5" height="12" rx="0.5" />
          <rect x="2" y="4" width="9" height="3" rx="0.7" />
          <rect x="5" y="9" width="6" height="3" rx="0.7" />
        </svg>
      );
    case 'top':
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor">
          <rect x="2" y="2" width="12" height="1.5" rx="0.5" />
          <rect x="4" y="5" width="3" height="9" rx="0.7" />
          <rect x="9" y="5" width="3" height="6" rx="0.7" />
        </svg>
      );
    case 'centerV':
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor">
          <rect x="1.5" y="7.25" width="13" height="1.5" rx="0.5" />
          <rect x="4" y="2.5" width="3" height="11" rx="0.7" />
          <rect x="9" y="4.5" width="3" height="7" rx="0.7" />
        </svg>
      );
    case 'bottom':
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor">
          <rect x="2" y="12.5" width="12" height="1.5" rx="0.5" />
          <rect x="4" y="2" width="3" height="9" rx="0.7" />
          <rect x="9" y="5" width="3" height="6" rx="0.7" />
        </svg>
      );
  }
}

export function DistributeIcon({ axis }: { axis: DistributeAxis }) {
  if (axis === 'h') {
    return (
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor">
        <rect x="2" y="2" width="1.5" height="12" rx="0.5" />
        <rect x="12.5" y="2" width="1.5" height="12" rx="0.5" />
        <rect x="6" y="4" width="4" height="8" rx="0.7" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor">
      <rect x="2" y="2" width="12" height="1.5" rx="0.5" />
      <rect x="2" y="12.5" width="12" height="1.5" rx="0.5" />
      <rect x="4" y="6" width="8" height="4" rx="0.7" />
    </svg>
  );
}

interface StudioRightPanelsProps {
  mode: 'live' | 'edit';
  activeTab: RightPanelTab;
  onChangeTab: (tab: RightPanelTab) => void;
  zones: FloorZone[];
  visibleTables: FloorTable[];
  visibleFixtures: FloorFixture[];
  staffMembers: StaffMember[];
  draft: LayoutSnapshot;
  selection: SelectionItem[];
  layerMeta: LayerMetaMap;
  history: HistoryEntry[];
  historyIndex: number;
  zoom: number;
  fitZoom: number;
  backdrop: CanvasBackdrop;
  snapStep: number;
  smartGuidesEnabled: boolean;
  showRulers: boolean;
  showChairs: boolean;
  showWaiterColors: boolean;
  customGuidesCount: number;
  openRequestsCount: number;
  highlightWaiterId: string | null;
  paintWaiterId: string | null;
  qrPreviews: Record<string, string>;
  copiedCode: string | null;
  busyAction: boolean;
  confirmRegenId: string | null;
  confirmDeleteTableId: string | null;
  // Single-table form state
  tNum: string;
  setTNum: (v: string) => void;
  tName: string;
  setTName: (v: string) => void;
  tZone: string;
  setTZone: (v: string) => void;
  tSeats: number;
  setTSeats: React.Dispatch<React.SetStateAction<number>>;
  tShape: 'round' | 'square' | 'rectangle';
  setTShape: (v: 'round' | 'square' | 'rectangle') => void;
  tWaiter: string;
  setTWaiter: (v: string) => void;
  tW: number;
  setTW: (v: number) => void;
  tH: number;
  setTH: (v: number) => void;
  tR: number;
  setTR: (v: number) => void;
  // Single-fixture form state
  fLabel: string;
  setFLabel: (v: string) => void;
  fKind: FixtureKind;
  setFKind: (v: FixtureKind) => void;
  fZone: string;
  setFZone: (v: string) => void;
  fW: number;
  setFW: (v: number) => void;
  fH: number;
  setFH: (v: number) => void;
  fR: number;
  setFR: (v: number) => void;
  // Actions
  onSetZoom: (z: number) => void;
  onSetZoomFit: () => void;
  onSetBackdrop: (b: CanvasBackdrop) => void;
  onSetSnapStep: (s: number) => void;
  onToggleSmartGuides: () => void;
  onToggleRulers: () => void;
  onToggleChairs: () => void;
  onToggleWaiterColors: () => void;
  onClearGuides: () => void;
  onExportPng: () => void;
  onPrintAll: () => void;
  onSelectFromLayer: (item: SelectionItem, additive: boolean) => void;
  onToggleLayerHidden: (item: SelectionItem) => void;
  onToggleLayerLocked: (item: SelectionItem) => void;
  onSetLayerOpacity: (items: SelectionItem[], opacity: number) => void;
  onReorderZ: (action: 'front' | 'forward' | 'backward' | 'back') => void;
  onApplyTableGeo: (id: string, patch: Partial<Geometry>) => void;
  onApplyFixtureGeo: (id: string, patch: Partial<Geometry>) => void;
  onSaveTableDetails: (e: React.FormEvent) => void;
  onDuplicateTable: (t: FloorTable) => void;
  onDeleteTable: (id: string) => void;
  onSetConfirmDeleteTableId: (id: string | null) => void;
  onSetTableStatus: (id: string, status: string) => void;
  onCloseTableSession: (id: string) => void;
  onCopyQrLink: (code: string) => void;
  onPrintSingleQr: (t: FloorTable) => void;
  onRegenerateQr: (id: string) => void;
  onSetConfirmRegenId: (id: string | null) => void;
  onSaveFixtureDetails: (e: React.FormEvent) => void;
  onDuplicateFixture: (f: FloorFixture) => void;
  onDeleteFixture: (id: string) => void;
  onAlign: (mode: AlignMode) => void;
  onDistribute: (axis: DistributeAxis) => void;
  onMatchSize: (dim: MatchSizeDim) => void;
  onRotateSelection: (delta: number) => void;
  onDuplicateSelection: () => void;
  onDeleteSelection: () => void;
  onBatchAssignWaiter: (waiterId: string | null) => void;
  onBatchSetLocked: (locked: boolean) => void;
  onBatchSetHidden: (hidden: boolean) => void;
  onJumpHistory: (index: number) => void;
  onHighlightWaiter: (id: string | null) => void;
  onActivateWaiterPaint: (id: string | null) => void;
  onQuickAddTable: () => void;
  onQuickAddFixture: () => void;
  qrBaseUrl: string;
}

export function StudioRightPanels(props: StudioRightPanelsProps) {
  const {
    mode,
    activeTab,
    onChangeTab,
    zones,
    visibleTables,
    visibleFixtures,
    staffMembers,
    draft,
    selection,
    layerMeta,
    history,
    historyIndex,
    zoom,
    fitZoom,
    backdrop,
    snapStep,
    smartGuidesEnabled,
    showRulers,
    showChairs,
    showWaiterColors,
    customGuidesCount,
    openRequestsCount,
    highlightWaiterId,
    paintWaiterId,
    qrPreviews,
    copiedCode,
    busyAction,
    confirmRegenId,
    confirmDeleteTableId,
    tNum,
    setTNum,
    tName,
    setTName,
    tZone,
    setTZone,
    tSeats,
    setTSeats,
    tShape,
    setTShape,
    tWaiter,
    setTWaiter,
    tW,
    setTW,
    tH,
    setTH,
    tR,
    setTR,
    fLabel,
    setFLabel,
    fKind,
    setFKind,
    fZone,
    setFZone,
    fW,
    setFW,
    fH,
    setFH,
    fR,
    setFR,
  } = props;

  const [navOpen, setNavOpen] = useState(true);
  const [layerSearch, setLayerSearch] = useState('');

  const selectedKeys = useMemo(() => new Set(selection.map(selectionKey)), [selection]);
  const singleItem = selection.length === 1 ? selection[0] : null;
  const selectedTable = singleItem?.kind === 'table' ? visibleTables.find((t) => t.id === singleItem.id) ?? null : null;
  const selectedFixture = singleItem?.kind === 'fixture' ? visibleFixtures.find((f) => f.id === singleItem.id) ?? null : null;
  const selectedTableGeo = selectedTable ? draft.tables[selectedTable.id] : null;
  const selectedFixtureGeo = selectedFixture ? draft.fixtures[selectedFixture.id] : null;

  const selectedTablesCount = selection.filter((s) => s.kind === 'table').length;

  const waiterStats = useMemo(() => {
    const map = new Map<string, { tables: number; seats: number }>();
    for (const t of visibleTables) {
      if (!t.assigned_waiter_user_id) continue;
      const cur = map.get(t.assigned_waiter_user_id) ?? { tables: 0, seats: 0 };
      map.set(t.assigned_waiter_user_id, { tables: cur.tables + 1, seats: cur.seats + t.seats_count });
    }
    return map;
  }, [visibleTables]);

  const orderedLayers = useMemo(() => {
    const all: Array<{
      item: SelectionItem;
      label: string;
      sub: string;
      z: number;
      hidden: boolean;
      locked: boolean;
      shape?: FloorTable['shape'];
      waiterId?: string | null;
      fixtureKind?: FixtureKind;
    }> = [];

    visibleFixtures.forEach((f, idx) => {
      const key = selectionKey({ kind: 'fixture', id: f.id });
      const m = layerMeta[key];
      all.push({
        item: { kind: 'fixture', id: f.id },
        label: f.label || f.kind,
        sub: f.kind,
        z: m?.zIndex ?? idx,
        hidden: Boolean(m?.hidden),
        locked: Boolean(m?.locked),
        fixtureKind: f.kind,
      });
    });

    visibleTables.forEach((t, idx) => {
      const key = selectionKey({ kind: 'table', id: t.id });
      const m = layerMeta[key];
      all.push({
        item: { kind: 'table', id: t.id },
        label: `${t.table_number} · ${t.display_name}`,
        sub: `${t.seats_count}p · ${t.status.replace('_', ' ')}`,
        z: m?.zIndex ?? visibleFixtures.length + idx,
        hidden: Boolean(m?.hidden),
        locked: Boolean(m?.locked),
        shape: t.shape,
        waiterId: t.assigned_waiter_user_id,
      });
    });

    // Highest Z on top (just like Photoshop Layers panel)
    all.sort((a, b) => b.z - a.z);
    const q = layerSearch.trim().toLowerCase();
    if (!q) return all;
    return all.filter((l) => l.label.toLowerCase().includes(q) || l.sub.toLowerCase().includes(q));
  }, [visibleFixtures, visibleTables, layerMeta, layerSearch]);

  const totalSeats = visibleTables.reduce((a, t) => a + t.seats_count, 0);
  const assignedCount = visibleTables.filter((t) => Boolean(t.assigned_waiter_user_id)).length;

  const singleMeta = singleItem ? layerMeta[selectionKey(singleItem)] : undefined;
  const singleOpacity = Math.round((singleMeta?.opacity ?? 1) * 100);

  return (
    <aside className="flex w-[286px] shrink-0 flex-col border-l border-[#383840] bg-[#242428] text-zinc-100 select-none">
      {/* Collapsible Navigator Mini-Map */}
      <div className="border-b border-[#383840]">
        <button
          type="button"
          onClick={() => setNavOpen((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-1.5 text-[10px] font-semibold tracking-wider text-zinc-400 uppercase hover:text-zinc-200"
        >
          <span className="inline-flex items-center gap-1">
            {navOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            Navigator
          </span>
          <span className="font-mono text-[10px] text-zinc-300 tabular-nums">{Math.round(zoom * 100)}%</span>
        </button>
        {navOpen && (
          <div className="px-3 pb-2.5">
            <div
              className="relative mx-auto overflow-hidden rounded border border-[#3f3f48] bg-[#16161a]"
              style={{ width: 256, height: Math.round((256 * CANVAS_H) / CANVAS_W) }}
            >
              <svg
                viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
                className="h-full w-full"
                style={{
                  background:
                    backdrop === 'blueprint'
                      ? '#0F2540'
                      : backdrop === 'dark'
                      ? '#1E1E24'
                      : '#F7F5F0',
                }}
              >
                {visibleFixtures.map((f) => {
                  const key = selectionKey({ kind: 'fixture', id: f.id });
                  if (layerMeta[key]?.hidden) return null;
                  const g = draft.fixtures[f.id] ?? { x: f.pos_x, y: f.pos_y, w: f.width, h: f.height, r: f.rotation_deg };
                  const sel = selectedKeys.has(key);
                  return (
                    <rect
                      key={f.id}
                      x={g.x}
                      y={g.y}
                      width={g.w}
                      height={g.h}
                      rx={3}
                      transform={`rotate(${g.r} ${g.x + g.w / 2} ${g.y + g.h / 2})`}
                      fill={sel ? '#0d99ff' : '#71717a'}
                      fillOpacity={0.85}
                    />
                  );
                })}
                {visibleTables.map((t) => {
                  const key = selectionKey({ kind: 'table', id: t.id });
                  if (layerMeta[key]?.hidden) return null;
                  const g = draft.tables[t.id] ?? { x: 64, y: 64, w: 96, h: 96, r: 0 };
                  const sel = selectedKeys.has(key);
                  const sc = tableStatusColors(t.status);
                  return t.shape === 'round' ? (
                    <ellipse
                      key={t.id}
                      cx={g.x + g.w / 2}
                      cy={g.y + g.h / 2}
                      rx={g.w / 2}
                      ry={g.h / 2}
                      fill={sel ? '#0d99ff' : sc.bg}
                      stroke={sel ? '#ffffff' : sc.border}
                      strokeWidth={sel ? 12 : 8}
                    />
                  ) : (
                    <rect
                      key={t.id}
                      x={g.x}
                      y={g.y}
                      width={g.w}
                      height={g.h}
                      rx={10}
                      transform={`rotate(${g.r} ${g.x + g.w / 2} ${g.y + g.h / 2})`}
                      fill={sel ? '#0d99ff' : sc.bg}
                      stroke={sel ? '#ffffff' : sc.border}
                      strokeWidth={sel ? 12 : 8}
                    />
                  );
                })}
              </svg>
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <input
                type="range"
                min={0.35}
                max={2.2}
                step={0.05}
                value={zoom}
                onChange={(e) => props.onSetZoom(Number(e.target.value))}
                aria-label="Zoom slider"
                className="h-1 flex-1 accent-[#0d99ff]"
              />
              <button
                type="button"
                onClick={props.onSetZoomFit}
                className="rounded border border-[#3e3e48] bg-[#2e2e35] px-1.5 py-0.5 text-[10px] font-semibold text-zinc-200 hover:bg-[#3a3a44]"
              >
                Fit ({Math.round(fitZoom * 100)}%)
              </button>
              <button
                type="button"
                onClick={() => props.onSetZoom(1)}
                className="rounded border border-[#3e3e48] bg-[#2e2e35] px-1.5 py-0.5 text-[10px] font-semibold text-zinc-200 hover:bg-[#3a3a44]"
              >
                100%
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Panel Tabs */}
      <div className="grid grid-cols-4 border-b border-[#383840] bg-[#1e1e22] text-[10px] font-semibold">
        {(
          [
            { id: 'props', label: 'Props', icon: SlidersHorizontal },
            { id: 'layers', label: 'Layers', icon: Layers },
            { id: 'history', label: 'History', icon: History },
            { id: 'staff', label: 'Staff', icon: Users },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`inline-flex h-8 items-center justify-center gap-1 border-b-2 transition ${
                active
                  ? 'border-[#0d99ff] bg-[#242428] text-white'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="h-3 w-3" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Panel Body */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3 text-xs">
        {activeTab === 'props' && (
          <div className="space-y-3">
            {/* MULTI-SELECTION PANEL */}
            {selection.length > 1 ? (
              <>
                <div className="flex items-center justify-between border-b border-[#383840] pb-2">
                  <div>
                    <h3 className="text-xs font-bold text-white">{selection.length} Selected</h3>
                    <p className="text-[11px] text-zinc-400">Group transform &amp; align</p>
                  </div>
                  <span className="rounded bg-[#0d99ff]/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#5bb8ff]">
                    MULTI
                  </span>
                </div>

                <div>
                  <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">Align</p>
                  <div className="grid grid-cols-6 gap-1">
                    {(['left', 'centerH', 'right', 'top', 'centerV', 'bottom'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => props.onAlign(m)}
                        title={`Align ${m}`}
                        className="flex h-7 items-center justify-center rounded border border-[#3e3e48] bg-[#2c2c32] text-zinc-200 hover:border-[#0d99ff] hover:text-white"
                      >
                        <AlignIcon mode={m} />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">Distribute &amp; Match</p>
                  <div className="grid grid-cols-5 gap-1">
                    <button
                      type="button"
                      disabled={selection.length < 3}
                      onClick={() => props.onDistribute('h')}
                      title="Distribute Horizontally (3+ items)"
                      className="flex h-7 items-center justify-center rounded border border-[#3e3e48] bg-[#2c2c32] text-zinc-200 hover:border-[#0d99ff] disabled:opacity-35"
                    >
                      <DistributeIcon axis="h" />
                    </button>
                    <button
                      type="button"
                      disabled={selection.length < 3}
                      onClick={() => props.onDistribute('v')}
                      title="Distribute Vertically (3+ items)"
                      className="flex h-7 items-center justify-center rounded border border-[#3e3e48] bg-[#2c2c32] text-zinc-200 hover:border-[#0d99ff] disabled:opacity-35"
                    >
                      <DistributeIcon axis="v" />
                    </button>
                    <button
                      type="button"
                      onClick={() => props.onMatchSize('w')}
                      title="Match Width to first selected"
                      className="h-7 rounded border border-[#3e3e48] bg-[#2c2c32] font-mono text-[10px] font-semibold text-zinc-200 hover:border-[#0d99ff]"
                    >
                      =W
                    </button>
                    <button
                      type="button"
                      onClick={() => props.onMatchSize('h')}
                      title="Match Height to first selected"
                      className="h-7 rounded border border-[#3e3e48] bg-[#2c2c32] font-mono text-[10px] font-semibold text-zinc-200 hover:border-[#0d99ff]"
                    >
                      =H
                    </button>
                    <button
                      type="button"
                      onClick={() => props.onMatchSize('both')}
                      title="Match Size (W & H) to first selected"
                      className="h-7 rounded border border-[#3e3e48] bg-[#2c2c32] font-mono text-[10px] font-semibold text-zinc-200 hover:border-[#0d99ff]"
                    >
                      =WH
                    </button>
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">Arrange &amp; Rotate</p>
                  <div className="grid grid-cols-4 gap-1">
                    <button type="button" onClick={() => props.onReorderZ('front')} title="Bring to Front" className="flex h-7 items-center justify-center rounded border border-[#3e3e48] bg-[#2c2c32] text-zinc-200 hover:border-[#0d99ff]">
                      <ArrowUpToLine className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => props.onReorderZ('back')} title="Send to Back" className="flex h-7 items-center justify-center rounded border border-[#3e3e48] bg-[#2c2c32] text-zinc-200 hover:border-[#0d99ff]">
                      <ArrowDownToLine className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => props.onRotateSelection(-45)} title="Rotate -45°" className="flex h-7 items-center justify-center rounded border border-[#3e3e48] bg-[#2c2c32] text-zinc-200 hover:border-[#0d99ff]">
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => props.onRotateSelection(45)} title="Rotate +45°" className="flex h-7 items-center justify-center rounded border border-[#3e3e48] bg-[#2c2c32] text-zinc-200 hover:border-[#0d99ff]">
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {selectedTablesCount > 0 && (
                  <div>
                    <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                      Assign Waiter ({selectedTablesCount} tables)
                    </p>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === '__PICK__') return;
                        props.onBatchAssignWaiter(v === '__NONE__' ? null : v);
                        e.target.value = '__PICK__';
                      }}
                      className="h-8 w-full rounded border border-[#3e3e48] bg-[#1a1a1f] px-2 text-xs text-zinc-100"
                    >
                      <option value="__PICK__">Choose waiter to assign...</option>
                      <option value="__NONE__">Unassign waiter</option>
                      {staffMembers.map((st) => (
                        <option key={st.user_id} value={st.user_id}>
                          {st.full_name || st.email} ({st.role_code})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => props.onBatchSetLocked(true)}
                    className="inline-flex h-7 items-center justify-center gap-1 rounded border border-[#3e3e48] bg-[#2c2c32] text-[11px] font-semibold text-zinc-200 hover:bg-[#383842]"
                  >
                    <Lock className="h-3 w-3" /> Lock All
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onBatchSetLocked(false)}
                    className="inline-flex h-7 items-center justify-center gap-1 rounded border border-[#3e3e48] bg-[#2c2c32] text-[11px] font-semibold text-zinc-200 hover:bg-[#383842]"
                  >
                    <Unlock className="h-3 w-3" /> Unlock All
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onBatchSetHidden(true)}
                    className="inline-flex h-7 items-center justify-center gap-1 rounded border border-[#3e3e48] bg-[#2c2c32] text-[11px] font-semibold text-zinc-200 hover:bg-[#383842]"
                  >
                    <EyeOff className="h-3 w-3" /> Hide All
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onBatchSetHidden(false)}
                    className="inline-flex h-7 items-center justify-center gap-1 rounded border border-[#3e3e48] bg-[#2c2c32] text-[11px] font-semibold text-zinc-200 hover:bg-[#383842]"
                  >
                    <Eye className="h-3 w-3" /> Show All
                  </button>
                </div>

                {mode === 'edit' && (
                  <div className="flex gap-1.5 border-t border-[#383840] pt-2.5">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={props.onDuplicateSelection}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded bg-[#0d99ff] text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
                    >
                      <Copy className="h-3.5 w-3.5" /> Duplicate
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={props.onDeleteSelection}
                      className="inline-flex h-8 items-center justify-center gap-1 rounded border border-rose-500/40 bg-rose-500/15 px-3 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                )}
              </>
            ) : selectedTable ? (
              /* SINGLE TABLE INSPECTOR */
              <>
                <div className="flex items-start justify-between gap-2 border-b border-[#383840] pb-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-xs font-bold text-white">Table {tNum || selectedTable.table_number}</h3>
                    <p className="truncate text-[11px] text-zinc-400">{tName || selectedTable.display_name}</p>
                  </div>
                  <span className="rounded bg-[#2f2f38] px-1.5 py-0.5 font-mono text-[10px] capitalize text-zinc-200">
                    {selectedTable.status.replace('_', ' ')}
                  </span>
                </div>

                {/* Transform Matrix */}
                {selectedTableGeo && (
                  <div className="space-y-2 rounded-md border border-[#383840] bg-[#1e1e22] p-2">
                    <div className="flex items-center justify-between text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                      <span>Transform</span>
                      <button
                        type="button"
                        onClick={() => props.onToggleLayerLocked({ kind: 'table', id: selectedTable.id })}
                        className="inline-flex items-center gap-1 text-[10px] text-zinc-300 hover:text-white"
                      >
                        {singleMeta?.locked ? <Lock className="h-3 w-3 text-amber-400" /> : <Unlock className="h-3 w-3" />}
                        {singleMeta?.locked ? 'Locked' : 'Unlocked'}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="flex items-center gap-1 rounded border border-[#3a3a44] bg-[#16161a] px-1.5 py-0.5">
                        <span className="w-3 font-mono text-[10px] text-zinc-500">X</span>
                        <input
                          type="number"
                          value={Math.round(selectedTableGeo.x)}
                          onChange={(e) => props.onApplyTableGeo(selectedTable.id, { x: Number(e.target.value) || 0 })}
                          className="w-full bg-transparent font-mono text-[11px] text-zinc-100 tabular-nums focus:outline-none"
                        />
                      </label>
                      <label className="flex items-center gap-1 rounded border border-[#3a3a44] bg-[#16161a] px-1.5 py-0.5">
                        <span className="w-3 font-mono text-[10px] text-zinc-500">Y</span>
                        <input
                          type="number"
                          value={Math.round(selectedTableGeo.y)}
                          onChange={(e) => props.onApplyTableGeo(selectedTable.id, { y: Number(e.target.value) || 0 })}
                          className="w-full bg-transparent font-mono text-[11px] text-zinc-100 tabular-nums focus:outline-none"
                        />
                      </label>
                      <label className="flex items-center gap-1 rounded border border-[#3a3a44] bg-[#16161a] px-1.5 py-0.5">
                        <span className="w-3 font-mono text-[10px] text-zinc-500">W</span>
                        <input
                          type="number"
                          min={48}
                          max={400}
                          value={tW}
                          onChange={(e) => {
                            const v = clamp(Number(e.target.value) || 96, 48, 400);
                            setTW(v);
                            props.onApplyTableGeo(selectedTable.id, { w: v });
                          }}
                          className="w-full bg-transparent font-mono text-[11px] text-zinc-100 tabular-nums focus:outline-none"
                        />
                      </label>
                      <label className="flex items-center gap-1 rounded border border-[#3a3a44] bg-[#16161a] px-1.5 py-0.5">
                        <span className="w-3 font-mono text-[10px] text-zinc-500">H</span>
                        <input
                          type="number"
                          min={48}
                          max={400}
                          value={tH}
                          onChange={(e) => {
                            const v = clamp(Number(e.target.value) || 96, 48, 400);
                            setTH(v);
                            props.onApplyTableGeo(selectedTable.id, { h: v });
                          }}
                          className="w-full bg-transparent font-mono text-[11px] text-zinc-100 tabular-nums focus:outline-none"
                        />
                      </label>
                    </div>
                    <div className="flex gap-1">
                      {TABLE_SIZE_PRESETS.map((sp) => (
                        <button
                          key={sp.label}
                          type="button"
                          onClick={() => {
                            setTW(sp.w);
                            setTH(sp.h);
                            props.onApplyTableGeo(selectedTable.id, { w: sp.w, h: sp.h });
                          }}
                          className="h-5 flex-1 rounded bg-[#2c2c34] font-mono text-[10px] font-semibold text-zinc-300 hover:bg-[#3a3a44]"
                        >
                          {sp.label}
                        </button>
                      ))}
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[10px] text-zinc-400">
                        <span>Rotation</span>
                        <span className="font-mono text-zinc-200 tabular-nums">{tR}°</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={359}
                        step={1}
                        value={tR}
                        onChange={(e) => {
                          const nr = Number(e.target.value);
                          setTR(nr);
                          props.onApplyTableGeo(selectedTable.id, { r: nr });
                        }}
                        className="mt-1 h-1 w-full accent-[#0d99ff]"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[10px] text-zinc-400">
                        <span>Layer Opacity</span>
                        <span className="font-mono text-zinc-200 tabular-nums">{singleOpacity}%</span>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={100}
                        step={5}
                        value={singleOpacity}
                        onChange={(e) =>
                          props.onSetLayerOpacity([{ kind: 'table', id: selectedTable.id }], Number(e.target.value) / 100)
                        }
                        className="mt-1 h-1 w-full accent-[#0d99ff]"
                      />
                    </div>
                  </div>
                )}

                <form onSubmit={props.onSaveTableDetails} className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="text-[10px] text-zinc-400">Table #</label>
                      <input
                        required
                        value={tNum}
                        onChange={(e) => setTNum(e.target.value)}
                        className="mt-0.5 h-7 w-full rounded border border-[#3a3a44] bg-[#16161a] px-2 font-mono text-xs text-white focus:border-[#0d99ff] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-zinc-400">Zone</label>
                      <select
                        value={tZone}
                        onChange={(e) => setTZone(e.target.value)}
                        className="mt-0.5 h-7 w-full rounded border border-[#3a3a44] bg-[#16161a] px-1.5 text-xs text-white focus:border-[#0d99ff] focus:outline-none"
                      >
                        <option value="">Unassigned</option>
                        {zones.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] text-zinc-400">Display Name</label>
                    <input
                      required
                      value={tName}
                      onChange={(e) => setTName(e.target.value)}
                      className="mt-0.5 h-7 w-full rounded border border-[#3a3a44] bg-[#16161a] px-2 text-xs text-white focus:border-[#0d99ff] focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] text-zinc-400">Seats (Chairs)</label>
                      <div className="flex gap-1">
                        {[2, 4, 6, 8].map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setTSeats(s)}
                            className={`h-4 rounded px-1.5 font-mono text-[10px] font-semibold ${
                              tSeats === s ? 'bg-[#0d99ff] text-white' : 'bg-[#32323a] text-zinc-300 hover:bg-[#3f3f4a]'
                            }`}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="mt-1 flex h-7 items-center justify-between rounded border border-[#3a3a44] bg-[#16161a] px-1">
                      <button type="button" onClick={() => setTSeats((s) => Math.max(1, s - 1))} className="h-5 w-6 rounded text-zinc-200 hover:bg-[#2c2c34]">-</button>
                      <span className="font-mono text-[11px] font-bold text-white tabular-nums">{tSeats} chairs</span>
                      <button type="button" onClick={() => setTSeats((s) => Math.min(20, s + 1))} className="h-5 w-6 rounded text-zinc-200 hover:bg-[#2c2c34]">+</button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1">
                    {(['round', 'square', 'rectangle'] as const).map((sh) => (
                      <button
                        key={sh}
                        type="button"
                        onClick={() => setTShape(sh)}
                        className={`h-6 rounded border text-[10px] font-semibold capitalize ${
                          tShape === sh
                            ? 'border-[#0d99ff] bg-[#0d99ff]/20 text-[#5bb8ff]'
                            : 'border-[#3a3a44] bg-[#2c2c32] text-zinc-300 hover:bg-[#35353e]'
                        }`}
                      >
                        {sh}
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="text-[10px] text-zinc-400">Assigned Waiter</label>
                    <select
                      value={tWaiter}
                      onChange={(e) => setTWaiter(e.target.value)}
                      className="mt-0.5 h-7 w-full rounded border border-[#3a3a44] bg-[#16161a] px-1.5 text-xs text-white focus:border-[#0d99ff] focus:outline-none"
                    >
                      <option value="">Unassigned</option>
                      {staffMembers.map((st) => (
                        <option key={st.user_id} value={st.user_id}>
                          {st.full_name || st.email} ({st.role_code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex gap-1.5">
                    <button
                      type="submit"
                      disabled={busyAction}
                      className="h-7 flex-1 rounded bg-[#0d99ff] text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
                    >
                      Save Table
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => props.onDuplicateTable(selectedTable)}
                      title="Duplicate (Ctrl+D)"
                      className="flex h-7 w-7 items-center justify-center rounded border border-[#3a3a44] bg-[#2c2c32] text-zinc-200 hover:bg-[#383842]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </form>

                {/* QR Code Section */}
                <div className="border-t border-[#383840] pt-2.5">
                  <div className="flex items-center justify-between text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                    <span className="inline-flex items-center gap-1"><QrCode className="h-3 w-3" /> QR Code</span>
                    {selectedTable.token_version && <span className="font-mono text-zinc-500">v{selectedTable.token_version}</span>}
                  </div>
                  {selectedTable.opaque_code ? (
                    <div className="mt-2 flex items-center gap-2 rounded-md border border-[#383840] bg-[#1a1a1f] p-2">
                      {qrPreviews[selectedTable.opaque_code] && (
                        <img
                          src={qrPreviews[selectedTable.opaque_code]}
                          alt="QR"
                          className="h-14 w-14 shrink-0 rounded bg-white p-0.5"
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="truncate font-mono text-[10px] text-zinc-400">{selectedTable.opaque_code}</p>
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() => props.onCopyQrLink(selectedTable.opaque_code!)}
                            className="inline-flex h-5 items-center gap-1 rounded border border-[#3e3e48] bg-[#2c2c32] px-1.5 text-[10px] font-semibold text-zinc-200 hover:bg-[#383842]"
                          >
                            {copiedCode === selectedTable.opaque_code ? (
                              <><Check className="h-2.5 w-2.5 text-emerald-400" /> Copied</>
                            ) : (
                              <><Copy className="h-2.5 w-2.5" /> Link</>
                            )}
                          </button>
                          <a
                            href={`${props.qrBaseUrl}/q/${selectedTable.opaque_code}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-5 items-center gap-1 rounded border border-[#3e3e48] bg-[#2c2c32] px-1.5 text-[10px] font-semibold text-zinc-200 hover:bg-[#383842]"
                          >
                            <ExternalLink className="h-2.5 w-2.5" /> Test
                          </a>
                          <button
                            type="button"
                            onClick={() => props.onPrintSingleQr(selectedTable)}
                            className="inline-flex h-5 items-center gap-1 rounded border border-[#3e3e48] bg-[#2c2c32] px-1.5 text-[10px] font-semibold text-zinc-200 hover:bg-[#383842]"
                          >
                            <Printer className="h-2.5 w-2.5" /> Tent
                          </button>
                        </div>
                        {confirmRegenId === selectedTable.id ? (
                          <div className="flex gap-1">
                            <button type="button" onClick={() => props.onRegenerateQr(selectedTable.id)} className="h-5 rounded bg-rose-600 px-2 text-[10px] font-semibold text-white">Confirm</button>
                            <button type="button" onClick={() => props.onSetConfirmRegenId(null)} className="h-5 rounded border border-[#3e3e48] px-2 text-[10px] text-zinc-300">Cancel</button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => props.onSetConfirmRegenId(selectedTable.id)}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-400 hover:underline"
                          >
                            <RefreshCw className="h-2.5 w-2.5" /> Regenerate
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] text-zinc-500">No active QR.</p>
                  )}
                </div>

                {/* Status + Close Session + Delete */}
                <div className="border-t border-[#383840] pt-2.5">
                  <div className="grid grid-cols-3 gap-1">
                    {['available', 'occupied', 'ordering', 'needs_service', 'closed'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={busyAction}
                        onClick={() => props.onSetTableStatus(selectedTable.id, st)}
                        className={`h-6 rounded border text-[10px] font-semibold capitalize ${
                          selectedTable.status === st
                            ? 'border-[#0d99ff] bg-[#0d99ff] text-white'
                            : 'border-[#3a3a44] bg-[#2c2c32] text-zinc-300 hover:bg-[#36363f]'
                        }`}
                      >
                        {st.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                  {selectedTable.open_session_id && (
                    <button
                      type="button"
                      onClick={() => props.onCloseTableSession(selectedTable.id)}
                      className="mt-2 inline-flex h-7 w-full items-center justify-center gap-1 rounded border border-[#3a3a44] bg-[#2c2c32] text-[11px] font-semibold text-zinc-200 hover:bg-[#383842]"
                    >
                      <Lock className="h-3 w-3" /> Close Session
                    </button>
                  )}
                  <div className="mt-2">
                    {confirmDeleteTableId === selectedTable.id ? (
                      <div className="flex gap-1.5 rounded border border-rose-500/40 bg-rose-500/15 p-1.5">
                        <button type="button" onClick={() => props.onDeleteTable(selectedTable.id)} className="h-6 flex-1 rounded bg-rose-600 text-[10px] font-semibold text-white">Confirm Remove</button>
                        <button type="button" onClick={() => props.onSetConfirmDeleteTableId(null)} className="h-6 rounded border border-[#3e3e48] px-2 text-[10px] text-zinc-200">Cancel</button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => props.onSetConfirmDeleteTableId(selectedTable.id)}
                        className="inline-flex h-7 w-full items-center justify-center gap-1 rounded border border-rose-500/35 bg-rose-500/10 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3 w-3" /> Remove Table
                      </button>
                    )}
                  </div>
                </div>
              </>
            ) : selectedFixture ? (
              /* SINGLE FIXTURE INSPECTOR */
              <>
                <div className="flex items-center justify-between border-b border-[#383840] pb-2">
                  <h3 className="text-xs font-bold text-white">Fixture Properties</h3>
                  <span className="rounded bg-[#2f2f38] px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-300">
                    {fKind}
                  </span>
                </div>

                {selectedFixtureGeo && (
                  <div className="space-y-2 rounded-md border border-[#383840] bg-[#1e1e22] p-2">
                    <div className="flex items-center justify-between text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                      <span>Transform</span>
                      <button
                        type="button"
                        onClick={() => props.onToggleLayerLocked({ kind: 'fixture', id: selectedFixture.id })}
                        className="inline-flex items-center gap-1 text-[10px] text-zinc-300 hover:text-white"
                      >
                        {singleMeta?.locked ? <Lock className="h-3 w-3 text-amber-400" /> : <Unlock className="h-3 w-3" />}
                        {singleMeta?.locked ? 'Locked' : 'Unlocked'}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="flex items-center gap-1 rounded border border-[#3a3a44] bg-[#16161a] px-1.5 py-0.5">
                        <span className="w-3 font-mono text-[10px] text-zinc-500">X</span>
                        <input
                          type="number"
                          value={Math.round(selectedFixtureGeo.x)}
                          onChange={(e) => props.onApplyFixtureGeo(selectedFixture.id, { x: Number(e.target.value) || 0 })}
                          className="w-full bg-transparent font-mono text-[11px] text-zinc-100 tabular-nums focus:outline-none"
                        />
                      </label>
                      <label className="flex items-center gap-1 rounded border border-[#3a3a44] bg-[#16161a] px-1.5 py-0.5">
                        <span className="w-3 font-mono text-[10px] text-zinc-500">Y</span>
                        <input
                          type="number"
                          value={Math.round(selectedFixtureGeo.y)}
                          onChange={(e) => props.onApplyFixtureGeo(selectedFixture.id, { y: Number(e.target.value) || 0 })}
                          className="w-full bg-transparent font-mono text-[11px] text-zinc-100 tabular-nums focus:outline-none"
                        />
                      </label>
                      <label className="flex items-center gap-1 rounded border border-[#3a3a44] bg-[#16161a] px-1.5 py-0.5">
                        <span className="w-3 font-mono text-[10px] text-zinc-500">W</span>
                        <input
                          type="number"
                          min={8}
                          max={960}
                          value={fW}
                          onChange={(e) => {
                            const v = clamp(Number(e.target.value) || 80, 8, 960);
                            setFW(v);
                            props.onApplyFixtureGeo(selectedFixture.id, { w: v });
                          }}
                          className="w-full bg-transparent font-mono text-[11px] text-zinc-100 tabular-nums focus:outline-none"
                        />
                      </label>
                      <label className="flex items-center gap-1 rounded border border-[#3a3a44] bg-[#16161a] px-1.5 py-0.5">
                        <span className="w-3 font-mono text-[10px] text-zinc-500">H</span>
                        <input
                          type="number"
                          min={8}
                          max={620}
                          value={fH}
                          onChange={(e) => {
                            const v = clamp(Number(e.target.value) || 40, 8, 620);
                            setFH(v);
                            props.onApplyFixtureGeo(selectedFixture.id, { h: v });
                          }}
                          className="w-full bg-transparent font-mono text-[11px] text-zinc-100 tabular-nums focus:outline-none"
                        />
                      </label>
                    </div>
                    <div className="flex gap-1">
                      {FIXTURE_SIZE_PRESETS.map((sp) => (
                        <button
                          key={sp.label}
                          type="button"
                          onClick={() => {
                            setFW(sp.w);
                            setFH(sp.h);
                            props.onApplyFixtureGeo(selectedFixture.id, { w: sp.w, h: sp.h });
                          }}
                          className="h-5 flex-1 rounded bg-[#2c2c34] font-mono text-[10px] font-semibold text-zinc-300 hover:bg-[#3a3a44]"
                        >
                          {sp.label}
                        </button>
                      ))}
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[10px] text-zinc-400">
                        <span>Rotation</span>
                        <span className="font-mono text-zinc-200 tabular-nums">{fR}°</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={359}
                        step={1}
                        value={fR}
                        onChange={(e) => {
                          const nr = Number(e.target.value);
                          setFR(nr);
                          props.onApplyFixtureGeo(selectedFixture.id, { r: nr });
                        }}
                        className="mt-1 h-1 w-full accent-[#0d99ff]"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[10px] text-zinc-400">
                        <span>Layer Opacity</span>
                        <span className="font-mono text-zinc-200 tabular-nums">{singleOpacity}%</span>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={100}
                        step={5}
                        value={singleOpacity}
                        onChange={(e) =>
                          props.onSetLayerOpacity([{ kind: 'fixture', id: selectedFixture.id }], Number(e.target.value) / 100)
                        }
                        className="mt-1 h-1 w-full accent-[#0d99ff]"
                      />
                    </div>
                  </div>
                )}

                <form onSubmit={props.onSaveFixtureDetails} className="space-y-2.5">
                  <div>
                    <label className="text-[10px] text-zinc-400">Label</label>
                    <input
                      value={fLabel}
                      onChange={(e) => setFLabel(e.target.value)}
                      className="mt-0.5 h-7 w-full rounded border border-[#3a3a44] bg-[#16161a] px-2 text-xs text-white focus:border-[#0d99ff] focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="text-[10px] text-zinc-400">Type</label>
                      <select
                        value={fKind}
                        onChange={(e) => setFKind(e.target.value as FixtureKind)}
                        className="mt-0.5 h-7 w-full rounded border border-[#3a3a44] bg-[#16161a] px-1.5 text-xs text-white"
                      >
                        {FIXTURE_PRESETS.map((fp) => (
                          <option key={fp.kind} value={fp.kind}>{fp.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-zinc-400">Zone</label>
                      <select
                        value={fZone}
                        onChange={(e) => setFZone(e.target.value)}
                        className="mt-0.5 h-7 w-full rounded border border-[#3a3a44] bg-[#16161a] px-1.5 text-xs text-white"
                      >
                        <option value="">Unassigned</option>
                        {zones.map((z) => (
                          <option key={z.id} value={z.id}>{z.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="submit" disabled={busyAction} className="h-7 flex-1 rounded bg-[#0d99ff] text-xs font-semibold text-white hover:brightness-110">
                      Save Fixture
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => props.onDuplicateFixture(selectedFixture)}
                      title="Duplicate"
                      className="flex h-7 w-7 items-center justify-center rounded border border-[#3a3a44] bg-[#2c2c32] text-zinc-200 hover:bg-[#383842]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => props.onDeleteFixture(selectedFixture.id)}
                    className="inline-flex h-7 w-full items-center justify-center gap-1 rounded border border-rose-500/35 bg-rose-500/10 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3 w-3" /> Delete Fixture
                  </button>
                </form>
              </>
            ) : (
              /* DOCUMENT / FLOOR SUMMARY */
              <>
                <div className="border-b border-[#383840] pb-2">
                  <h3 className="text-xs font-bold text-white">Artboard &amp; Summary</h3>
                  <p className="text-[11px] text-zinc-400">Select objects or drag a box on the canvas.</p>
                </div>

                <div>
                  <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">Backdrop</p>
                  <div className="grid grid-cols-4 gap-1">
                    {(['paper', 'blueprint', 'dark', 'checker'] as const).map((bp) => (
                      <button
                        key={bp}
                        type="button"
                        onClick={() => props.onSetBackdrop(bp)}
                        className={`h-7 rounded border text-[10px] font-semibold capitalize ${
                          backdrop === bp
                            ? 'border-[#0d99ff] bg-[#0d99ff]/20 text-[#5bb8ff]'
                            : 'border-[#3a3a44] bg-[#2c2c32] text-zinc-300 hover:bg-[#36363f]'
                        }`}
                      >
                        {bp}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 rounded-md border border-[#383840] bg-[#1e1e22] p-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-300">Grid Snap</span>
                    <div className="inline-flex rounded border border-[#3a3a44] bg-[#16161a] p-0.5 text-[10px] font-semibold">
                      {[0, 8, 16, 24].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => props.onSetSnapStep(st)}
                          className={`rounded px-1.5 py-0.5 ${snapStep === st ? 'bg-[#0d99ff] text-white' : 'text-zinc-400'}`}
                        >
                          {st === 0 ? 'Free' : st}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center justify-between text-[11px] text-zinc-300">
                    <span>Rulers &amp; Guides</span>
                    <input type="checkbox" checked={showRulers} onChange={props.onToggleRulers} className="h-3.5 w-3.5 accent-[#0d99ff]" />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between text-[11px] text-zinc-300">
                    <span>Smart Guides</span>
                    <input type="checkbox" checked={smartGuidesEnabled} onChange={props.onToggleSmartGuides} className="h-3.5 w-3.5 accent-[#0d99ff]" />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between text-[11px] text-zinc-300">
                    <span>Show Chairs</span>
                    <input type="checkbox" checked={showChairs} onChange={props.onToggleChairs} className="h-3.5 w-3.5 accent-[#0d99ff]" />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between text-[11px] text-zinc-300">
                    <span>Waiter Colors</span>
                    <input type="checkbox" checked={showWaiterColors} onChange={props.onToggleWaiterColors} className="h-3.5 w-3.5 accent-[#0d99ff]" />
                  </label>
                  {customGuidesCount > 0 && (
                    <button
                      type="button"
                      onClick={props.onClearGuides}
                      className="w-full rounded border border-[#00d8ff]/35 bg-[#00d8ff]/10 py-1 text-[10px] font-semibold text-[#67e8f9] hover:bg-[#00d8ff]/20"
                    >
                      Clear {customGuidesCount} Custom Guide{customGuidesCount > 1 ? 's' : ''}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div className="rounded-md border border-[#383840] bg-[#1e1e22] p-2">
                    <p className="text-[10px] text-zinc-400 uppercase">Tables</p>
                    <p className="font-mono text-base font-bold text-white tabular-nums">{visibleTables.length}</p>
                  </div>
                  <div className="rounded-md border border-[#383840] bg-[#1e1e22] p-2">
                    <p className="text-[10px] text-zinc-400 uppercase">Seats</p>
                    <p className="font-mono text-base font-bold text-white tabular-nums">{totalSeats}</p>
                  </div>
                  <div className="rounded-md border border-[#383840] bg-[#1e1e22] p-2">
                    <p className="text-[10px] text-zinc-400 uppercase">Assigned</p>
                    <p className="font-mono text-base font-bold text-emerald-400 tabular-nums">{assignedCount}/{visibleTables.length}</p>
                  </div>
                  <div className="rounded-md border border-[#383840] bg-[#1e1e22] p-2">
                    <p className="text-[10px] text-zinc-400 uppercase">Requests</p>
                    <p className="font-mono text-base font-bold text-amber-400 tabular-nums">{openRequestsCount}</p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={props.onExportPng}
                    className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded bg-[#0d99ff] text-xs font-semibold text-white hover:brightness-110"
                  >
                    <Download className="h-3.5 w-3.5" /> Export Floor Plan PNG
                  </button>
                  <button
                    type="button"
                    onClick={props.onPrintAll}
                    className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded border border-[#3e3e48] bg-[#2c2c32] text-xs font-semibold text-zinc-200 hover:bg-[#383842]"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print All QR Tents
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* LAYERS PANEL */}
        {activeTab === 'layers' && (
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2 left-2 h-3.5 w-3.5 text-zinc-500" />
              <input
                value={layerSearch}
                onChange={(e) => setLayerSearch(e.target.value)}
                placeholder="Filter layers..."
                className="h-7 w-full rounded border border-[#3a3a44] bg-[#16161a] pl-7 pr-2 text-[11px] text-white placeholder:text-zinc-500 focus:border-[#0d99ff] focus:outline-none"
              />
            </div>

            {/* Z-order bar */}
            <div className="grid grid-cols-4 gap-1">
              <button type="button" disabled={selection.length === 0} onClick={() => props.onReorderZ('front')} title="Bring to Front" className="flex h-6 items-center justify-center rounded border border-[#3a3a44] bg-[#2c2c32] text-zinc-200 hover:bg-[#383842] disabled:opacity-35">
                <ArrowUpToLine className="h-3 w-3" />
              </button>
              <button type="button" disabled={selection.length === 0} onClick={() => props.onReorderZ('forward')} title="Bring Forward (])" className="flex h-6 items-center justify-center rounded border border-[#3a3a44] bg-[#2c2c32] text-zinc-200 hover:bg-[#383842] disabled:opacity-35">
                <ArrowUp className="h-3 w-3" />
              </button>
              <button type="button" disabled={selection.length === 0} onClick={() => props.onReorderZ('backward')} title="Send Backward ([)" className="flex h-6 items-center justify-center rounded border border-[#3a3a44] bg-[#2c2c32] text-zinc-200 hover:bg-[#383842] disabled:opacity-35">
                <ArrowDown className="h-3 w-3" />
              </button>
              <button type="button" disabled={selection.length === 0} onClick={() => props.onReorderZ('back')} title="Send to Back" className="flex h-6 items-center justify-center rounded border border-[#3a3a44] bg-[#2c2c32] text-zinc-200 hover:bg-[#383842] disabled:opacity-35">
                <ArrowDownToLine className="h-3 w-3" />
              </button>
            </div>

            <div className="space-y-0.5">
              {orderedLayers.map((layer) => {
                const key = selectionKey(layer.item);
                const selected = selectedKeys.has(key);
                const wc = layer.waiterId ? getWaiterColor(layer.waiterId, staffMembers) : null;
                return (
                  <div
                    key={key}
                    onClick={(e) => props.onSelectFromLayer(layer.item, e.shiftKey || e.ctrlKey || e.metaKey)}
                    className={`group flex cursor-pointer items-center gap-1.5 rounded px-1.5 py-1.5 transition ${
                      selected
                        ? 'bg-[#0d99ff]/25 text-white ring-1 ring-[#0d99ff]/60'
                        : 'text-zinc-300 hover:bg-[#303038]'
                    } ${layer.hidden ? 'opacity-50' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        props.onToggleLayerHidden(layer.item);
                      }}
                      title={layer.hidden ? 'Show layer' : 'Hide layer'}
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-zinc-400 hover:bg-[#3f3f4a] hover:text-white"
                    >
                      {layer.hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        props.onToggleLayerLocked(layer.item);
                      }}
                      title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-[#3f3f4a] ${
                        layer.locked ? 'text-amber-400' : 'text-zinc-500 hover:text-white'
                      }`}
                    >
                      {layer.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                    </button>

                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[#18181c] text-zinc-300">
                      {layer.item.kind === 'table' ? (
                        layer.shape === 'round' ? (
                          <Circle className="h-3 w-3" />
                        ) : layer.shape === 'rectangle' ? (
                          <RectangleHorizontal className="h-3 w-3" />
                        ) : (
                          <Square className="h-3 w-3" />
                        )
                      ) : (
                        <span className="font-mono text-[8px] font-bold uppercase text-amber-300">
                          {(layer.fixtureKind || 'F').slice(0, 2)}
                        </span>
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-medium leading-tight">{layer.label}</p>
                      <p className="truncate text-[9px] capitalize leading-tight text-zinc-500">{layer.sub}</p>
                    </div>

                    {wc && (
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: wc.border }}
                        title="Assigned waiter"
                      />
                    )}
                  </div>
                );
              })}
              {orderedLayers.length === 0 && (
                <p className="py-6 text-center text-[11px] text-zinc-500">No layers match.</p>
              )}
            </div>

            {mode === 'edit' && (
              <div className="grid grid-cols-2 gap-1.5 border-t border-[#383840] pt-2">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={props.onQuickAddTable}
                  className="inline-flex h-7 items-center justify-center gap-1 rounded border border-[#3a3a44] bg-[#2c2c32] text-[11px] font-semibold text-zinc-200 hover:bg-[#383842] disabled:opacity-50"
                >
                  <Plus className="h-3 w-3" /> Table
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={props.onQuickAddFixture}
                  className="inline-flex h-7 items-center justify-center gap-1 rounded border border-[#3a3a44] bg-[#2c2c32] text-[11px] font-semibold text-zinc-200 hover:bg-[#383842] disabled:opacity-50"
                >
                  <Plus className="h-3 w-3" /> Fixture
                </button>
              </div>
            )}
          </div>
        )}

        {/* HISTORY TIMELINE */}
        {activeTab === 'history' && (
          <div className="space-y-1">
            <p className="mb-2 text-[10px] text-zinc-400">
              Click any state to jump instantly ({history.length} state{history.length === 1 ? '' : 's'}).
            </p>
            {history.map((entry, idx) => {
              const isCurrent = idx === historyIndex;
              const isFuture = idx > historyIndex;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => props.onJumpHistory(idx)}
                  className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left transition ${
                    isCurrent
                      ? 'bg-[#0d99ff] font-semibold text-white'
                      : isFuture
                      ? 'text-zinc-500 hover:bg-[#2f2f38] hover:text-zinc-300'
                      : 'text-zinc-200 hover:bg-[#303038]'
                  }`}
                >
                  <span className="truncate text-[11px]">{entry.label}</span>
                  <span className={`ml-2 shrink-0 font-mono text-[9px] tabular-nums ${isCurrent ? 'text-white/80' : 'text-zinc-500'}`}>
                    {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* STAFF PANEL */}
        {activeTab === 'staff' && (
          <div className="space-y-2">
            {highlightWaiterId && (
              <button
                type="button"
                onClick={() => props.onHighlightWaiter(null)}
                className="text-[11px] font-semibold text-[#5bb8ff] hover:underline"
              >
                Clear highlight
              </button>
            )}
            {staffMembers.map((st) => {
              const c = getWaiterColor(st.user_id, staffMembers);
              const stats = waiterStats.get(st.user_id) ?? { tables: 0, seats: 0 };
              const highlighted = highlightWaiterId === st.user_id;
              const painting = paintWaiterId === st.user_id;
              return (
                <div
                  key={st.user_id}
                  className={`rounded-md border p-2 transition ${
                    highlighted
                      ? 'border-[#0d99ff] bg-[#0d99ff]/15'
                      : 'border-[#383840] bg-[#1e1e22] hover:border-[#4b4b58]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => props.onHighlightWaiter(highlighted ? null : st.user_id)}
                    className="flex w-full items-center justify-between text-left"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold"
                        style={{ backgroundColor: c.bg, color: c.text, border: `1px solid ${c.border}` }}
                      >
                        {getInitials(st.full_name, st.email)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[11px] font-semibold text-white">
                          {st.full_name || st.email.split('@')[0]}
                        </span>
                        <span className="block text-[10px] capitalize text-zinc-400">{st.role_code}</span>
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-zinc-300 tabular-nums">
                      {stats.tables}t · {stats.seats}p
                    </span>
                  </button>

                  {mode === 'edit' && (
                    <div className="mt-1.5 flex gap-1">
                      <button
                        type="button"
                        onClick={() => props.onActivateWaiterPaint(st.user_id)}
                        className={`inline-flex h-6 flex-1 items-center justify-center gap-1 rounded text-[10px] font-semibold transition ${
                          painting
                            ? 'bg-[#0d99ff] text-white'
                            : 'border border-[#3a3a44] bg-[#2c2c32] text-zinc-200 hover:bg-[#383842]'
                        }`}
                      >
                        <Pipette className="h-2.5 w-2.5" /> {painting ? 'Painting...' : 'Paint (I)'}
                      </button>
                      {selectedTablesCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            if (selection.length === 1 && selection[0].kind === 'table') {
                              setTWaiter(st.user_id);
                              props.onBatchAssignWaiter(st.user_id);
                            } else {
                              props.onBatchAssignWaiter(st.user_id);
                            }
                          }}
                          className="h-6 rounded border border-[#3a3a44] bg-[#2c2c32] px-2 text-[10px] font-semibold text-[#5bb8ff] hover:bg-[#383842]"
                        >
                          Assign ({selectedTablesCount})
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {staffMembers.length === 0 && (
              <p className="py-6 text-center text-[11px] text-zinc-500">No active staff members.</p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
