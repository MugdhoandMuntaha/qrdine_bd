'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  UserPlus,
  Search,
  Loader2,
  Check,
  Clock,
  LogIn,
  LogOut,
  ShieldOff,
  ShieldCheck,
  Calendar,
  Pencil,
  Trash2,
} from 'lucide-react';
import { StatusBadge } from '@qrdine/ui/Badge';
import { Modal } from '@qrdine/ui/Modal';
import { useLiveSync } from '@qrdine/ui/useLiveSync';

interface StaffRow {
  membership_id: string;
  user_id: string;
  role_code: string;
  status: 'active' | 'disabled' | string;
  full_name: string | null;
  email: string;
  phone: string | null;
  must_change_password?: boolean;
  created_at: string;
}

interface ShiftRow {
  id: string;
  user_id: string;
  full_name: string | null;
  role_code: string;
  shift_start: string;
  shift_end: string;
  break_minutes?: number;
  status: string;
}

interface AttendanceRow {
  id: string;
  user_id: string;
  full_name: string | null;
  clock_in_at: string;
  clock_out_at: string | null;
  adjustment_reason?: string | null;
}

const ASSIGNABLE_ROLES = ['manager', 'cashier', 'waiter', 'kitchen', 'inventory', 'accountant'] as const;
type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

const SHIFT_STATUSES = ['scheduled', 'active', 'completed', 'late', 'absent', 'cancelled'] as const;
type ShiftStatus = (typeof SHIFT_STATUSES)[number];

function fmtDateTime(val: string | null) {
  if (!val) return '—';
  return new Date(val).toLocaleString('en-BD', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDuration(startIso: string, endIso: string | null): string | null {
  if (!endIso) return null;
  const diffMin = Math.max(0, Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000));
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function shiftTone(status: string): 'neutral' | 'success' | 'warning' | 'danger' | 'accent' | 'info' {
  switch (status) {
    case 'active':
      return 'accent';
    case 'completed':
      return 'success';
    case 'late':
      return 'warning';
    case 'absent':
    case 'cancelled':
      return 'danger';
    default:
      return 'info';
  }
}

export function EmployeeManagementTab() {
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [shifts, setShifts] = useState<ShiftRow[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok?: string; err?: string }>({});

  // Filters & inline confirmations
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'invited' | 'disabled'>('all');
  const [confirmDisableId, setConfirmDisableId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add Employee Modal
  const [addOpen, setAddOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [roleCode, setRoleCode] = useState<AssignableRole>('waiter');
  const [savingAdd, setSavingAdd] = useState(false);

  // Edit Employee Modal
  const [editingMember, setEditingMember] = useState<StaffRow | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRole, setEditRole] = useState<AssignableRole>('waiter');
  const [editStatus, setEditStatus] = useState<'active' | 'disabled'>('active');
  const [editPassword, setEditPassword] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Shift Create Form
  const [shiftUserId, setShiftUserId] = useState('');
  const [shiftStart, setShiftStart] = useState('');
  const [shiftEnd, setShiftEnd] = useState('');
  const [shiftBreak, setShiftBreak] = useState('0');
  const [savingShift, setSavingShift] = useState(false);

  // Edit Shift Modal
  const [editingShift, setEditingShift] = useState<ShiftRow | null>(null);
  const [editShiftUserId, setEditShiftUserId] = useState('');
  const [editShiftRole, setEditShiftRole] = useState('waiter');
  const [editShiftStart, setEditShiftStart] = useState('');
  const [editShiftEnd, setEditShiftEnd] = useState('');
  const [editShiftBreak, setEditShiftBreak] = useState('0');
  const [editShiftStatus, setEditShiftStatus] = useState<ShiftStatus>('scheduled');
  const [savingShiftEdit, setSavingShiftEdit] = useState(false);

  // Edit Attendance Modal
  const [editingAtt, setEditingAtt] = useState<AttendanceRow | null>(null);
  const [editAttIn, setEditAttIn] = useState('');
  const [editAttOut, setEditAttOut] = useState('');
  const [editAttReason, setEditAttReason] = useState('');
  const [savingAttEdit, setSavingAttEdit] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/restaurant/staff', { cache: 'no-store' });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setFeedback({ err: d.error || 'Could not load employees.' });
        return;
      }
      const d = await res.json();
      const loadedStaff: StaffRow[] = d.staff || [];
      setStaff(loadedStaff);
      setShifts(d.shifts || []);
      setAttendance(d.attendance || []);
      setShiftUserId((prev) => {
        if (prev && loadedStaff.some((s) => s.user_id === prev && s.status === 'active')) return prev;
        const firstActive = loadedStaff.find((s) => s.status === 'active');
        return firstActive?.user_id || loadedStaff[0]?.user_id || '';
      });
    } catch {
      setFeedback({ err: 'Network error loading employees.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  useLiveSync({
    onSync: load,
    intervalMs: 12000,
  });

  const flashOk = (msg: string) => {
    setFeedback({ ok: msg });
    setTimeout(() => setFeedback((prev) => (prev.ok === msg ? {} : prev)), 2800);
  };

  function openEditMember(m: StaffRow) {
    setEditingMember(m);
    setEditName(m.full_name || '');
    setEditEmail(m.email || '');
    setEditPhone(m.phone || '');
    setEditRole(ASSIGNABLE_ROLES.includes(m.role_code as AssignableRole) ? (m.role_code as AssignableRole) : 'waiter');
    setEditStatus(m.status === 'disabled' ? 'disabled' : 'active');
    setEditPassword('');
  }

  function openEditShift(sh: ShiftRow) {
    setEditingShift(sh);
    setEditShiftUserId(sh.user_id);
    setEditShiftRole(sh.role_code);
    setEditShiftStart(toLocalDateTimeInput(sh.shift_start));
    setEditShiftEnd(toLocalDateTimeInput(sh.shift_end));
    setEditShiftBreak(String(sh.break_minutes ?? 0));
    setEditShiftStatus(SHIFT_STATUSES.includes(sh.status as ShiftStatus) ? (sh.status as ShiftStatus) : 'scheduled');
  }

  function openEditAttendance(a: AttendanceRow) {
    setEditingAtt(a);
    setEditAttIn(toLocalDateTimeInput(a.clock_in_at));
    setEditAttOut(toLocalDateTimeInput(a.clock_out_at));
    setEditAttReason(a.adjustment_reason || '');
  }

  async function addEmployee(e: React.FormEvent) {
    e.preventDefault();
    setSavingAdd(true);
    setFeedback({});
    try {
      const res = await fetch('/api/restaurant/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'invite',
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          roleCode,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ err: d.error || 'Could not add employee.' });
        return;
      }
      if (d.data?.membership_id) {
        const created = d.data as StaffRow;
        setStaff((prev) => {
          const idx = prev.findIndex((s) => s.membership_id === created.membership_id);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = created;
            return next;
          }
          return [...prev, created];
        });
      }
      setFullName('');
      setEmail('');
      setPhone('');
      setPassword('');
      setRoleCode('waiter');
      setAddOpen(false);
      flashOk('Employee added.');
    } finally {
      setSavingAdd(false);
    }
  }

  async function saveEditMember(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMember) return;
    setSavingEdit(true);
    setFeedback({});
    const isOwner = editingMember.role_code === 'owner';
    try {
      const payload: Record<string, unknown> = {
        action: 'update_member',
        membershipId: editingMember.membership_id,
        fullName: editName.trim(),
        email: editEmail.trim(),
        phone: editPhone.trim(),
        reason: 'Updated via admin employees panel',
      };
      if (!isOwner) {
        payload.roleCode = editRole;
        payload.status = editStatus;
      }
      if (editPassword.trim().length > 0) {
        payload.newPassword = editPassword.trim();
      }

      const res = await fetch('/api/restaurant/staff', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ err: d.error || 'Could not update employee.' });
        return;
      }
      if (d.data?.membership_id) {
        const updated = d.data as StaffRow;
        setStaff((prev) => prev.map((s) => (s.membership_id === updated.membership_id ? updated : s)));
        setShifts((prev) =>
          prev.map((sh) => (sh.user_id === updated.user_id ? { ...sh, full_name: updated.full_name } : sh))
        );
        setAttendance((prev) =>
          prev.map((a) => (a.user_id === updated.user_id ? { ...a, full_name: updated.full_name } : a))
        );
      }
      setEditingMember(null);
      flashOk(editPassword.trim() ? 'Employee updated & password reset.' : 'Employee updated.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function updateMember(
    membershipId: string,
    patch: { roleCode?: AssignableRole; status?: 'active' | 'disabled' },
    reason: string,
    okMsg: string
  ) {
    const prevStaff = staff;
    setStaff((prev) =>
      prev.map((s) =>
        s.membership_id === membershipId
          ? { ...s, role_code: patch.roleCode ?? s.role_code, status: patch.status ?? s.status }
          : s
      )
    );
    setConfirmDisableId(null);
    setBusyId(membershipId);
    setFeedback({});
    try {
      const res = await fetch('/api/restaurant/staff', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update_member', membershipId, ...patch, reason }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStaff(prevStaff);
        setFeedback({ err: d.error || 'Could not update employee.' });
        return;
      }
      if (d.data?.membership_id) {
        setStaff((prev) => prev.map((s) => (s.membership_id === membershipId ? (d.data as StaffRow) : s)));
      }
      flashOk(okMsg);
    } catch {
      setStaff(prevStaff);
      setFeedback({ err: 'Network error updating employee.' });
    } finally {
      setBusyId(null);
    }
  }

  async function deleteMember(membershipId: string) {
    const prevStaff = staff;
    setStaff((prev) => prev.filter((s) => s.membership_id !== membershipId));
    setConfirmDeleteId(null);
    setBusyId(membershipId);
    setFeedback({});
    try {
      const res = await fetch('/api/restaurant/staff', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_member', membershipId, reason: 'Removed by admin' }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStaff(prevStaff);
        setFeedback({ err: d.error || 'Could not delete employee.' });
        return;
      }
      flashOk('Employee removed.');
    } catch {
      setStaff(prevStaff);
      setFeedback({ err: 'Network error deleting employee.' });
    } finally {
      setBusyId(null);
    }
  }

  async function clockIn(userId: string) {
    setBusyId(userId);
    setFeedback({});
    try {
      const res = await fetch('/api/restaurant/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clock_in', userId }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ err: d.error || 'Could not clock in.' });
        return;
      }
      if (d.data?.id) {
        setAttendance((prev) => [d.data as AttendanceRow, ...prev]);
      }
      flashOk('Clocked in.');
    } finally {
      setBusyId(null);
    }
  }

  async function clockOut(attendanceId: string) {
    setBusyId(attendanceId);
    setFeedback({});
    try {
      const res = await fetch('/api/restaurant/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clock_out', attendanceId }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ err: d.error || 'Could not clock out.' });
        return;
      }
      if (d.data?.id) {
        setAttendance((prev) => prev.map((a) => (a.id === attendanceId ? (d.data as AttendanceRow) : a)));
      }
      flashOk('Clocked out.');
    } finally {
      setBusyId(null);
    }
  }

  async function createShift(e: React.FormEvent) {
    e.preventDefault();
    if (!shiftUserId || !shiftStart || !shiftEnd) return;
    const member = staff.find((s) => s.user_id === shiftUserId);
    setSavingShift(true);
    setFeedback({});
    try {
      const res = await fetch('/api/restaurant/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_shift',
          userId: shiftUserId,
          roleCode: member?.role_code || 'waiter',
          shiftStart: new Date(shiftStart).toISOString(),
          shiftEnd: new Date(shiftEnd).toISOString(),
          breakMinutes: Math.max(0, Number(shiftBreak) || 0),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ err: d.error || 'Could not schedule shift.' });
        return;
      }
      if (d.data?.id) {
        setShifts((prev) =>
          [d.data as ShiftRow, ...prev].sort(
            (a, b) => new Date(b.shift_start).getTime() - new Date(a.shift_start).getTime()
          )
        );
      }
      setShiftStart('');
      setShiftEnd('');
      setShiftBreak('0');
      flashOk('Shift scheduled.');
    } finally {
      setSavingShift(false);
    }
  }

  async function saveEditShift(e: React.FormEvent) {
    e.preventDefault();
    if (!editingShift) return;
    setSavingShiftEdit(true);
    setFeedback({});
    try {
      const res = await fetch('/api/restaurant/staff', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_shift',
          shiftId: editingShift.id,
          userId: editShiftUserId,
          roleCode: editShiftRole,
          shiftStart: new Date(editShiftStart).toISOString(),
          shiftEnd: new Date(editShiftEnd).toISOString(),
          breakMinutes: Math.max(0, Number(editShiftBreak) || 0),
          status: editShiftStatus,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ err: d.error || 'Could not update shift.' });
        return;
      }
      if (d.data?.id) {
        setShifts((prev) =>
          prev
            .map((s) => (s.id === editingShift.id ? (d.data as ShiftRow) : s))
            .sort((a, b) => new Date(b.shift_start).getTime() - new Date(a.shift_start).getTime())
        );
      }
      setEditingShift(null);
      flashOk('Shift updated.');
    } finally {
      setSavingShiftEdit(false);
    }
  }

  async function deleteShift(shiftId: string) {
    const prevShifts = shifts;
    setShifts((prev) => prev.filter((s) => s.id !== shiftId));
    setFeedback({});
    const res = await fetch('/api/restaurant/staff', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_shift', shiftId }),
    });
    if (!res.ok) {
      setShifts(prevShifts);
      const d = await res.json().catch(() => ({}));
      setFeedback({ err: d.error || 'Could not delete shift.' });
      return;
    }
    flashOk('Shift deleted.');
  }

  async function saveEditAttendance(e: React.FormEvent) {
    e.preventDefault();
    if (!editingAtt) return;
    setSavingAttEdit(true);
    setFeedback({});
    try {
      const res = await fetch('/api/restaurant/staff', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_attendance',
          attendanceId: editingAtt.id,
          clockInAt: new Date(editAttIn).toISOString(),
          clockOutAt: editAttOut ? new Date(editAttOut).toISOString() : null,
          adjustmentReason: editAttReason.trim(),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ err: d.error || 'Could not update attendance.' });
        return;
      }
      if (d.data?.id) {
        setAttendance((prev) =>
          prev
            .map((a) => (a.id === editingAtt.id ? (d.data as AttendanceRow) : a))
            .sort((a, b) => new Date(b.clock_in_at).getTime() - new Date(a.clock_in_at).getTime())
        );
      }
      setEditingAtt(null);
      flashOk('Attendance updated.');
    } finally {
      setSavingAttEdit(false);
    }
  }

  async function deleteAttendance(attendanceId: string) {
    const prevAttendance = attendance;
    setAttendance((prev) => prev.filter((a) => a.id !== attendanceId));
    setFeedback({});
    const res = await fetch('/api/restaurant/staff', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_attendance', attendanceId }),
    });
    if (!res.ok) {
      setAttendance(prevAttendance);
      const d = await res.json().catch(() => ({}));
      setFeedback({ err: d.error || 'Could not delete attendance log.' });
      return;
    }
    flashOk('Attendance log deleted.');
  }

  const openAttendanceByUser = useMemo(() => {
    const map = new Map<string, AttendanceRow>();
    for (const a of attendance) {
      if (!a.clock_out_at && !map.has(a.user_id)) {
        map.set(a.user_id, a);
      }
    }
    return map;
  }, [attendance]);

  const normSearch = searchQuery.trim().toLowerCase();
  const filteredStaff = useMemo(() => {
    return staff.filter((m) => {
      if (roleFilter !== 'all' && m.role_code !== roleFilter) return false;
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (
        normSearch &&
        !(m.full_name || '').toLowerCase().includes(normSearch) &&
        !m.email.toLowerCase().includes(normSearch) &&
        !(m.phone || '').toLowerCase().includes(normSearch)
      ) {
        return false;
      }
      return true;
    });
  }, [staff, roleFilter, statusFilter, normSearch]);

  const activeCount = staff.filter((s) => s.status === 'active').length;
  const clockedInCount = openAttendanceByUser.size;

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-[var(--label-2)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-text)]" />
        Loading employees...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] px-4 py-3">
          <p className="text-[12px] font-medium text-[var(--label-2)]">Total Staff</p>
          <p className="mt-0.5 font-mono text-xl font-bold text-[var(--label)] tabular-nums">{staff.length}</p>
        </div>
        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] px-4 py-3">
          <p className="text-[12px] font-medium text-[var(--label-2)]">Active</p>
          <p className="mt-0.5 font-mono text-xl font-bold text-emerald-700 tabular-nums">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] px-4 py-3">
          <p className="text-[12px] font-medium text-[var(--label-2)]">Clocked In</p>
          <p className="mt-0.5 font-mono text-xl font-bold text-[var(--accent-text)] tabular-nums">{clockedInCount}</p>
        </div>
        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] px-4 py-3">
          <p className="text-[12px] font-medium text-[var(--label-2)]">Scheduled Shifts</p>
          <p className="mt-0.5 font-mono text-xl font-bold text-[var(--label)] tabular-nums">{shifts.length}</p>
        </div>
      </div>

      {/* Inline Feedback */}
      {(feedback.ok || feedback.err) && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium ${
            feedback.err
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {!feedback.err && <Check className="h-3.5 w-3.5" />}
          <span>{feedback.err || feedback.ok}</span>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] max-w-xs flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--label-3)]" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, phone..."
              className="h-9 w-full rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/55 pl-8 pr-3 text-xs focus:border-[var(--accent)] focus:bg-[var(--bg-cell)] focus:outline-none"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filter by role"
            className="h-9 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-xs font-medium capitalize text-[var(--label)]"
          >
            <option value="all">All Roles</option>
            <option value="owner">Owner</option>
            {ASSIGNABLE_ROLES.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'invited' | 'disabled')}
            aria-label="Filter by status"
            className="h-9 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-xs font-medium text-[var(--label)]"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="invited">Invited (Pending)</option>
            <option value="disabled">Disabled</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-fill)] px-3.5 text-xs font-semibold text-white hover:brightness-105"
        >
          <UserPlus className="h-3.5 w-3.5" />
          Add Employee
        </button>
      </div>

      {/* Employee Roster Table */}
      <div className="overflow-hidden rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead className="border-b border-[var(--separator)] bg-[var(--fill-2)]/55 text-[12px] font-semibold uppercase tracking-wide text-[var(--label-2)]">
              <tr>
                <th className="px-4 py-2.5">Employee</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Attendance</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--separator)]">
              {filteredStaff.map((m) => {
                const isOwner = m.role_code === 'owner';
                const openAtt = openAttendanceByUser.get(m.user_id);
                const confirmingDisable = confirmDisableId === m.membership_id;
                const confirmingDelete = confirmDeleteId === m.membership_id;
                return (
                  <tr
                    key={m.membership_id}
                    className={m.status === 'disabled' ? 'bg-[var(--fill-2)]/55 opacity-75' : 'hover:bg-[var(--fill-2)]/55'}
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[var(--label)]">{m.full_name || m.email.split('@')[0]}</p>
                      <p className="text-[12px] text-[var(--label-2)]">
                        {m.email}
                        {m.phone ? ` · ${m.phone}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {isOwner ? (
                        <StatusBadge tone="accent">owner</StatusBadge>
                      ) : (
                        <select
                          disabled={busyId === m.membership_id}
                          value={m.role_code}
                          onChange={(e) =>
                            void updateMember(
                              m.membership_id,
                              { roleCode: e.target.value as AssignableRole },
                              `Role changed to ${e.target.value} by admin`,
                              `Updated role to ${e.target.value}.`
                            )
                          }
                          aria-label={`Role for ${m.full_name || m.email}`}
                          className="h-7 rounded-md border border-[var(--separator)] bg-[var(--bg-cell)] px-2 text-xs font-medium capitalize text-[var(--label)]"
                        >
                          {ASSIGNABLE_ROLES.map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge
                          tone={
                            m.status === 'active'
                              ? 'success'
                              : m.status === 'invited'
                                ? 'warning'
                                : 'neutral'
                          }
                        >
                          {m.status === 'invited' ? 'Pending' : m.status}
                        </StatusBadge>
                        {m.must_change_password && (
                          <StatusBadge tone="warning">Temp password</StatusBadge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {openAtt ? (
                        <button
                          type="button"
                          disabled={busyId === openAtt.id}
                          onClick={() => void clockOut(openAtt.id)}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 text-[12px] font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          <LogOut className="h-3 w-3" />
                          Clock Out
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={m.status !== 'active' || busyId === m.user_id}
                          onClick={() => void clockIn(m.user_id)}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-[12px] font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55 disabled:opacity-40"
                        >
                          <LogIn className="h-3 w-3" />
                          Clock In
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {confirmingDelete ? (
                        <div className="inline-flex items-center gap-1">
                          <span className="mr-0.5 text-[12px] font-medium text-rose-700">Delete?</span>
                          <button
                            type="button"
                            disabled={busyId === m.membership_id}
                            onClick={() => void deleteMember(m.membership_id)}
                            className="h-7 rounded-md bg-rose-700 px-2 text-[12px] font-semibold text-white hover:bg-rose-800"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-7 rounded-md border border-[var(--separator)] px-2 text-[12px] text-[var(--label-2)]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : confirmingDisable ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busyId === m.membership_id}
                            onClick={() =>
                              void updateMember(
                                m.membership_id,
                                { status: 'disabled' },
                                'Disabled by admin',
                                'Employee disabled & sessions revoked.'
                              )
                            }
                            className="h-7 rounded-md bg-amber-600 px-2 text-[12px] font-semibold text-white hover:bg-amber-700"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDisableId(null)}
                            className="h-7 rounded-md border border-[var(--separator)] px-2 text-[12px] text-[var(--label-2)]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditMember(m)}
                            title="Edit employee"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--separator)] bg-[var(--bg-cell)] text-[var(--label-2)] hover:bg-[var(--fill-2)]/55 hover:text-[var(--label)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {isOwner ? (
                            <span className="ml-1 text-[12px] text-[var(--label-3)]">Protected</span>
                          ) : (
                            <>
                              {m.status === 'active' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteId(null);
                                    setConfirmDisableId(m.membership_id);
                                  }}
                                  className="inline-flex h-7 items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 text-[12px] font-semibold text-amber-800 hover:bg-amber-100"
                                >
                                  <ShieldOff className="h-3 w-3" />
                                  Disable
                                </button>
                              ) : m.status === 'invited' ? (
                                <button
                                  type="button"
                                  disabled={busyId === m.membership_id}
                                  onClick={() =>
                                    void updateMember(
                                      m.membership_id,
                                      { status: 'active' },
                                      'Approved staff signup',
                                      'Staff member approved and activated.'
                                    )
                                  }
                                  className="inline-flex h-7 items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-600 px-2.5 text-[12px] font-semibold text-white hover:bg-emerald-700"
                                >
                                  <ShieldCheck className="h-3 w-3" />
                                  Approve
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busyId === m.membership_id}
                                  onClick={() =>
                                    void updateMember(
                                      m.membership_id,
                                      { status: 'active' },
                                      'Reactivated by admin',
                                      'Employee reactivated.'
                                    )
                                  }
                                  className="inline-flex h-7 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 text-[12px] font-semibold text-emerald-800 hover:bg-emerald-100"
                                >
                                  <ShieldCheck className="h-3 w-3" />
                                  Enable
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDisableId(null);
                                  setConfirmDeleteId(m.membership_id);
                                }}
                                title="Delete employee"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredStaff.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[var(--label-3)]">
                    No employees match your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Compact Shifts & Attendance */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-4">
          <div className="flex items-center gap-2 border-b border-[var(--separator)] pb-3">
            <Calendar className="h-4 w-4 text-[var(--accent-text)]" />
            <h3 className="text-sm font-semibold text-[var(--label)]">Shifts</h3>
          </div>
          <form onSubmit={createShift} className="mt-3 grid gap-2 sm:grid-cols-2">
            <select
              required
              value={shiftUserId}
              onChange={(e) => setShiftUserId(e.target.value)}
              className="h-8 rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2 text-xs sm:col-span-2"
            >
              {staff
                .filter((s) => s.status === 'active')
                .map((s) => (
                  <option key={s.user_id} value={s.user_id}>
                    {s.full_name || s.email} ({s.role_code})
                  </option>
                ))}
            </select>
            <input
              required
              type="datetime-local"
              value={shiftStart}
              onChange={(e) => setShiftStart(e.target.value)}
              aria-label="Shift start"
              className="h-8 rounded-lg border border-[var(--separator)] px-2 text-xs"
            />
            <input
              required
              type="datetime-local"
              value={shiftEnd}
              onChange={(e) => setShiftEnd(e.target.value)}
              aria-label="Shift end"
              className="h-8 rounded-lg border border-[var(--separator)] px-2 text-xs"
            />
            <div className="flex items-center gap-2 sm:col-span-2">
              <div className="flex items-center gap-1.5">
                <label htmlFor="shift-break" className="text-[12px] text-[var(--label-2)]">Break (min)</label>
                <input
                  id="shift-break"
                  type="number"
                  min={0}
                  max={480}
                  value={shiftBreak}
                  onChange={(e) => setShiftBreak(e.target.value)}
                  className="h-8 w-16 rounded-lg border border-[var(--separator)] px-2 text-xs tabular-nums"
                />
              </div>
              <button
                type="submit"
                disabled={savingShift}
                className="h-8 flex-1 rounded-lg bg-zinc-900 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
              >
                {savingShift ? 'Scheduling...' : 'Schedule Shift'}
              </button>
            </div>
          </form>
          <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto">
            {shifts.map((sh) => (
              <div
                key={sh.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/55 px-3 py-2 text-[12px]"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate font-semibold text-[var(--label)]">
                      {sh.full_name || 'Staff'}{' '}
                      <span className="font-normal capitalize text-[var(--label-2)]">({sh.role_code})</span>
                    </span>
                    <StatusBadge tone={shiftTone(sh.status)}>{sh.status}</StatusBadge>
                  </div>
                  <p className="mt-0.5 font-mono text-[12px] text-[var(--label-2)] tabular-nums">
                    {fmtDateTime(sh.shift_start)} → {fmtDateTime(sh.shift_end)}
                    {sh.break_minutes ? ` · ${sh.break_minutes}m break` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditShift(sh)}
                    title="Edit shift"
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--separator)] bg-[var(--bg-cell)] text-[var(--label-2)] hover:text-[var(--label)]"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteShift(sh.id)}
                    title="Delete shift"
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
            {shifts.length === 0 && <p className="py-3 text-center text-[12px] text-[var(--label-3)]">No shifts scheduled yet.</p>}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--separator)] bg-[var(--bg-cell)] p-4">
          <div className="flex items-center gap-2 border-b border-[var(--separator)] pb-3">
            <Clock className="h-4 w-4 text-[var(--accent-text)]" />
            <h3 className="text-sm font-semibold text-[var(--label)]">Recent Attendance</h3>
          </div>
          <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto">
            {attendance.map((a) => {
              const duration = formatDuration(a.clock_in_at, a.clock_out_at);
              return (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--separator)] bg-[var(--fill-2)]/55 px-3 py-2 text-[12px]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-semibold text-[var(--label)]">{a.full_name || 'Staff'}</p>
                      {duration && (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[12px] font-medium text-emerald-700 tabular-nums">
                          {duration}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-[12px] text-[var(--label-2)] tabular-nums">
                      In: {fmtDateTime(a.clock_in_at)} · Out: {fmtDateTime(a.clock_out_at)}
                    </p>
                    {a.adjustment_reason && (
                      <p className="mt-0.5 truncate text-[12px] italic text-[var(--label-2)]">
                        Note: {a.adjustment_reason}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {!a.clock_out_at && (
                      <button
                        type="button"
                        disabled={busyId === a.id}
                        onClick={() => void clockOut(a.id)}
                        className="h-6 rounded bg-amber-600 px-2 text-[12px] font-semibold text-white hover:bg-amber-700"
                      >
                        Out
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditAttendance(a)}
                      title="Edit attendance"
                      className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--separator)] bg-[var(--bg-cell)] text-[var(--label-2)] hover:text-[var(--label)]"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteAttendance(a.id)}
                      title="Delete attendance log"
                      className="inline-flex h-6 w-6 items-center justify-center rounded border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
            {attendance.length === 0 && <p className="py-6 text-center text-[12px] text-[var(--label-3)]">No attendance logs yet.</p>}
          </div>
        </div>
      </div>

      {/* Add Employee Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Employee"
        subtitle="Staff & KDS accounts are managed only here. Share the temporary password so the employee can sign in and change it."
      >
        <form onSubmit={addEmployee} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[var(--label-2)]">Full Name</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Rahim Uddin"
              className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Email</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@restaurant.app"
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Phone</label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+880 1..."
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Temp Password (8+ chars)</label>
              <input
                required
                type="password"
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Role</label>
              <select
                value={roleCode}
                onChange={(e) => setRoleCode(e.target.value as AssignableRole)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-sm capitalize"
              >
                {ASSIGNABLE_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--separator)] pt-4">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="h-9 rounded-lg border border-[var(--separator)] px-4 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingAdd}
              className="h-9 rounded-lg bg-[var(--accent-fill)] px-4 text-xs font-semibold text-white hover:brightness-105 disabled:opacity-60"
            >
              {savingAdd ? 'Adding...' : 'Add Employee'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Employee Modal */}
      <Modal
        open={Boolean(editingMember)}
        onClose={() => setEditingMember(null)}
        title="Edit Employee"
        subtitle={
          editingMember?.role_code === 'owner'
            ? 'Owner role and status are protected. You can update contact info or password.'
            : 'Update employee details, role, status, or reset their password.'
        }
      >
        <form onSubmit={saveEditMember} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[var(--label-2)]">Full Name</label>
            <input
              required
              minLength={2}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Email</label>
              <input
                required
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Phone</label>
              <input
                required
                minLength={6}
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3 text-sm"
              />
            </div>
          </div>
          {editingMember?.role_code !== 'owner' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--label-2)]">Role</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as AssignableRole)}
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-sm capitalize"
                >
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--label-2)]">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as 'active' | 'disabled')}
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-sm"
                >
                  <option value="active">Active</option>
                  <option value="disabled">Disabled</option>
                </select>
              </div>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-[var(--label-2)]">
              Reset Temp Password (optional — employee will be prompted to change it)
            </label>
            <input
              type="password"
              minLength={8}
              value={editPassword}
              onChange={(e) => setEditPassword(e.target.value)}
              placeholder="Leave blank to keep current password"
              className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--separator)] pt-4">
            <button
              type="button"
              onClick={() => setEditingMember(null)}
              className="h-9 rounded-lg border border-[var(--separator)] px-4 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="h-9 rounded-lg bg-[var(--accent-fill)] px-4 text-xs font-semibold text-white hover:brightness-105 disabled:opacity-60"
            >
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Shift Modal */}
      <Modal
        open={Boolean(editingShift)}
        onClose={() => setEditingShift(null)}
        title="Edit Shift"
        subtitle="Modify assigned staff, schedule, break time, or status."
      >
        <form onSubmit={saveEditShift} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Employee</label>
              <select
                value={editShiftUserId}
                onChange={(e) => setEditShiftUserId(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-sm"
              >
                {staff.map((s) => (
                  <option key={s.user_id} value={s.user_id}>
                    {s.full_name || s.email}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Role</label>
              <select
                value={editShiftRole}
                onChange={(e) => setEditShiftRole(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-sm capitalize"
              >
                <option value="owner">owner</option>
                {ASSIGNABLE_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Start</label>
              <input
                required
                type="datetime-local"
                value={editShiftStart}
                onChange={(e) => setEditShiftStart(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">End</label>
              <input
                required
                type="datetime-local"
                value={editShiftEnd}
                onChange={(e) => setEditShiftEnd(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-2.5 text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Break (minutes)</label>
              <input
                type="number"
                min={0}
                max={480}
                value={editShiftBreak}
                onChange={(e) => setEditShiftBreak(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Status</label>
              <select
                value={editShiftStatus}
                onChange={(e) => setEditShiftStatus(e.target.value as ShiftStatus)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] bg-[var(--bg-cell)] px-2.5 text-sm capitalize"
              >
                {SHIFT_STATUSES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--separator)] pt-4">
            <button
              type="button"
              onClick={() => setEditingShift(null)}
              className="h-9 rounded-lg border border-[var(--separator)] px-4 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingShiftEdit}
              className="h-9 rounded-lg bg-[var(--accent-fill)] px-4 text-xs font-semibold text-white hover:brightness-105 disabled:opacity-60"
            >
              {savingShiftEdit ? 'Saving...' : 'Save Shift'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Attendance Modal */}
      <Modal
        open={Boolean(editingAtt)}
        onClose={() => setEditingAtt(null)}
        title="Edit Attendance Log"
        subtitle={`Adjust clock-in/out times for ${editingAtt?.full_name || 'staff member'}.`}
      >
        <form onSubmit={saveEditAttendance} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Clock In</label>
              <input
                required
                type="datetime-local"
                value={editAttIn}
                onChange={(e) => setEditAttIn(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--label-2)]">Clock Out (optional)</label>
              <input
                type="datetime-local"
                value={editAttOut}
                onChange={(e) => setEditAttOut(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-2.5 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--label-2)]">Adjustment Reason</label>
            <input
              value={editAttReason}
              onChange={(e) => setEditAttReason(e.target.value)}
              placeholder="e.g. Forgot to clock out at close"
              className="mt-1 h-9 w-full rounded-lg border border-[var(--separator)] px-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--separator)] pt-4">
            <button
              type="button"
              onClick={() => setEditingAtt(null)}
              className="h-9 rounded-lg border border-[var(--separator)] px-4 text-xs font-semibold text-[var(--label)] hover:bg-[var(--fill-2)]/55"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingAttEdit}
              className="h-9 rounded-lg bg-[var(--accent-fill)] px-4 text-xs font-semibold text-white hover:brightness-105 disabled:opacity-60"
            >
              {savingAttEdit ? 'Saving...' : 'Save Log'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
