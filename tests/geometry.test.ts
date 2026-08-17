import { describe, expect, it } from 'vitest';

import { createShapeElement } from '../src/editor';
import {
  boundsOf,
  hitTest,
  rectsIntersect,
  rotatedBounds,
  rotatePoint,
} from '../src/editor/geometry/bounds';
import { DEFAULT_SNAP_THRESHOLD, buildSnapTargets, snapRect } from '../src/editor/geometry/snap';
import { angleFromCenter, resizeRect, snapAngle } from '../src/editor/geometry/transform';

const SLIDE = { width: 1920, height: 1080 };

describe('bounds', () => {
  it('detects overlap', () => {
    const a = { x: 0, y: 0, width: 10, height: 10 };
    expect(rectsIntersect(a, { x: 5, y: 5, width: 10, height: 10 })).toBe(true);
    expect(rectsIntersect(a, { x: 20, y: 0, width: 10, height: 10 })).toBe(false);
    // Touching edges do not count as overlapping.
    expect(rectsIntersect(a, { x: 10, y: 0, width: 10, height: 10 })).toBe(false);
  });

  it('unions element rects', () => {
    const bounds = boundsOf([
      createShapeElement({}, { x: 0, y: 0, width: 100, height: 50 }),
      createShapeElement({}, { x: 200, y: 100, width: 100, height: 50 }),
    ]);
    expect(bounds).toEqual({ x: 0, y: 0, width: 300, height: 150 });
  });

  it('returns null for an empty selection', () => {
    expect(boundsOf([])).toBeNull();
  });

  it('rotates a point about an origin', () => {
    const p = rotatePoint({ x: 1, y: 0 }, { x: 0, y: 0 }, 90);
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(1);
  });

  it('hit-tests a rotated element in its own frame', () => {
    // A tall, narrow box rotated 90 degrees becomes visually wide.
    const el = createShapeElement({}, { x: 0, y: 0, width: 20, height: 200, rotation: 90 });

    // Far along the visual (rotated) width, outside the unrotated box.
    expect(hitTest(el, { x: 90, y: 100 })).toBe(true);
    // Well outside in every frame.
    expect(hitTest(el, { x: 400, y: 400 })).toBe(false);
  });

  it('expands the AABB of a rotated element', () => {
    const el = createShapeElement({}, { x: 0, y: 0, width: 100, height: 10, rotation: 90 });
    const b = rotatedBounds(el);
    expect(b.width).toBeCloseTo(10);
    expect(b.height).toBeCloseTo(100);
  });
});

describe('snapping', () => {
  it('derives canvas targets from the actual slide size', () => {
    // The original hardcoded 1420 / 790 against a 1920x1080 canvas, so
    // "snap to centre" landed in the wrong place.
    const targets = buildSnapTargets([], SLIDE);
    expect(targets.x).toContain(960);
    expect(targets.x).toContain(1920);
    expect(targets.y).toContain(540);
    expect(targets.y).toContain(1080);
  });

  it('snaps to the canvas centre and reports the guide', () => {
    const targets = buildSnapTargets([], SLIDE);
    const moving = { x: 960 - 50 + 3, y: 400, width: 100, height: 100 };

    const result = snapRect(moving, targets);
    // Left edge lands on nothing, but the centre lands on 960.
    expect(result.x + 50).toBeCloseTo(960);
    expect(result.guides.some((g) => g.axis === 'x' && g.position === 960)).toBe(true);
  });

  it('snaps to a sibling edge', () => {
    const sibling = createShapeElement({}, { x: 500, y: 0, width: 100, height: 100 });
    const targets = buildSnapTargets([sibling], SLIDE);

    const result = snapRect({ x: 504, y: 300, width: 50, height: 50 }, targets);
    expect(result.x).toBe(500);
  });

  it('leaves the rect alone beyond the threshold', () => {
    const targets = buildSnapTargets([], SLIDE);
    const far = { x: 300, y: 300, width: 50, height: 50 };
    const result = snapRect(far, targets, DEFAULT_SNAP_THRESHOLD);
    expect(result.x).toBe(300);
    expect(result.guides).toHaveLength(0);
  });

  it('picks the nearest of several candidates', () => {
    const near = createShapeElement({}, { x: 502, y: 0, width: 10, height: 10 });
    const far = createShapeElement({}, { x: 507, y: 0, width: 10, height: 10 });
    const targets = buildSnapTargets([near, far], SLIDE);

    const result = snapRect({ x: 503, y: 300, width: 10, height: 10 }, targets);
    expect(result.x).toBe(502);
  });
});

describe('resize', () => {
  const start = { x: 100, y: 100, width: 200, height: 100 };

  it('grows east and keeps the west edge anchored', () => {
    const r = resizeRect(start, 'e', 50, 0);
    expect(r.x).toBe(100);
    expect(r.width).toBe(250);
  });

  it('grows west and moves the origin', () => {
    const r = resizeRect(start, 'w', -50, 0);
    expect(r.x).toBe(50);
    expect(r.width).toBe(250);
  });

  it('resizes from a corner on both axes', () => {
    const r = resizeRect(start, 'se', 50, 25);
    expect(r.width).toBe(250);
    expect(r.height).toBe(125);
  });

  it('clamps to the minimum size', () => {
    const r = resizeRect(start, 'e', -10_000, 0);
    expect(r.width).toBeGreaterThan(0);
    expect(r.width).toBeLessThanOrEqual(16);
  });

  it('preserves the aspect ratio when asked', () => {
    const r = resizeRect(start, 'se', 100, 0, 0, { preserveAspect: true });
    expect(r.width / r.height).toBeCloseTo(start.width / start.height);
  });

  it('resizes about the centre with fromCenter', () => {
    const r = resizeRect(start, 'e', 50, 0, 0, { fromCenter: true });
    const centerBefore = start.x + start.width / 2;
    expect(r.x + r.width / 2).toBeCloseTo(centerBefore);
    expect(r.width).toBe(300);
  });

  it('accounts for rotation', () => {
    // Rotated 90 degrees, a downward drag on the east handle should widen the
    // element in its own frame. The original applied the raw delta and moved
    // the element instead.
    const r = resizeRect(start, 'e', 0, 50, 90);
    expect(r.width).toBeCloseTo(250);
    expect(r.height).toBeCloseTo(100);
  });
});

describe('rotation helpers', () => {
  it('measures the angle from a centre with 0 pointing up', () => {
    expect(angleFromCenter({ x: 0, y: 0 }, { x: 0, y: -10 })).toBeCloseTo(0);
    expect(angleFromCenter({ x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(90);
    expect(angleFromCenter({ x: 0, y: 0 }, { x: 0, y: 10 })).toBeCloseTo(180);
  });

  it('snaps to a step and normalises into 0..360', () => {
    expect(snapAngle(43, 15)).toBe(45);
    expect(snapAngle(359, 15)).toBe(0);
    expect(snapAngle(-10, 15)).toBe(345);
  });
});
