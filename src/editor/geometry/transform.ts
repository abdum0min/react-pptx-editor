/**
 * Resize maths.
 *
 * The original applied raw pointer deltas straight to x/y/width/height, which
 * is correct only for an unrotated element: dragging the east handle of an
 * element rotated 90 degrees moved it vertically instead of widening it.
 * Here the delta is rotated into the element's local frame first, and the
 * resulting position is corrected so the opposite edge stays anchored.
 */

import { MIN_ELEMENT_SIZE } from '../model/defaults';
import type { Rect } from '../model/types';
import { rotatePoint } from './bounds';

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export const RESIZE_HANDLES: ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

export interface ResizeOptions {
  /** Preserve the starting aspect ratio (Shift, or an image's natural ratio). */
  preserveAspect?: boolean;
  /** Resize about the centre instead of the opposite edge (Alt). */
  fromCenter?: boolean;
  minSize?: number;
}

/**
 * @param start   the element rect when the gesture began
 * @param handle  which handle is being dragged
 * @param dx, dy  pointer delta in *slide* units (already divided by scale)
 * @param rotation the element's rotation in degrees
 */
export function resizeRect(
  start: Rect,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  rotation = 0,
  options: ResizeOptions = {},
): Rect {
  const min = options.minSize ?? MIN_ELEMENT_SIZE;

  // Move the pointer delta into the element's own (unrotated) frame.
  const local = rotatePoint({ x: dx, y: dy }, { x: 0, y: 0 }, -rotation);

  const west = handle.includes('w');
  const east = handle.includes('e');
  const north = handle.includes('n');
  const south = handle.includes('s');

  const factor = options.fromCenter ? 2 : 1;

  let width = start.width;
  let height = start.height;

  if (east) width = start.width + local.x * factor;
  if (west) width = start.width - local.x * factor;
  if (south) height = start.height + local.y * factor;
  if (north) height = start.height - local.y * factor;

  if (options.preserveAspect && start.width > 0 && start.height > 0) {
    const ratio = start.width / start.height;
    const changesX = east || west;
    const changesY = north || south;
    if (changesX && changesY) {
      // Corner handle: let the larger change drive both axes.
      if (Math.abs(width - start.width) >= Math.abs(height - start.height)) {
        height = width / ratio;
      } else {
        width = height * ratio;
      }
    } else if (changesX) {
      height = width / ratio;
    } else if (changesY) {
      width = height * ratio;
    }
  }

  width = Math.max(min, width);
  height = Math.max(min, height);

  // Keep the anchor (opposite edge, or centre) fixed. Because rotation happens
  // about the centre, the centre has to be moved explicitly in slide space.
  const startCenter = { x: start.x + start.width / 2, y: start.y + start.height / 2 };

  if (options.fromCenter) {
    return {
      x: startCenter.x - width / 2,
      y: startCenter.y - height / 2,
      width,
      height,
    };
  }

  // Local-space offset of the new centre relative to the old one.
  const localShift = {
    x: (east ? width - start.width : 0) / 2 - (west ? width - start.width : 0) / 2,
    y: (south ? height - start.height : 0) / 2 - (north ? height - start.height : 0) / 2,
  };
  const worldShift = rotatePoint(localShift, { x: 0, y: 0 }, rotation);

  const center = { x: startCenter.x + worldShift.x, y: startCenter.y + worldShift.y };

  return {
    x: center.x - width / 2,
    y: center.y - height / 2,
    width,
    height,
  };
}

/** Angle in degrees from `center` to `point`, with 0 pointing up. */
export function angleFromCenter(center: { x: number; y: number }, point: { x: number; y: number }): number {
  const deg = (Math.atan2(point.y - center.y, point.x - center.x) * 180) / Math.PI + 90;
  return deg < 0 ? deg + 360 : deg;
}

export function snapAngle(deg: number, step = 15): number {
  const snapped = Math.round(deg / step) * step;
  return ((snapped % 360) + 360) % 360;
}
