'use client';

import React, { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';

const SHORTCUT_GROUPS = [
  {
    title: 'General',
    items: [
      { keys: ['Ctrl / Cmd', 'K'], label: 'Open Command Palette' },
      { keys: ['?'], label: 'Show Keyboard Shortcuts' },
      { keys: ['['], label: 'Collapse / Expand Sidebar' },
      { keys: ['R'], label: 'Refresh Live Data' },
      { keys: ['Esc'], label: 'Close Open Modal or Palette' },
    ],
  },
  {
    title: 'Go To Section (Press G, then key)',
    items: [
      { keys: ['G', 'O'], label: 'Overview' },
      { keys: ['G', 'D'], label: 'Orders & Approval' },
      { keys: ['G', 'M'], label: 'Menu Card' },
      { keys: ['G', 'F'], label: 'Floor Plan' },
      { keys: ['G', 'E'], label: 'Employees' },
      { keys: ['G', 'S'], label: 'Setup & Themes' },
    ],
  },
];

export function KeyboardShortcutsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard Shortcuts"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[520px] rounded-2xl border border-[var(--separator)] bg-[var(--bg-elevated)] p-6 text-[var(--label)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--separator)] pb-3">
          <div className="flex items-center gap-2.5">
            <Keyboard className="h-5 w-5 text-[var(--accent-text)]" />
            <h2 className="text-[17px] font-bold">Admin Keyboard Shortcuts</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--label-3)] hover:bg-[var(--fill-2)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-5">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <p className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[var(--label-3)]">
                {group.title}
              </p>
              <div className="divide-y divide-[var(--separator)] rounded-xl border border-[var(--separator)]">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between px-3.5 py-2.5 text-[13px]"
                  >
                    <span>{item.label}</span>
                    <div className="flex items-center gap-1">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="rounded-md border border-[var(--separator)] bg-[var(--fill-2)] px-2 py-0.5 font-mono text-[11px] font-semibold"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
