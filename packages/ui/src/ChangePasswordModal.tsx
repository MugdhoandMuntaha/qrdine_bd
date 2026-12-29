'use client';

import React, { useEffect, useState } from 'react';
import { Lock, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { Modal } from './Modal';

export function ChangePasswordModal({
  open,
  forced = false,
  onClose,
  onChanged,
}: {
  open: boolean;
  forced?: boolean;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!open) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setError('');
      setSuccess('');
      setSaving(false);
    }
  }, [open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setError('New password must include at least one letter and one number.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('New password must be different from your current password.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not update password.');
        return;
      }
      setSuccess('Password changed successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onChanged?.();
      window.setTimeout(() => {
        onClose();
      }, 650);
    } catch {
      setError('Network error while changing password. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={forced ? 'Change Temporary Password' : 'Change Password'}
      subtitle="Update the password for your staff or kitchen display account."
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {forced && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/12 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-amber-800 dark:text-amber-200">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Your Restaurant Admin set a temporary password for your account. Set your own personal password now.
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-[12.5px] font-medium text-rose-700 dark:text-rose-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-[12.5px] font-medium text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <div>
          <label
            htmlFor="cp-current"
            className="mb-1.5 block text-[12.5px] font-medium text-[var(--label-2)]"
          >
            Current (or Temporary) Password
          </label>
          <input
            id="cp-current"
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Enter current password"
            className="apple-field !min-h-[42px] w-full"
          />
        </div>

        <div>
          <label
            htmlFor="cp-new"
            className="mb-1.5 block text-[12.5px] font-medium text-[var(--label-2)]"
          >
            New Password
          </label>
          <input
            id="cp-new"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Enter new password"
            className="apple-field !min-h-[42px] w-full"
          />
          <p className="mt-1 text-[11.5px] text-[var(--label-2)]">
            8+ characters with at least one letter and one number.
          </p>
        </div>

        <div>
          <label
            htmlFor="cp-confirm"
            className="mb-1.5 block text-[12.5px] font-medium text-[var(--label-2)]"
          >
            Confirm New Password
          </label>
          <input
            id="cp-confirm"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            className="apple-field !min-h-[42px] w-full"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="apple-btn-secondary !min-h-[40px] !px-4"
          >
            {forced ? 'Later' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="apple-btn-primary !min-h-[40px] !px-4"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {saving ? 'Updating…' : 'Update Password'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
