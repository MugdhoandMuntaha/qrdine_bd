'use client';

import React, { useMemo } from 'react';
import { CANVAS_H, CANVAS_W, RULER_SIZE, type CustomGuide } from './types';

interface RulersProps {
  zoom: number;
  cursor: { x: number; y: number } | null;
  guidesCount: number;
  onStartCreateGuide: (axis: 'v' | 'h', e: React.PointerEvent) => void;
  onClearGuides: () => void;
}

export function ArtboardRulers({
  zoom,
  cursor,
  guidesCount,
  onStartCreateGuide,
  onClearGuides,
}: RulersProps) {
  const scaledW = CANVAS_W * zoom;
  const scaledH = CANVAS_H * zoom;

  const hTicks = useMemo(() => {
    const step = zoom < 0.65 ? 40 : 20;
    const major = zoom < 0.65 ? 200 : 100;
    const ticks: Array<{ pos: number; major: boolean }> = [];
    for (let x = 0; x <= CANVAS_W; x += step) {
      ticks.push({ pos: x, major: x % major === 0 });
    }
    return ticks;
  }, [zoom]);

  const vTicks = useMemo(() => {
    const step = zoom < 0.65 ? 40 : 20;
    const major = zoom < 0.65 ? 200 : 100;
    const ticks: Array<{ pos: number; major: boolean }> = [];
    for (let y = 0; y <= CANVAS_H; y += step) {
      ticks.push({ pos: y, major: y % major === 0 });
    }
    return ticks;
  }, [zoom]);

  return (
    <>
      {/* Corner px button (clears guides when present) */}
      <button
        type="button"
        onClick={() => {
          if (guidesCount > 0) onClearGuides();
        }}
        title={guidesCount > 0 ? `Clear ${guidesCount} custom guide(s)` : 'Ruler units: px (drag from rulers to add guides)'}
        style={{ width: RULER_SIZE, height: RULER_SIZE }}
        className={`absolute top-0 left-0 z-30 flex items-center justify-center border-r border-b border-[var(--fp-border)] bg-[var(--fp-panel)] font-mono text-[8px] font-bold select-none ${
          guidesCount > 0 ? 'cursor-pointer text-sky-600 dark:text-sky-300 hover:bg-[var(--fp-hover)]' : 'cursor-default text-[var(--fp-muted)]'
        }`}
      >
        {guidesCount > 0 ? '×' : 'px'}
      </button>

      {/* Top Horizontal Ruler — drag downward to create horizontal guide */}
      <div
        onPointerDown={(e) => onStartCreateGuide('h', e)}
        title="Drag down to add a horizontal guide"
        style={{ left: RULER_SIZE, top: 0, width: scaledW, height: RULER_SIZE }}
        className="absolute z-20 cursor-row-resize overflow-hidden border-b border-[var(--fp-border)] bg-[var(--fp-ruler-bg)] select-none"
      >
        {hTicks.map((t) => (
          <div
            key={t.pos}
            style={{ left: t.pos * zoom }}
            className={`absolute bottom-0 border-l ${
              t.major ? 'h-3 border-[var(--fp-ruler-tick)]' : 'h-1.5 border-[var(--fp-ruler-tick)]/50'
            }`}
          >
            {t.major && (
              <span className="absolute -top-2.5 left-0.5 font-mono text-[8px] leading-none text-[var(--fp-muted)] tabular-nums">
                {t.pos}
              </span>
            )}
          </div>
        ))}
        {cursor && cursor.x >= 0 && cursor.x <= CANVAS_W && (
          <div
            style={{ left: cursor.x * zoom }}
            className="pointer-events-none absolute inset-y-0 w-px bg-[#00e5ff]"
          />
        )}
      </div>

      {/* Left Vertical Ruler — drag right to create vertical guide */}
      <div
        onPointerDown={(e) => onStartCreateGuide('v', e)}
        title="Drag right to add a vertical guide"
        style={{ left: 0, top: RULER_SIZE, width: RULER_SIZE, height: scaledH }}
        className="absolute z-20 cursor-col-resize overflow-hidden border-r border-[var(--fp-border)] bg-[var(--fp-ruler-bg)] select-none"
      >
        {vTicks.map((t) => (
          <div
            key={t.pos}
            style={{ top: t.pos * zoom }}
            className={`absolute right-0 border-t ${
              t.major ? 'w-3 border-[var(--fp-ruler-tick)]' : 'w-1.5 border-[var(--fp-ruler-tick)]/50'
            }`}
          >
            {t.major && (
              <span
                style={{ writingMode: 'vertical-rl' }}
                className="absolute -left-2.5 top-0.5 rotate-180 font-mono text-[8px] leading-none text-[var(--fp-muted)] tabular-nums"
              >
                {t.pos}
              </span>
            )}
          </div>
        ))}
        {cursor && cursor.y >= 0 && cursor.y <= CANVAS_H && (
          <div
            style={{ top: cursor.y * zoom }}
            className="pointer-events-none absolute inset-x-0 h-px bg-[#00e5ff]"
          />
        )}
      </div>
    </>
  );
}

interface CustomGuidesOverlayProps {
  guides: CustomGuide[];
  onStartMoveGuide: (guide: CustomGuide, e: React.PointerEvent) => void;
  onRemoveGuide: (id: string) => void;
}

export function CustomGuidesOverlay({
  guides,
  onStartMoveGuide,
  onRemoveGuide,
}: CustomGuidesOverlayProps) {
  return (
    <>
      {guides.map((g) =>
        g.axis === 'v' ? (
          <div
            key={g.id}
            onPointerDown={(e) => onStartMoveGuide(g, e)}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onRemoveGuide(g.id);
            }}
            style={{ left: g.pos }}
            title={`Guide X=${g.pos}px (drag to move, double-click to remove)`}
            className="group absolute inset-y-0 z-30 -ml-1 w-2 cursor-col-resize"
          >
            <div className="pointer-events-none mx-auto h-full w-px bg-[#00d8ff]/85 group-hover:w-[1.5px] group-hover:bg-[#38bdf8]" />
          </div>
        ) : (
          <div
            key={g.id}
            onPointerDown={(e) => onStartMoveGuide(g, e)}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onRemoveGuide(g.id);
            }}
            style={{ top: g.pos }}
            title={`Guide Y=${g.pos}px (drag to move, double-click to remove)`}
            className="group absolute inset-x-0 z-30 -mt-1 h-2 cursor-row-resize"
          >
            <div className="pointer-events-none my-auto mt-[3px] h-px w-full bg-[#00d8ff]/85 group-hover:h-[1.5px] group-hover:bg-[#38bdf8]" />
          </div>
        )
      )}
    </>
  );
}
