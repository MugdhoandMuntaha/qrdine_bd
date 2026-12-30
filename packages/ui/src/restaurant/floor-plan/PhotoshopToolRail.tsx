'use client';

import React from 'react';
import {
  MousePointer2,
  SquareDashedMousePointer,
  Hand,
  ZoomIn,
  Armchair,
  PenTool,
  Pipette,
  Ruler,
  Magnet,
  Grid3X3,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { TOOL_META, type ToolId } from './types';

interface PhotoshopToolRailProps {
  activeTool: ToolId;
  spacePanActive: boolean;
  mode: 'live' | 'edit';
  showRulers: boolean;
  smartGuidesEnabled: boolean;
  snapStep: number;
  isFullscreen: boolean;
  onSelectTool: (tool: ToolId) => void;
  onToggleRulers: () => void;
  onToggleSmartGuides: () => void;
  onCycleSnap: () => void;
  onToggleFullscreen: () => void;
}

const TOOL_BUTTONS: Array<{
  id: ToolId;
  icon: React.ComponentType<{ className?: string }>;
  editOnly?: boolean;
}> = [
  { id: 'move', icon: MousePointer2 },
  { id: 'marquee', icon: SquareDashedMousePointer },
  { id: 'hand', icon: Hand },
  { id: 'zoom', icon: ZoomIn },
  { id: 'table', icon: Armchair, editOnly: true },
  { id: 'wall', icon: PenTool, editOnly: true },
  { id: 'eyedropper', icon: Pipette, editOnly: true },
];

export function PhotoshopToolRail({
  activeTool,
  spacePanActive,
  mode,
  showRulers,
  smartGuidesEnabled,
  snapStep,
  isFullscreen,
  onSelectTool,
  onToggleRulers,
  onToggleSmartGuides,
  onCycleSnap,
  onToggleFullscreen,
}: PhotoshopToolRailProps) {
  const effectiveTool: ToolId = spacePanActive ? 'hand' : activeTool;

  return (
    <nav
      aria-label="Floor plan tools"
      className="flex w-11 shrink-0 flex-col items-center justify-between border-r border-[var(--fp-border)] bg-[var(--fp-panel)] py-2 select-none"
    >
      <div className="flex flex-col items-center gap-1">
        {TOOL_BUTTONS.map((btn) => {
          const Icon = btn.icon;
          const meta = TOOL_META[btn.id];
          const disabled = Boolean(btn.editOnly && mode !== 'edit');
          const active = effectiveTool === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelectTool(btn.id)}
              title={`${meta.label} (${meta.shortcut})${disabled ? ' — Switch to Edit mode' : ''}`}
              aria-label={meta.label}
              aria-pressed={active}
              className={`group relative flex h-8 w-8 items-center justify-center rounded-md transition ${
                active
                  ? 'bg-[var(--fp-accent)] text-[var(--fp-accent-text)] shadow-sm'
                  : disabled
                  ? 'cursor-not-allowed text-[var(--fp-muted)]/70'
                  : 'text-[var(--fp-ink)]/85 hover:bg-[var(--fp-hover)] hover:text-[var(--fp-ink)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span
                className={`pointer-events-none absolute right-0.5 bottom-0.5 font-mono text-[8px] leading-none font-bold ${
                  active ? 'text-[var(--fp-accent-text)]/90' : disabled ? 'text-[var(--fp-muted)]/50' : 'text-[var(--fp-muted)] group-hover:text-[var(--fp-ink)]/85'
                }`}
              >
                {meta.shortcut}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-1 border-t border-[var(--fp-border)] pt-2">
        <button
          type="button"
          onClick={onToggleRulers}
          title="Toggle Rulers (Shift+R)"
          aria-pressed={showRulers}
          className={`flex h-7 w-7 items-center justify-center rounded-md transition ${
            showRulers ? 'bg-[var(--fp-hover)] text-sky-600 dark:text-sky-300' : 'text-[var(--fp-muted)] hover:bg-[var(--fp-hover)] hover:text-[var(--fp-ink)]'
          }`}
        >
          <Ruler className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleSmartGuides}
          title="Toggle Smart Alignment Guides"
          aria-pressed={smartGuidesEnabled}
          className={`flex h-7 w-7 items-center justify-center rounded-md transition ${
            smartGuidesEnabled ? 'bg-[var(--fp-hover)] text-pink-600 dark:text-pink-400' : 'text-[var(--fp-muted)] hover:bg-[var(--fp-hover)] hover:text-[var(--fp-ink)]'
          }`}
        >
          <Magnet className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onCycleSnap}
          title={`Grid Snap: ${snapStep === 0 ? 'Free' : `${snapStep}px`} (click to cycle)`}
          className={`relative flex h-7 w-7 items-center justify-center rounded-md transition ${
            snapStep > 0 ? 'bg-[var(--fp-hover)] text-[var(--badge-warning-text)]' : 'text-[var(--fp-muted)] hover:bg-[var(--fp-hover)] hover:text-[var(--fp-ink)]'
          }`}
        >
          <Grid3X3 className="h-3.5 w-3.5" />
          {snapStep > 0 && (
            <span className="pointer-events-none absolute -top-0.5 -right-0.5 rounded bg-amber-500 px-0.5 font-mono text-[7px] font-bold text-zinc-950">
              {snapStep}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'Exit Fullscreen Studio (F)' : 'Fullscreen Studio (F)'}
          aria-pressed={isFullscreen}
          className={`flex h-7 w-7 items-center justify-center rounded-md transition ${
            isFullscreen ? 'bg-[var(--fp-accent)] text-[var(--fp-accent-text)]' : 'text-[var(--fp-muted)] hover:bg-[var(--fp-hover)] hover:text-[var(--fp-ink)]'
          }`}
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>
    </nav>
  );
}
