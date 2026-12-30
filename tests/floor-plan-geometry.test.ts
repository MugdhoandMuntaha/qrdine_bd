import { describe, it, expect } from 'vitest';
import {
  alignSelection,
  clampRotatedPos,
  computeAngleFromPointer,
  computeWallDrawGeometry,
  distributeSelection,
  getSelectionBounds,
  itemsInMarquee,
  matchSelectionSize,
  rotatedHalfExtents,
} from '../packages/ui/src/restaurant/floor-plan/geometry';
import type { FloorFixture, FloorTable, LayoutSnapshot } from '../packages/ui/src/restaurant/floor-plan/types';

function makeTable(id: string): FloorTable {
  return {
    id,
    zone_id: null,
    table_number: id.toUpperCase(),
    display_name: `Table ${id}`,
    seats_count: 4,
    shape: 'square',
    status: 'available',
    pos_x: 0,
    pos_y: 0,
    width: 100,
    height: 100,
    rotation_deg: 0,
    assigned_waiter_user_id: null,
    waiter_name: null,
    waiter_email: null,
    opaque_code: null,
    token_version: 1,
  };
}

function makeFixture(id: string): FloorFixture {
  return {
    id,
    zone_id: null,
    kind: 'wall',
    label: 'Wall',
    pos_x: 0,
    pos_y: 0,
    width: 100,
    height: 14,
    rotation_deg: 0,
  };
}

describe('Floor Plan Studio Geometry Engine', () => {
  it('computes rotated bounding extents accurately', () => {
    const ext0 = rotatedHalfExtents(100, 40, 0);
    expect(ext0.halfW).toBeCloseTo(50);
    expect(ext0.halfH).toBeCloseTo(20);

    const ext90 = rotatedHalfExtents(100, 40, 90);
    expect(ext90.halfW).toBeCloseTo(20);
    expect(ext90.halfH).toBeCloseTo(50);
  });

  it('clamps rotated positions within the 960x600 artboard', () => {
    const pLeft = clampRotatedPos(-40, 100, 100, 100, 0);
    expect(pLeft.x).toBe(0);
    expect(pLeft.y).toBe(100);

    const pRight = clampRotatedPos(950, 580, 100, 100, 0);
    expect(pRight.x).toBe(860);
    expect(pRight.y).toBe(500);
  });

  it('selects only visible and unlocked items inside marquee box', () => {
    const tables = [makeTable('t1'), makeTable('t2'), makeTable('t3')];
    const fixtures = [makeFixture('f1')];
    const draft: LayoutSnapshot = {
      tables: {
        t1: { x: 50, y: 50, w: 80, h: 80, r: 0 },
        t2: { x: 180, y: 60, w: 80, h: 80, r: 0 },
        t3: { x: 500, y: 300, w: 80, h: 80, r: 0 },
      },
      fixtures: {
        f1: { x: 100, y: 200, w: 120, h: 14, r: 0 },
      },
    };
    const found = itemsInMarquee(
      { x: 40, y: 40, w: 250, h: 200 },
      tables,
      fixtures,
      draft,
      { 'table:t2': { hidden: true }, 'fixture:f1': { locked: true } }
    );
    expect(found).toEqual([{ kind: 'table', id: 't1' }]);
  });

  it('computes union selection bounds across multiple items', () => {
    const draft: LayoutSnapshot = {
      tables: {
        t1: { x: 100, y: 80, w: 80, h: 60, r: 0 },
        t2: { x: 250, y: 120, w: 100, h: 100, r: 0 },
      },
      fixtures: {},
    };
    const bounds = getSelectionBounds(
      [
        { kind: 'table', id: 't1' },
        { kind: 'table', id: 't2' },
      ],
      draft
    );
    expect(bounds).not.toBeNull();
    expect(bounds!.left).toBe(100);
    expect(bounds!.top).toBe(80);
    expect(bounds!.right).toBe(350);
    expect(bounds!.bottom).toBe(220);
  });

  it('aligns single selection to artboard and multi-selection to each other', () => {
    const draft: LayoutSnapshot = {
      tables: {
        t1: { x: 100, y: 50, w: 80, h: 80, r: 0 },
        t2: { x: 260, y: 180, w: 100, h: 60, r: 0 },
      },
      fixtures: {},
    };

    const singleCenter = alignSelection([{ kind: 'table', id: 't1' }], draft, 'centerH');
    expect(singleCenter.tables.t1.x).toBe(440); // (960 - 80)/2

    const multiLeft = alignSelection(
      [
        { kind: 'table', id: 't1' },
        { kind: 'table', id: 't2' },
      ],
      draft,
      'left'
    );
    expect(multiLeft.tables.t1.x).toBe(100);
    expect(multiLeft.tables.t2.x).toBe(100);
  });

  it('distributes 3+ items evenly horizontally and vertically', () => {
    const draft: LayoutSnapshot = {
      tables: {
        t1: { x: 100, y: 100, w: 60, h: 60, r: 0 },
        t2: { x: 180, y: 140, w: 60, h: 60, r: 0 },
        t3: { x: 400, y: 340, w: 60, h: 60, r: 0 },
      },
      fixtures: {},
    };
    const resH = distributeSelection(
      [
        { kind: 'table', id: 't1' },
        { kind: 'table', id: 't2' },
        { kind: 'table', id: 't3' },
      ],
      draft,
      'h'
    );
    expect(resH.tables.t1.x).toBe(100);
    expect(resH.tables.t2.x).toBe(250);
    expect(resH.tables.t3.x).toBe(400);

    const resV = distributeSelection(
      [
        { kind: 'table', id: 't1' },
        { kind: 'table', id: 't2' },
        { kind: 'table', id: 't3' },
      ],
      draft,
      'v'
    );
    expect(resV.tables.t1.y).toBe(100);
    expect(resV.tables.t2.y).toBe(220);
    expect(resV.tables.t3.y).toBe(340);
  });

  it('matches size while clamping tables to API Zod bounds (48..400)', () => {
    const draft: LayoutSnapshot = {
      tables: {
        t1: { x: 200, y: 200, w: 100, h: 100, r: 0 },
      },
      fixtures: {
        f1: { x: 100, y: 100, w: 600, h: 20, r: 0 },
      },
    };
    const res = matchSelectionSize(
      [
        { kind: 'fixture', id: 'f1' },
        { kind: 'table', id: 't1' },
      ],
      draft,
      'both'
    );
    expect(res.tables.t1.w).toBe(400); // clamped max
    expect(res.tables.t1.h).toBe(48); // clamped min
  });

  it('computes wall line geometry and Shift-45° angle snapping', () => {
    const wall = computeWallDrawGeometry(100, 100, 200, 200, 'wall', 0, true);
    expect(wall.r).toBe(45);
    expect(wall.h).toBe(14);
    expect(wall.w).toBe(Math.round(Math.hypot(100, 100)));

    const kitchen = computeWallDrawGeometry(120, 80, 320, 180, 'kitchen', 0, false);
    expect(kitchen.r).toBe(0);
    expect(kitchen.w).toBe(200);
    expect(kitchen.h).toBe(100);
  });

  it('computes interactive rotation handle angle with Shift 15° snap', () => {
    expect(computeAngleFromPointer(100, 100, 100, 0, false)).toBe(0); // straight up
    expect(computeAngleFromPointer(100, 100, 200, 100, false)).toBe(90); // right
    expect(computeAngleFromPointer(100, 100, 100, 200, false)).toBe(180); // down
    expect(computeAngleFromPointer(100, 100, 0, 100, false)).toBe(270); // left
    expect(computeAngleFromPointer(100, 100, 120, 0, true)).toBe(15); // snapped near 11° -> 15°
  });
});
