'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search, X } from 'lucide-react';

export interface CommandPaletteItem {
  id: string;
  label: string;
  description?: string;
  group: string;
  shortcut?: string;
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  items,
  onClose,
}: {
  open: boolean;
  items: CommandPaletteItem[];
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].onSelect();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Admin Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 p-4 pt-[10vh] backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[580px] overflow-hidden rounded-2xl border border-[var(--separator)] bg-[var(--bg-elevated)] text-[var(--label)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--separator)] px-4 py-3">
          <Search className="h-4.5 w-4.5 shrink-0 text-[var(--label-3)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to tab, run action, or switch theme…"
            className="w-full bg-transparent text-[14px] text-[var(--label)] placeholder:text-[var(--label-3)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--label-3)] hover:bg-[var(--fill-2)] hover:text-[var(--label)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[360px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-[13px] text-[var(--label-3)]">
              No matching commands found.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.onSelect();
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    selected ? 'bg-[var(--accent-soft)] text-[var(--label)]' : 'hover:bg-[var(--fill-2)]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {Icon && <Icon className="h-4 w-4 shrink-0 text-[var(--accent-text)]" />}
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold">{item.label}</p>
                      {item.description && (
                        <p className="truncate text-[11.5px] text-[var(--label-3)]">
                          {item.group} · {item.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {item.shortcut ? (
                    <kbd className="shrink-0 rounded-md border border-[var(--separator)] bg-[var(--fill-2)] px-2 py-0.5 font-mono text-[11px] text-[var(--label-2)]">
                      {item.shortcut}
                    </kbd>
                  ) : selected ? (
                    <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-[var(--label-3)]" />
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--separator)] px-4 py-2 text-[11px] text-[var(--label-3)]">
          <span>↑↓ Navigate · Enter Select · Esc Close</span>
          <span>Ctrl+K / Cmd+K</span>
        </div>
      </div>
    </div>
  );
}
