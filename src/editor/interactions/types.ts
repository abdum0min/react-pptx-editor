import type { Guide } from '../geometry/snap';
import type { Rect } from '../model/types';

/**
 * Transient interaction state.
 *
 * Deliberately *not* in the editor store: a gesture in flight is not part of
 * the document, must not be recorded in history, and must not be observable by
 * anything that persists. The original wrote every animation frame of a
 * multi-element drag straight into the store, then snapshotted the
 * already-moved state at drag end — which is why undo after a multi-drag did
 * nothing.
 */
export interface TransientState {
  /** Live offset applied to every dragged element. */
  drag: { ids: string[]; dx: number; dy: number } | null;
  /** Live geometry for the single element being resized. */
  resize: ({ id: string } & Rect) | null;
  /** Live rotation for the single element being rotated. */
  rotate: { id: string; rotation: number } | null;
  guides: Guide[];
}

export const EMPTY_TRANSIENT: TransientState = {
  drag: null,
  resize: null,
  rotate: null,
  guides: [],
};

/** Geometry overrides for one element while a gesture is running. */
export interface GeometryOverride {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rotation?: number;
}

export function overrideFor(id: string, t: TransientState): GeometryOverride | null {
  if (t.resize && t.resize.id === id) {
    return { x: t.resize.x, y: t.resize.y, width: t.resize.width, height: t.resize.height };
  }
  if (t.rotate && t.rotate.id === id) {
    return { rotation: t.rotate.rotation };
  }
  if (t.drag && t.drag.ids.includes(id)) {
    return { x: t.drag.dx, y: t.drag.dy };
  }
  return null;
}
