/**
 * Snapping and alignment guides.
 *
 * Extracted from the closure inside the original `ElementRenderer.handleDragStart`.
 * Two changes beyond the move:
 *
 *  1. The canvas edge/centre targets were hardcoded to 1420 / 790 while the
 *     canvas was 1920x1080 — leftovers from an earlier slide size, so snapping
 *     to the canvas never landed where the guide claimed. They are now derived
 *     from the actual slide size.
 *  2. The original recomputed the whole target list on every animation frame.
 *     `buildSnapTargets` is called once per gesture instead.
 */

import type { Rect, Size, SlideElement } from '../model/types';

export interface Guide {
  axis: 'x' | 'y';
  /** Position in slide coordinates. */
  position: number;
}

export interface SnapTargets {
  x: number[];
  y: number[];
}

export interface SnapResult {
  x: number;
  y: number;
  guides: Guide[];
}

export const DEFAULT_SNAP_THRESHOLD = 8;

/**
 * Candidate snap lines: each other element's leading edge, centre and trailing
 * edge on both axes, plus the slide's edges and centre.
 */
export function buildSnapTargets(others: SlideElement[], slide: Size): SnapTargets {
  const x: number[] = [0, slide.width / 2, slide.width];
  const y: number[] = [0, slide.height / 2, slide.height];

  for (const el of others) {
    x.push(el.x, el.x + el.width / 2, el.x + el.width);
    y.push(el.y, el.y + el.height / 2, el.y + el.height);
  }

  return { x, y };
}

function snapAxis(
  edges: number[],
  targets: number[],
  threshold: number,
): { delta: number; guide: number } | null {
  let best: { delta: number; guide: number; distance: number } | null = null;

  for (const target of targets) {
    for (const edge of edges) {
      const distance = Math.abs(edge - target);
      if (distance <= threshold && (best === null || distance < best.distance)) {
        best = { delta: target - edge, guide: target, distance };
      }
    }
  }

  return best ? { delta: best.delta, guide: best.guide } : null;
}

/**
 * Snap a moving rect to the nearest targets and report the guides that should
 * be drawn. `rect` is the un-snapped position; the returned x/y are snapped.
 */
export function snapRect(
  rect: Rect,
  targets: SnapTargets,
  threshold = DEFAULT_SNAP_THRESHOLD,
): SnapResult {
  const guides: Guide[] = [];

  const xEdges = [rect.x, rect.x + rect.width / 2, rect.x + rect.width];
  const yEdges = [rect.y, rect.y + rect.height / 2, rect.y + rect.height];

  const sx = snapAxis(xEdges, targets.x, threshold);
  const sy = snapAxis(yEdges, targets.y, threshold);

  if (sx) guides.push({ axis: 'x', position: sx.guide });
  if (sy) guides.push({ axis: 'y', position: sy.guide });

  return {
    x: rect.x + (sx?.delta ?? 0),
    y: rect.y + (sy?.delta ?? 0),
    guides,
  };
}
