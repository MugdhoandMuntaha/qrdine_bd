'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { CalendarClock, Users, Plus, Loader2, RefreshCw, AlertCircle, Check } from 'lucide-react';
import { StatusBadge } from '@qrdine/ui/Badge';
import { useLiveSync } from '@qrdine/ui/useLiveSync';

interface ReservationRow {
  id: string;
  table_id: string | null;
  table_number: string | null;
  table_name: string | null;
  customer_name: string;
  customer_phone: string;
  party_size: number;
  reserved_for: string;
  duration_minutes: number;
  status: string;
  notes: string | null;
}

interface WaitlistRow {
  id: string;
  customer_name: string;
  customer_phone: string;
  party_size: number;
  estimated_wait_minutes: number;
  status: string;
  created_at: string;
}

interface TableOption {
  id: string;
  table_number: string;
  display_name: string;
  seats_count: number;
}

const LABEL_CLASS = 'mb-1.5 block text-[12px] font-medium text-[var(--label-2)]';

function resTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'accent' {
  switch (status) {
    case 'confirmed':
      return 'info';
    case 'seated':
      return 'accent';
    case 'completed':
      return 'success';
    case 'notified':
    case 'waiting':
      return 'warning';
    case 'cancelled':
    case 'no_show':
      return 'danger';
    default:
      return 'neutral';
  }
}

function defaultReservedFor(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ReservationsTab() {
  const [reservations, setReservations] = useState<ReservationRow[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistRow[]>([]);
  const [tables, setTables] = useState<TableOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [fb, setFb] = useState<{ ok?: string; err?: string }>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [resName, setResName] = useState('');
  const [resPhone, setResPhone] = useState('');
  const [resParty, setResParty] = useState('4');
  const [resTime, setResTime] = useState(defaultReservedFor);
  const [resDuration, setResDuration] = useState('90');
  const [resTableId, setResTableId] = useState('');
  const [resNotes, setResNotes] = useState('');

  const [wlName, setWlName] = useState('');
  const [wlPhone, setWlPhone] = useState('');
  const [wlParty, setWlParty] = useState('2');
  const [wlWait, setWlWait] = useState('20');

  const load = useCallback(async () => {
    try {
      const [rRes, tRes] = await Promise.all([
        fetch('/api/restaurant/reservations', { cache: 'no-store' }),
        fetch('/api/restaurant/tables', { cache: 'no-store' }),
      ]);
      if (!rRes.ok) {
        const d = await rRes.json().catch(() => ({}));
        setLoadErr(d.error || 'Reservations are unavailable for your role.');
        return;
      }
      const rData = await rRes.json();
      setReservations(Array.isArray(rData.reservations) ? rData.reservations : []);
      setWaitlist(Array.isArray(rData.waitlist) ? rData.waitlist : []);
      setLoadErr('');

      if (tRes.ok) {
        const tData = await tRes.json();
        setTables(Array.isArray(tData.tables) ? tData.tables : []);
      }
    } catch {
      setLoadErr('Could not load reservations. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useLiveSync({
    onSync: load,
    intervalMs: 6000,
    sseUrl: '/api/realtime/staff',
    sseEvent: 'staff_event',
  });

  async function createReservation(e: React.FormEvent) {
    e.preventDefault();
    setFb({});
    setBusyKey('create_res');
    try {
      const isoTime = new Date(resTime).toISOString();
      const res = await fetch('/api/restaurant/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_reservation',
          tableId: resTableId || null,
          customerName: resName,
          customerPhone: resPhone,
          partySize: Number(resParty) || 1,
          reservedFor: isoTime,
          durationMinutes: Number(resDuration) || 90,
          notes: resNotes.trim() || undefined,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFb({ err: d.error || 'Could not create reservation. Check the table and time.' });
        return;
      }
      setFb({ ok: `Reservation confirmed for ${resName.trim()}.` });
      setResName('');
      setResPhone('');
      setResNotes('');
      await load();
    } finally {
      setBusyKey(null);
    }
  }

  async function addWaitlist(e: React.FormEvent) {
    e.preventDefault();
    setFb({});
    setBusyKey('add_wl');
    try {
      const res = await fetch('/api/restaurant/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_waitlist',
          customerName: wlName,
          customerPhone: wlPhone,
          partySize: Number(wlParty) || 1,
          estimatedWaitMinutes: Number(wlWait) || 20,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFb({ err: d.error || 'Could not add guest to waitlist.' });
        return;
      }
      setFb({ ok: `${wlName.trim()} added to walk-in waitlist.` });
      setWlName('');
      setWlPhone('');
      await load();
    } finally {
      setBusyKey(null);
    }
  }

  async function updateStatus(type: 'reservation' | 'waitlist', id: string, status: string) {
    setFb({});
    setBusyKey(`${type}:${id}:${status}`);
    try {
      const res = await fetch('/api/restaurant/reservations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, id, status }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFb({ err: d.error || 'Could not update status.' });
        return;
      }
      await load();
    } finally {
      setBusyKey(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-10 text-[14px] text-[var(--label-2)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-text)]" />
        Loading reservations…
      </div>
    );
  }

  if (loadErr) {
    return (
      <div className="apple-card p-6 text-[14px] text-[var(--label-2)]">{loadErr}</div>
    );
  }

  return (
    <div className="space-y-6">
      {(fb.ok || fb.err) && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-[14px] border px-4 py-3 text-[13px] font-medium ${
            fb.err
              ? 'border-[var(--red)]/25 bg-[var(--red)]/10 text-[var(--red)]'
              : 'border-[var(--green)]/25 bg-[var(--green)]/10 text-[var(--green)]'
          }`}
        >
          {fb.err ? <AlertCircle className="h-4 w-4 shrink-0" /> : <Check className="h-4 w-4 shrink-0" />}
          {fb.err || fb.ok}
        </div>
      )}

      {/* Table Reservations */}
      <section className="apple-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--separator)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <CalendarClock className="h-[18px] w-[18px] text-[var(--accent-text)]" strokeWidth={1.75} />
            <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--label)]">
              Table Reservations ({reservations.length})
            </h3>
          </div>
          <button type="button" onClick={() => void load()} className="apple-btn-secondary">
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
            Refresh
          </button>
        </div>

        <form onSubmit={createReservation} className="grid grid-cols-1 gap-3.5 border-b border-[var(--separator)] p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className={LABEL_CLASS}>Guest Name</label>
            <input required minLength={2} value={resName} onChange={(e) => setResName(e.target.value)} placeholder="Rafiqul Islam" className="apple-field" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Phone</label>
            <input required minLength={6} type="tel" value={resPhone} onChange={(e) => setResPhone(e.target.value)} placeholder="+88017..." className="apple-field" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Date & Time</label>
            <input required type="datetime-local" value={resTime} onChange={(e) => setResTime(e.target.value)} className="apple-field" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Table (Optional)</label>
            <select value={resTableId} onChange={(e) => setResTableId(e.target.value)} className="apple-field">
              <option value="">Any available table</option>
              {tables.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.table_number} — {t.display_name} ({t.seats_count} seats)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={LABEL_CLASS}>Party Size</label>
            <input type="number" min={1} max={30} value={resParty} onChange={(e) => setResParty(e.target.value)} className="apple-field tabular-nums" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Duration (Minutes)</label>
            <input type="number" min={30} max={240} value={resDuration} onChange={(e) => setResDuration(e.target.value)} className="apple-field tabular-nums" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Notes</label>
            <input value={resNotes} onChange={(e) => setResNotes(e.target.value)} placeholder="Window seat, birthday..." className="apple-field" />
          </div>
          <div className="flex items-end">
            <button type="submit" disabled={busyKey === 'create_res'} className="apple-btn-primary h-[40px] w-full">
              {busyKey === 'create_res' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Create Reservation
            </button>
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[var(--separator)] text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
              <tr>
                <th className="px-5 py-3">Guest</th>
                <th className="px-4 py-3">Table</th>
                <th className="px-4 py-3">Party</th>
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Notes</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--separator)]">
              {reservations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center">
                    <p className="text-[14px] font-medium text-[var(--label)]">No Reservations Yet</p>
                    <p className="mt-1 text-[13px] text-[var(--label-2)]">
                      Use the form above to book a guest’s table and prevent overlapping seatings.
                    </p>
                  </td>
                </tr>
              ) : (
                reservations.map((r) => (
                  <tr key={r.id} className="transition hover:bg-[var(--fill-2)]/35">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[var(--label)]">{r.customer_name}</p>
                      <p className="font-mono text-[12px] text-[var(--label-2)]">{r.customer_phone}</p>
                    </td>
                    <td className="px-4 py-3.5 text-[var(--label)]">
                      {r.table_number ? `${r.table_number}${r.table_name ? ` · ${r.table_name}` : ''}` : 'Unassigned'}
                    </td>
                    <td className="px-4 py-3.5 tabular-nums text-[var(--label)]">{r.party_size}</td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-[var(--label-2)]">
                      {new Date(r.reserved_for).toLocaleString('en-BD', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      ({r.duration_minutes}m)
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge tone={resTone(r.status)}>
                        <span className="capitalize">{r.status.replace(/_/g, ' ')}</span>
                      </StatusBadge>
                    </td>
                    <td className="max-w-[180px] truncate px-4 py-3.5 text-[var(--label-2)]">{r.notes || '—'}</td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {(['seated', 'completed', 'cancelled', 'no_show'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={r.status === st || busyKey === `reservation:${r.id}:${st}`}
                            onClick={() => void updateStatus('reservation', r.id, st)}
                            className="apple-btn-secondary !min-h-[30px] !px-2.5 !text-[12px] capitalize"
                          >
                            {st.replace(/_/g, ' ')}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Walk-in Waitlist */}
      <section className="apple-card overflow-hidden">
        <div className="flex items-center gap-2.5 border-b border-[var(--separator)] px-5 py-4">
          <Users className="h-[18px] w-[18px] text-[var(--accent-text)]" strokeWidth={1.75} />
          <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--label)]">
            Walk-In Waitlist ({waitlist.length})
          </h3>
        </div>

        <form onSubmit={addWaitlist} className="grid grid-cols-1 gap-3.5 border-b border-[var(--separator)] p-5 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className={LABEL_CLASS}>Guest Name</label>
            <input required minLength={2} value={wlName} onChange={(e) => setWlName(e.target.value)} placeholder="Walk-in guest" className="apple-field" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Phone</label>
            <input required minLength={6} type="tel" value={wlPhone} onChange={(e) => setWlPhone(e.target.value)} placeholder="+88017..." className="apple-field" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Party Size</label>
            <input type="number" min={1} max={30} value={wlParty} onChange={(e) => setWlParty(e.target.value)} className="apple-field tabular-nums" />
          </div>
          <div>
            <label className={LABEL_CLASS}>Estimated Wait (Min)</label>
            <input type="number" min={5} max={180} value={wlWait} onChange={(e) => setWlWait(e.target.value)} className="apple-field tabular-nums" />
          </div>
          <div className="flex items-end">
            <button type="submit" disabled={busyKey === 'add_wl'} className="apple-btn-secondary h-[40px] w-full !font-semibold">
              {busyKey === 'add_wl' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Add to Waitlist
            </button>
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[var(--separator)] text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--label-2)]">
              <tr>
                <th className="px-5 py-3">Guest</th>
                <th className="px-4 py-3">Party</th>
                <th className="px-4 py-3">Est. Wait</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Added</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--separator)]">
              {waitlist.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center">
                    <p className="text-[14px] font-medium text-[var(--label)]">Waitlist Empty</p>
                    <p className="mt-1 text-[13px] text-[var(--label-2)]">
                      Add walk-in guests above when all tables are occupied.
                    </p>
                  </td>
                </tr>
              ) : (
                waitlist.map((w) => (
                  <tr key={w.id} className="transition hover:bg-[var(--fill-2)]/35">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[var(--label)]">{w.customer_name}</p>
                      <p className="font-mono text-[12px] text-[var(--label-2)]">{w.customer_phone}</p>
                    </td>
                    <td className="px-4 py-3.5 tabular-nums text-[var(--label)]">{w.party_size}</td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-[var(--label)]">~{w.estimated_wait_minutes} min</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge tone={resTone(w.status)}>
                        <span className="capitalize">{w.status}</span>
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-[var(--label-2)]">
                      {new Date(w.created_at).toLocaleTimeString('en-BD', { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex gap-1.5">
                        {(['notified', 'seated', 'cancelled'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={w.status === st || busyKey === `waitlist:${w.id}:${st}`}
                            onClick={() => void updateStatus('waitlist', w.id, st)}
                            className="apple-btn-secondary !min-h-[30px] !px-2.5 !text-[12px] capitalize"
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
