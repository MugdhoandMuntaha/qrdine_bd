'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { QrCode, RefreshCw, Bell, CheckCircle2, Lock, Loader2, ExternalLink, Printer, LayoutGrid, List, Pencil, Trash2, Search, Plus } from 'lucide-react';
import { StatusBadge, orderStatusTone } from '../Badge';
import { Modal } from '../Modal';
import { APP_URLS } from '../urls';
import { printHtmlDocument } from '../printHtml';
import { useLiveSync } from '../useLiveSync';
import {
  FloorPlanEditor,
  type FloorZone,
  type FloorTable,
  type FloorFixture,
  type StaffMember,
} from './FloorPlanEditor';

function fmt(poisha: number | string) {
  return '৳' + (Number(poisha) / 100).toLocaleString('en-BD', { minimumFractionDigits: 0 });
}

interface TableRow extends FloorTable {}

interface ServiceReq {
  id: string;
  request_type: string;
  note: string | null;
  table_number: string | null;
  created_at: string;
}

export function TablesQrPanel() {
  const [viewMode, setViewMode] = useState<'floor' | 'list'>('floor');
  const [zones, setZones] = useState<FloorZone[]>([]);
  const [tables, setTables] = useState<TableRow[]>([]);
  const [fixtures, setFixtures] = useState<FloorFixture[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [counterQrs, setCounterQrs] = useState<Array<{ id: string; label: string; opaque_code: string; qr_type: string }>>([]);
  const [requests, setRequests] = useState<ServiceReq[]>([]);
  const [qrPreviews, setQrPreviews] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  // Create table form
  const [tableNumber, setTableNumber] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [seatsCount, setSeatsCount] = useState('4');
  const [newShape, setNewShape] = useState<'round' | 'square' | 'rectangle'>('square');
  const [newZoneId, setNewZoneId] = useState('');
  const [newWaiterId, setNewWaiterId] = useState('');

  // List filter & CRUD state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterZoneId, setFilterZoneId] = useState('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmRegenId, setConfirmRegenId] = useState<string | null>(null);
  const [editingTable, setEditingTable] = useState<TableRow | null>(null);
  const [editNum, setEditNum] = useState('');
  const [editName, setEditName] = useState('');
  const [editSeats, setEditSeats] = useState('4');
  const [editShape, setEditShape] = useState<'round' | 'square' | 'rectangle'>('square');
  const [editZoneId, setEditZoneId] = useState('');
  const [editWaiterId, setEditWaiterId] = useState('');
  const [editStatus, setEditStatus] = useState('available');
  const [editSaving, setEditSaving] = useState(false);

  // Counter QR form
  const [cqLabel, setCqLabel] = useState('');
  const [cqType, setCqType] = useState<'counter' | 'menu_only'>('counter');

  // Public/LAN base URL encoded inside generated & printed table QR codes
  const [qrBaseUrl, setQrBaseUrl] = useState<string>(() => APP_URLS.customerQrOrigin);
  const [qrBaseMounted, setQrBaseMounted] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('qrdine_qr_base_url');
      const trimmed = saved?.trim() || '';
      const isStalePortalOrigin =
        /qrdine-(admin|staff|kitchen|super-admin)\.vercel\.app/i.test(trimmed);
      if (trimmed && !isStalePortalOrigin) {
        setQrBaseUrl(trimmed);
      } else {
        if (isStalePortalOrigin) localStorage.removeItem('qrdine_qr_base_url');
        setQrBaseUrl(APP_URLS.customerQrOrigin);
      }
    } catch {
      setQrBaseUrl(APP_URLS.customerQrOrigin);
    }
    setQrBaseMounted(true);
  }, []);

  const normalizedQrBase = (qrBaseUrl.trim() || APP_URLS.customerQrOrigin).replace(/\/+$/, '');

  const handleQrBaseChange = (val: string) => {
    setQrBaseUrl(val);
    try {
      const trimmed = val.trim();
      if (trimmed) localStorage.setItem('qrdine_qr_base_url', trimmed);
      else localStorage.removeItem('qrdine_qr_base_url');
    } catch {
      // ignore storage errors
    }
  };

  const resetQrBase = () => {
    const def = APP_URLS.customerQrOrigin;
    setQrBaseUrl(def);
    try {
      localStorage.removeItem('qrdine_qr_base_url');
    } catch {
      // ignore storage errors
    }
  };

  const ensureQrPreviews = useCallback(async (codes: string[]) => {
    const missing = codes.filter(Boolean);
    if (missing.length === 0) return;
    const entries = await Promise.all(
      missing.map(async (code) => {
        const dataUrl = await QRCode.toDataURL(`${normalizedQrBase}/q/${code}`, { width: 220, margin: 1 });
        return [code, dataUrl] as const;
      })
    );
    setQrPreviews((prev) => {
      const next = { ...prev };
      for (const [code, dataUrl] of entries) next[code] = dataUrl;
      return next;
    });
  }, [normalizedQrBase]);

  // Regenerate all QR previews whenever the base URL changes
  useEffect(() => {
    if (!qrBaseMounted) return;
    const codes = [
      ...tables.map((t) => t.opaque_code).filter(Boolean),
      ...counterQrs.map((cq) => cq.opaque_code).filter(Boolean),
    ] as string[];
    if (codes.length > 0) {
      void ensureQrPreviews(codes);
    }
  }, [qrBaseMounted, normalizedQrBase, tables, counterQrs, ensureQrPreviews]);

  const load = useCallback(async () => {
    const res = await fetch('/api/restaurant/tables', { cache: 'no-store' });
    if (res.ok) {
      const d = await res.json();
      setZones(d.zones || []);
      setTables(d.tables || []);
      setFixtures(d.fixtures || []);
      setStaffMembers(d.staffMembers || []);
      setCounterQrs(d.counterQrs || []);
      setRequests(d.serviceRequests || []);

      const codes = [
        ...(d.tables || []).map((t: TableRow) => t.opaque_code).filter(Boolean),
        ...(d.counterQrs || []).map((cq: { opaque_code: string }) => cq.opaque_code).filter(Boolean),
      ] as string[];
      void ensureQrPreviews(codes);
    }
    setLoading(false);
  }, [ensureQrPreviews]);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  useLiveSync({
    onSync: load,
    intervalMs: 4000,
    sseUrl: '/api/realtime/staff',
    sseEvent: 'staff_event',
  });

  async function createTable(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    const res = await fetch('/api/restaurant/tables', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_table',
        tableNumber,
        displayName,
        seatsCount: Number(seatsCount) || 4,
        shape: newShape,
        zoneId: newZoneId || null,
        assignedWaiterUserId: newWaiterId || null,
      }),
    });
    const d = await res.json();
    if (!res.ok) setErr(d.error || 'Could not create table');
    else {
      setTableNumber('');
      setDisplayName('');
      setSeatsCount('4');
      setNewShape('square');
      setNewZoneId('');
      setNewWaiterId('');
      load();
    }
  }

  function openEditTable(t: TableRow) {
    setEditingTable(t);
    setEditNum(t.table_number);
    setEditName(t.display_name);
    setEditSeats(String(t.seats_count));
    setEditShape(t.shape);
    setEditZoneId(t.zone_id || '');
    setEditWaiterId(t.assigned_waiter_user_id || '');
    setEditStatus(t.status);
  }

  async function saveEditedTable(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTable) return;
    setErr('');
    setEditSaving(true);
    try {
      const res = await fetch('/api/restaurant/tables', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_table_details',
          tableId: editingTable.id,
          tableNumber: editNum.trim(),
          displayName: editName.trim(),
          seatsCount: Math.max(1, Math.min(30, Number(editSeats) || 4)),
          shape: editShape,
          zoneId: editZoneId || null,
          assignedWaiterUserId: editWaiterId || null,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(d.error || 'Could not update table');
        return;
      }
      if (editStatus !== editingTable.status) {
        await fetch('/api/restaurant/tables', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'update_status', tableId: editingTable.id, status: editStatus }),
        });
      }
      setEditingTable(null);
      load();
    } finally {
      setEditSaving(false);
    }
  }

  async function deleteTable(tableId: string) {
    setErr('');
    const res = await fetch('/api/restaurant/tables', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_table', tableId }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(d.error || 'Could not remove table');
      return;
    }
    setConfirmDeleteId(null);
    load();
  }

  async function createCounterQr(e: React.FormEvent) {
    e.preventDefault();
    if (!cqLabel.trim()) return;
    setErr('');
    const res = await fetch('/api/restaurant/tables', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create_counter_qr', label: cqLabel.trim(), qrType: cqType }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(d.error || 'Could not create QR code');
      return;
    }
    setCqLabel('');
    load();
  }

  async function deleteCounterQr(qrId: string) {
    setErr('');
    const res = await fetch('/api/restaurant/tables', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_counter_qr', qrId }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setErr(d.error || 'Could not remove QR code');
      return;
    }
    load();
  }

  async function regenerateQr(tableId: string) {
    await fetch('/api/restaurant/tables', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'regenerate_qr', tableId, reason: 'Rotated from admin panel' }),
    });
    setConfirmRegenId(null);
    load();
  }

  const normSearch = searchQuery.trim().toLowerCase();
  const filteredTables = tables.filter((t) => {
    if (filterZoneId !== 'all' && (t.zone_id || 'unassigned') !== filterZoneId) return false;
    if (
      normSearch &&
      !t.table_number.toLowerCase().includes(normSearch) &&
      !t.display_name.toLowerCase().includes(normSearch) &&
      !(t.waiter_name || '').toLowerCase().includes(normSearch)
    ) {
      return false;
    }
    return true;
  });

  async function resolveRequest(serviceRequestId: string) {
    await fetch('/api/restaurant/tables', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'resolve_service_request', serviceRequestId }),
    });
    load();
  }

  async function printAllQrs() {
    setErr('');
    const targets: Array<{ title: string; subtitle: string; code: string }> = [];
    for (const t of tables) {
      if (t.opaque_code) {
        targets.push({
          title: `Table ${t.table_number}`,
          subtitle: `${t.display_name} · ${t.seats_count} seats`,
          code: t.opaque_code,
        });
      }
    }
    for (const cq of counterQrs) {
      if (cq.opaque_code) {
        targets.push({
          title: cq.label,
          subtitle: `${cq.qr_type.toUpperCase()} QR`,
          code: cq.opaque_code,
        });
      }
    }
    if (targets.length === 0) {
      setErr('No active table or counter QR codes found. Add a table or counter QR first.');
      return;
    }

    const generated: Record<string, string> = {};
    const cards: Array<{ title: string; subtitle: string; code: string; img: string }> = [];
    try {
      for (const item of targets) {
        let img = qrPreviews[item.code];
        if (!img) {
          img = await QRCode.toDataURL(`${normalizedQrBase}/q/${item.code}`, {
            width: 240,
            margin: 1,
          });
          generated[item.code] = img;
        }
        cards.push({ ...item, img });
      }
      if (Object.keys(generated).length > 0) {
        setQrPreviews((prev) => ({ ...prev, ...generated }));
      }
    } catch {
      setErr('Failed to generate QR codes for printing. Please try again.');
      return;
    }

    const escapeHtml = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const html = `<!DOCTYPE html>
<html><head><title>QR Dine — Printable Table QR Cards</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 24px; color: #18181b; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
  .card { border: 1.5px solid #e4e4e7; border-radius: 14px; padding: 18px; text-align: center; break-inside: avoid; }
  .brand { font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #c2410c; }
  h2 { margin: 6px 0 2px; font-size: 18px; }
  .sub { font-size: 12px; color: #52525b; margin-bottom: 12px; }
  img { width: 170px; height: 170px; display: block; margin: 0 auto 10px; }
  .cta { font-size: 12px; font-weight: 600; color: #18181b; }
  .code { font-family: monospace; font-size: 10px; color: #71717a; margin-top: 4px; word-break: break-all; }
  @media print { body { margin: 10px; } }
</style></head>
<body>
  <div class="grid">
    ${cards
      .map(
        (c) => `<div class="card">
          <div class="brand">QR Dine · Scan to Order</div>
          <h2>${escapeHtml(c.title)}</h2>
          <div class="sub">${escapeHtml(c.subtitle)}</div>
          <img src="${c.img}" alt="${escapeHtml(c.title)}" />
          <div class="cta">Scan with phone camera to view menu &amp; order</div>
          <div class="code">${escapeHtml(`${normalizedQrBase}/q/${c.code}`)}</div>
        </div>`
      )
      .join('')}
  </div>
</body></html>`;

    await printHtmlDocument(html);
  }

  if (loading) return <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-text)]" />;

  return (
    <div className="space-y-6">
      {err && <div className="rounded-xl border border-[var(--badge-danger-border)] bg-[var(--badge-danger-bg)] px-4 py-2.5 text-sm text-[var(--badge-danger-text)]">{err}</div>}

      {requests.length > 0 && (
        <div className="rounded-2xl border border-[var(--badge-warning-border)] bg-[var(--badge-warning-bg)] p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-900">
            <Bell className="h-4 w-4" />
            Open Guest Service Requests ({requests.length})
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {requests.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-xl bg-[var(--bg-cell)] p-3 shadow-xs">
                <div>
                  <p className="text-sm font-semibold text-[var(--label)]">
                    Table {r.table_number || '—'} · {r.request_type.replace('_', ' ')}
                  </p>
                  {r.note && <p className="text-xs text-[var(--label-2)]">{r.note}</p>}
                </div>
                <button
                  onClick={() => resolveRequest(r.id)}
                  className="rounded-lg bg-[var(--accent-fill)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fill-text)]"
                >
                  Resolve
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* QR Link Base URL (so native phone camera apps open a reachable address) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)] px-4 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold text-[var(--label)]">QR Link Base URL</p>
          <p className="text-[12px] text-[var(--label-2)]">
            Phones scanning with their native Camera app open this URL + <span className="font-mono">/q/&lt;code&gt;</span>.
          </p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <input
            type="url"
            value={qrBaseUrl}
            onChange={(e) => handleQrBaseChange(e.target.value)}
            placeholder={APP_URLS.customerQrOrigin}
            aria-label="QR Link Base URL"
            className="apple-field !min-h-[34px] w-full font-mono !text-[12px] sm:w-[260px]"
          />
          {qrBaseUrl !== APP_URLS.customerQrOrigin && (
            <button
              type="button"
              onClick={resetQrBase}
              className="apple-btn-secondary !min-h-[34px] shrink-0 !px-2.5 !text-[12px]"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* View Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('floor')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition ${
              viewMode === 'floor' ? 'bg-[var(--accent-fill)] text-[var(--accent-fill-text)]' : 'text-[var(--label-2)] hover:text-[var(--label)]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Visual Floor Plan
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition ${
              viewMode === 'list' ? 'bg-[var(--accent-fill)] text-[var(--accent-fill-text)]' : 'text-[var(--label-2)] hover:text-[var(--label)]'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Table List &amp; Counter QRs
          </button>
        </div>
        <button
          type="button"
          onClick={printAllQrs}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-3 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
        >
          <Printer className="h-3.5 w-3.5" />
          Print All QR Cards
        </button>
      </div>

      {viewMode === 'floor' ? (
        <FloorPlanEditor
          zones={zones}
          tables={tables}
          fixtures={fixtures}
          staffMembers={staffMembers}
          qrPreviews={qrPreviews}
          openRequestsCount={requests.length}
          setZones={setZones}
          setTables={setTables}
          setFixtures={setFixtures}
          onEnsureQrPreview={(code) => void ensureQrPreviews([code])}
          onReload={load}
          onPrintAll={printAllQrs}
        />
      ) : (
        <>
      <form onSubmit={createTable} className="grid gap-3 rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)] p-5 sm:grid-cols-2 lg:grid-cols-7">
        <div>
          <label className="block text-xs font-medium text-[var(--label-2)]">Table #</label>
          <input
            required
            placeholder="T7"
            value={tableNumber}
            onChange={(e) => setTableNumber(e.target.value)}
            className="mt-1 h-10 w-full rounded-xl border border-[var(--separator)] px-3 font-mono text-sm"
          />
        </div>
        <div className="lg:col-span-2">
          <label className="block text-xs font-medium text-[var(--label-2)]">Display Name</label>
          <input
            required
            placeholder="Window Booth"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="mt-1 h-10 w-full rounded-xl border border-[var(--separator)] px-3 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--label-2)]">Seats</label>
          <input
            type="number"
            min="1"
            max="30"
            value={seatsCount}
            onChange={(e) => setSeatsCount(e.target.value)}
            className="mt-1 h-10 w-full rounded-xl border border-[var(--separator)] px-3 text-sm tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--label-2)]">Shape</label>
          <select
            value={newShape}
            onChange={(e) => setNewShape(e.target.value as 'round' | 'square' | 'rectangle')}
            className="mt-1 h-10 w-full rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-xs"
          >
            <option value="square">Square</option>
            <option value="round">Round</option>
            <option value="rectangle">Rectangle</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--label-2)]">Zone</label>
          <select
            value={newZoneId}
            onChange={(e) => setNewZoneId(e.target.value)}
            className="mt-1 h-10 w-full rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-xs"
          >
            <option value="">Unassigned</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>{z.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--label-2)]">Waiter</label>
          <select
            value={newWaiterId}
            onChange={(e) => setNewWaiterId(e.target.value)}
            className="mt-1 h-10 w-full rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-xs"
          >
            <option value="">Unassigned</option>
            {staffMembers.map((st) => (
              <option key={st.user_id} value={st.user_id}>{st.full_name || st.email}</option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-7">
          <button
            type="submit"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-fill)] px-4 text-xs font-semibold text-[var(--accent-fill-text)] hover:brightness-105"
          >
            <Plus className="h-4 w-4" />
            Add Table + QR
          </button>
          <button
            type="button"
            onClick={printAllQrs}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] px-4 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
          >
            <Printer className="h-4 w-4" />
            Print QR Cards
          </button>
        </div>
      </form>

      {/* Search & Zone Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--label-2)] tabular-nums">
          Showing {filteredTables.length} of {tables.length} tables
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--label-3)]" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search table or waiter..."
              className="h-9 w-52 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] pl-8 pr-3 text-xs focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <select
            value={filterZoneId}
            onChange={(e) => setFilterZoneId(e.target.value)}
            aria-label="Filter by zone"
            className="h-9 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-xs font-medium text-[var(--label)]"
          >
            <option value="all">All Zones</option>
            <option value="unassigned">Unassigned</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>{z.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredTables.map((t) => {
          const zoneName = zones.find((z) => z.id === t.zone_id)?.name;
          return (
          <div key={t.id} className="flex flex-col justify-between rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)] p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-base font-bold text-[var(--label)]">
                  {t.table_number} · {t.display_name}
                </p>
                <p className="mt-0.5 text-xs text-[var(--label-2)]">
                  {t.seats_count} seats · <span className="capitalize">{t.shape}</span> · QR v{t.token_version ?? 1}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {zoneName && (
                    <span className="rounded bg-[var(--fill-2)] px-1.5 py-0.5 text-[12px] font-medium text-[var(--label)]">
                      {zoneName}
                    </span>
                  )}
                  {t.waiter_name || t.waiter_email ? (
                    <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[12px] font-medium text-[var(--accent-text)]">
                      Waiter: {t.waiter_name || t.waiter_email}
                    </span>
                  ) : (
                    <span className="rounded bg-[var(--fill-2)]/55 px-1.5 py-0.5 text-[12px] text-[var(--label-3)]">
                      No waiter
                    </span>
                  )}
                </div>
              </div>
              <StatusBadge tone={orderStatusTone(t.status)}>{t.status.replace('_', ' ')}</StatusBadge>
            </div>

            {t.opaque_code && (
              <div className="my-4 flex items-center gap-3 rounded-xl border border-[var(--separator)] bg-[var(--fill-2)]/55 p-3">
                {qrPreviews[t.opaque_code] ? (
                  <img src={qrPreviews[t.opaque_code]} alt={`QR ${t.table_number}`} className="h-20 w-20 rounded-lg bg-[var(--bg-cell)] p-1" />
                ) : (
                  <QrCode className="h-16 w-16 text-[var(--label-3)]" />
                )}
                <div className="min-w-0 flex-1 text-xs">
                  <p className="truncate font-mono font-semibold text-[var(--label)]">{t.opaque_code}</p>
                  <a
                    href={`${normalizedQrBase}/q/${t.opaque_code}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 font-medium text-[var(--accent-text)] hover:underline"
                  >
                    Open QR Link
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {confirmDeleteId === t.id ? (
                <div className="flex items-center gap-2 rounded-xl border border-[var(--badge-danger-border)] bg-[var(--badge-danger-bg)] p-2">
                  <button
                    type="button"
                    onClick={() => void deleteTable(t.id)}
                    className="h-8 flex-1 rounded-lg bg-rose-700 text-xs font-semibold text-white hover:bg-rose-800"
                  >
                    Confirm Remove
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="h-8 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-3 text-xs font-semibold text-[var(--label)]"
                  >
                    Cancel
                  </button>
                </div>
              ) : confirmRegenId === t.id ? (
                <div className="flex items-center gap-2 rounded-xl border border-[var(--badge-warning-border)] bg-[var(--badge-warning-bg)] p-2">
                  <button
                    type="button"
                    onClick={() => void regenerateQr(t.id)}
                    className="h-8 flex-1 rounded-lg bg-amber-700 text-xs font-semibold text-white hover:bg-amber-800"
                  >
                    Confirm Rotate QR
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRegenId(null)}
                    className="h-8 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-3 text-xs font-semibold text-[var(--label)]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditTable(t)}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRegenId(t.id)}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Rotate QR
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(t.id)}
                    aria-label={`Remove table ${t.table_number}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--badge-danger-border)] bg-[var(--badge-danger-bg)] text-[var(--badge-danger-text)] hover:brightness-95"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
          );
        })}
        {filteredTables.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed border-[var(--separator)] bg-[var(--bg-cell)] p-10 text-center text-xs text-[var(--label-3)]">
            No tables match your filter.
          </div>
        )}
      </div>

      {/* Counter / Menu-Only QR CRUD */}
      <div className="rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)] p-5">
        <h3 className="text-sm font-bold text-[var(--label)]">Counter / Menu-Only QR Codes</h3>
        <form onSubmit={createCounterQr} className="mt-3 flex flex-wrap items-center gap-2">
          <input
            required
            placeholder="Label (e.g. Takeaway Counter 1)"
            value={cqLabel}
            onChange={(e) => setCqLabel(e.target.value)}
            className="h-9 min-w-[200px] flex-1 rounded-lg border border-[var(--separator)] px-3 text-xs"
          />
          <select
            value={cqType}
            onChange={(e) => setCqType(e.target.value as 'counter' | 'menu_only')}
            className="h-9 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-xs"
          >
            <option value="counter">Counter Order QR</option>
            <option value="menu_only">Menu Only QR</option>
          </select>
          <button
            type="submit"
            className="inline-flex h-9 items-center gap-1 rounded-lg bg-[var(--accent-fill)] px-3 text-xs font-semibold text-[var(--accent-fill-text)] hover:bg-zinc-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Add QR
          </button>
        </form>
        {counterQrs.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {counterQrs.map((cq) => (
              <div
                key={cq.id}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--separator)] bg-[var(--fill-2)]/55 px-3 py-1.5 text-xs font-semibold text-[var(--label)]"
              >
                <a
                  href={`${normalizedQrBase}/q/${cq.opaque_code}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-[var(--accent-text)]"
                >
                  <QrCode className="h-4 w-4 text-[var(--accent-text)]" />
                  {cq.label} ({cq.qr_type})
                </a>
                <button
                  type="button"
                  onClick={() => void deleteCounterQr(cq.id)}
                  aria-label={`Remove ${cq.label}`}
                  className="ml-1 rounded p-0.5 text-[var(--label-3)] hover:bg-[var(--badge-danger-bg)] hover:text-[var(--badge-danger-text)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Table Modal */}
      <Modal
        open={editingTable !== null}
        onClose={() => setEditingTable(null)}
        title={`Edit Table ${editingTable?.table_number ?? ''}`}
        subtitle={editingTable?.display_name}
      >
        <form onSubmit={saveEditedTable} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Table #</label>
              <input
                required
                value={editNum}
                onChange={(e) => setEditNum(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[var(--separator)] px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Seats</label>
              <input
                type="number"
                min="1"
                max="30"
                required
                value={editSeats}
                onChange={(e) => setEditSeats(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[var(--separator)] px-3 font-mono text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--label-2)]">Display Name</label>
            <input
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-[var(--separator)] px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Shape</label>
              <select
                value={editShape}
                onChange={(e) => setEditShape(e.target.value as 'round' | 'square' | 'rectangle')}
                className="mt-1 h-10 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-3 text-sm"
              >
                <option value="round">Round</option>
                <option value="square">Square</option>
                <option value="rectangle">Rectangle</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Zone</label>
              <select
                value={editZoneId}
                onChange={(e) => setEditZoneId(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-3 text-sm"
              >
                <option value="">Unassigned</option>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>{z.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Assigned Waiter</label>
              <select
                value={editWaiterId}
                onChange={(e) => setEditWaiterId(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-3 text-sm"
              >
                <option value="">Unassigned</option>
                {staffMembers.map((st) => (
                  <option key={st.user_id} value={st.user_id}>
                    {(st.full_name || st.email)} ({st.role_code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Status</label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-3 text-sm"
              >
                <option value="available">Available</option>
                <option value="occupied">Occupied</option>
                <option value="ordering">Ordering</option>
                <option value="needs_service">Needs Service</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--separator)] pt-4">
            <button
              type="button"
              onClick={() => setEditingTable(null)}
              className="h-9 rounded-lg border border-[var(--separator)] px-4 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editSaving}
              className="h-9 rounded-lg bg-[var(--accent-fill)] px-4 text-xs font-semibold text-[var(--accent-fill-text)] hover:brightness-105 disabled:opacity-60"
            >
              {editSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
        </>
      )}
    </div>
  );
}

interface PaymentRow {
  id: string;
  order_id: string;
  token_number: string;
  method: string;
  status: string;
  amount_poisha: number | string;
  refunded_amount_poisha: number | string;
  customer_name: string | null;
}

interface RefundRow {
  id: string;
  token_number: string;
  amount_poisha: number | string;
  reason: string;
  status: string;
}

interface ClosingRow {
  id: string;
  business_date: string;
  expected_cash_poisha: number | string;
  counted_cash_poisha: number | string;
  variance_poisha: number | string;
  net_sales_poisha: number | string;
}

export function PaymentsClosingPanel() {
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [refunds, setRefunds] = useState<RefundRow[]>([]);
  const [closings, setClosings] = useState<ClosingRow[]>([]);
  const [summary, setSummary] = useState<{
    cashSalesPoisha: number;
    onlineSalesPoisha: number;
    refundsPoisha: number;
    grossSalesPoisha: number;
  } | null>(null);
  const [businessDate, setBusinessDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const [openingCashBdt, setOpeningCashBdt] = useState('2000');
  const [countedCashBdt, setCountedCashBdt] = useState('2000');
  const [varianceReason, setVarianceReason] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/restaurant/payments', { cache: 'no-store' });
    if (res.ok) {
      const d = await res.json();
      setPayments(d.payments || []);
      setRefunds(d.refunds || []);
      setClosings(d.closings || []);
      setSummary(d.todaySummary);
      setBusinessDate(d.businessDate || '');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  useLiveSync({
    onSync: load,
    intervalMs: 5000,
    sseUrl: '/api/realtime/staff',
    sseEvent: 'staff_event',
  });

  async function verifyCash(orderId: string, amountPoisha: number) {
    setErr('');
    setMsg('');
    const res = await fetch('/api/restaurant/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'verify_cash',
        orderId,
        receivedAmountPoisha: amountPoisha,
      }),
    });
    const d = await res.json();
    if (!res.ok) setErr(d.error || 'Cash verification failed');
    else {
      setMsg('Cash payment verified and posted to ledger.');
      load();
    }
  }

  async function requestRefund(orderId: string, maxAmountPoisha: number) {
    const reason = window.prompt('Refund reason:');
    if (!reason) return;
    setErr('');
    const res = await fetch('/api/restaurant/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'request_refund',
        orderId,
        amountPoisha: maxAmountPoisha,
        refundType: 'full',
        reason,
        idempotencyKey: `rf-${orderId}-${Date.now()}`,
      }),
    });
    const d = await res.json();
    if (!res.ok) setErr(d.error || 'Refund request failed');
    else {
      setMsg('Refund request submitted.');
      load();
    }
  }

  async function decideRefund(refundId: string, decision: 'approve' | 'reject') {
    setErr('');
    const res = await fetch('/api/restaurant/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'approve_refund', refundId, decision }),
    });
    const d = await res.json();
    if (!res.ok) setErr(d.error || 'Refund action failed');
    else load();
  }

  function printReceipt(p: PaymentRow) {
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const html = `<!DOCTYPE html>
<html><head><title>Receipt #${esc(p.token_number)}</title>
<style>
  body { font-family: ui-monospace, monospace; max-width: 300px; margin: 20px auto; color: #111; font-size: 13px; }
  h2 { margin: 0 0 4px; text-align: center; font-size: 16px; }
  .center { text-align: center; color: #555; font-size: 11px; margin-bottom: 12px; }
  .line { border-top: 1px dashed #999; margin: 10px 0; }
  .row { display: flex; justify-content: space-between; margin: 4px 0; }
  .total { font-weight: 700; font-size: 15px; }
</style></head>
<body>
  <h2>QR Dine Receipt</h2>
  <div class="center">Business Day ${esc(businessDate || new Date().toISOString().slice(0, 10))}</div>
  <div class="line"></div>
  <div class="row"><span>Token</span><strong>#${esc(p.token_number)}</strong></div>
  <div class="row"><span>Customer</span><span>${esc(p.customer_name || 'Walk-in / Guest')}</span></div>
  <div class="row"><span>Method</span><span>${esc(p.method.toUpperCase())}</span></div>
  <div class="row"><span>Payment Status</span><span>${esc(p.status.toUpperCase())}</span></div>
  <div class="line"></div>
  <div class="row total"><span>Total Paid</span><span>${esc(fmt(p.amount_poisha))}</span></div>
  ${Number(p.refunded_amount_poisha) > 0 ? `<div class="row"><span>Refunded</span><span>-${esc(fmt(p.refunded_amount_poisha))}</span></div>` : ''}
  <div class="line"></div>
  <div class="center">Thank you for dining with us!</div>
</body></html>`;
    void printHtmlDocument(html);
  }

  async function submitClosing(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    setMsg('');
    const res = await fetch('/api/restaurant/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'daily_closing',
        openingCashPoisha: Math.round(Number(openingCashBdt) * 100),
        countedCashPoisha: Math.round(Number(countedCashBdt) * 100),
        varianceReason: varianceReason.trim() || undefined,
      }),
    });
    const d = await res.json();
    if (!res.ok) setErr(d.error || 'Daily closing failed');
    else {
      setMsg(`Locked daily closing for ${businessDate}.`);
      load();
    }
  }

  if (loading) return <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-text)]" />;

  return (
    <div className="space-y-6">
      {err && <div className="rounded-xl border border-[var(--badge-danger-border)] bg-[var(--badge-danger-bg)] px-4 py-2.5 text-sm text-[var(--badge-danger-text)]">{err}</div>}
      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">{msg}</div>}

      {summary && (
        <div className="grid gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)] p-4">
            <p className="text-xs text-[var(--label-2)]">Today Gross ({businessDate})</p>
            <p className="mt-1 font-mono text-xl font-bold">{fmt(summary.grossSalesPoisha)}</p>
          </div>
          <div className="rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)] p-4">
            <p className="text-xs text-[var(--label-2)]">Cash Verified</p>
            <p className="mt-1 font-mono text-xl font-bold">{fmt(summary.cashSalesPoisha)}</p>
          </div>
          <div className="rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)] p-4">
            <p className="text-xs text-[var(--label-2)]">Online Sales</p>
            <p className="mt-1 font-mono text-xl font-bold">{fmt(summary.onlineSalesPoisha)}</p>
          </div>
          <div className="rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)] p-4">
            <p className="text-xs text-[var(--label-2)]">Refunds</p>
            <p className="mt-1 font-mono text-xl font-bold text-[var(--badge-danger-text)]">{fmt(summary.refundsPoisha)}</p>
          </div>
        </div>
      )}

      {/* Payments Table */}
      <div className="overflow-hidden rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)]">
        <div className="border-b border-[var(--separator)] px-4 py-3 text-sm font-bold text-[var(--label)]">
          Payments & Cash Drawer Queue
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[var(--fill-2)]/55 text-xs font-semibold uppercase text-[var(--label-2)]">
              <tr>
                <th className="px-4 py-2.5">Token</th>
                <th className="px-4 py-2.5">Method</th>
                <th className="px-4 py-2.5">Amount</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--separator)]">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-mono font-semibold">#{p.token_number}</td>
                  <td className="px-4 py-3 capitalize">{p.method.replace('_', ' ')}</td>
                  <td className="px-4 py-3 font-mono font-semibold">{fmt(p.amount_poisha)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={orderStatusTone(p.status)}>{p.status}</StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {p.method !== 'online' && p.status === 'pending' && (
                      <button
                        onClick={() => verifyCash(p.order_id, Number(p.amount_poisha))}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Verify Cash
                      </button>
                    )}
                    {p.status === 'paid' && (
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <button
                          onClick={() => printReceipt(p)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--separator)] px-2.5 py-1.5 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Receipt
                        </button>
                        <button
                          onClick={() => requestRefund(p.order_id, Number(p.amount_poisha))}
                          className="rounded-lg border border-[var(--badge-danger-border)] px-3 py-1.5 text-xs font-semibold text-[var(--badge-danger-text)] hover:bg-[var(--badge-danger-bg)]"
                        >
                          Request Refund
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Refund Approvals */}
      {refunds.length > 0 && (
        <div className="rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)] p-5">
          <h3 className="text-sm font-bold text-[var(--label)]">Refund Requests</h3>
          <div className="mt-3 space-y-2">
            {refunds.map((rf) => (
              <div key={rf.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--separator)] p-3 text-xs">
                <div>
                  <span className="font-mono font-bold">#{rf.token_number}</span> · {fmt(rf.amount_poisha)} · {rf.reason}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge tone={orderStatusTone(rf.status)}>{rf.status}</StatusBadge>
                  {rf.status === 'requested' && (
                    <>
                      <button
                        onClick={() => decideRefund(rf.id, 'approve')}
                        className="rounded-lg bg-emerald-700 px-2.5 py-1 font-semibold text-white"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => decideRefund(rf.id, 'reject')}
                        className="rounded-lg border border-[var(--separator)] px-2.5 py-1 font-semibold text-[var(--label-2)]"
                      >
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Daily Closing */}
      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={submitClosing} className="rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)] p-5">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[var(--accent-text)]" />
            <h3 className="text-sm font-bold text-[var(--label)]">Close & Lock Business Day ({businessDate})</h3>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-[var(--label-2)]">Opening Float (BDT)</label>
              <input
                type="number"
                min="0"
                value={openingCashBdt}
                onChange={(e) => setOpeningCashBdt(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--separator)] px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[var(--label-2)]">Counted Drawer Cash (BDT)</label>
              <input
                type="number"
                min="0"
                value={countedCashBdt}
                onChange={(e) => setCountedCashBdt(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--separator)] px-3 text-sm font-mono"
              />
            </div>
          </div>
          <input
            placeholder="Variance reason (required if counted differs from expected)"
            value={varianceReason}
            onChange={(e) => setVarianceReason(e.target.value)}
            className="mt-3 h-10 w-full rounded-xl border border-[var(--separator)] px-3 text-xs"
          />
          <button
            type="submit"
            className="mt-4 min-h-[42px] w-full rounded-xl bg-[var(--accent-fill)] text-xs font-semibold text-[var(--accent-fill-text)] hover:bg-zinc-800"
          >
            Lock Daily Closing Ledger
          </button>
        </form>

        <div className="rounded-2xl border border-[var(--separator)] bg-[var(--bg-cell)] p-5">
          <h3 className="text-sm font-bold text-[var(--label)]">Recent Daily Closings</h3>
          <div className="mt-3 space-y-2">
            {closings.length === 0 ? (
              <p className="text-xs text-[var(--label-3)]">No closed days yet.</p>
            ) : (
              closings.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-xl border border-[var(--separator)] p-3 text-xs">
                  <div>
                    <p className="font-mono font-bold text-[var(--label)]">{c.business_date}</p>
                    <p className="text-[var(--label-2)]">
                      Expected {fmt(c.expected_cash_poisha)} · Counted {fmt(c.counted_cash_poisha)}
                    </p>
                  </div>
                  <div className="text-right font-mono">
                    <p className="font-semibold text-[var(--label)]">Net {fmt(c.net_sales_poisha)}</p>
                    <p className={Number(c.variance_poisha) === 0 ? 'text-[var(--green)]' : 'text-[var(--orange)]'}>
                      Var {fmt(c.variance_poisha)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
