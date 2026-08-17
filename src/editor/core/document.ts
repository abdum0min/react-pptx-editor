/**
 * Pure document operations: `(Presentation, args) => Presentation`.
 *
 * No React, no store, no side effects — which is what makes them testable
 * without mounting anything. `createEditor` composes these with history and
 * selection; the original had this logic inlined in Zustand actions, where
 * every mutation implicitly targeted `currentSlideId` and could not be tested
 * in isolation.
 */

import { PASTE_OFFSET, createId } from '../model/defaults';
import { createSlide } from '../model/factory';
import type { Presentation, Slide, SlideElement } from '../model/types';
import { rotatedBounds, unionRect } from '../geometry/bounds';

export type ReorderMode = 'front' | 'forward' | 'backward' | 'back';
export type AlignMode = 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom';
export type DistributeAxis = 'x' | 'y';

/* ── lookups ────────────────────────────────────────────────────────────── */

export function findSlide(p: Presentation, slideId: string): Slide | undefined {
  return p.slides.find((s) => s.id === slideId);
}

export function slideIndex(p: Presentation, slideId: string): number {
  return p.slides.findIndex((s) => s.id === slideId);
}

export function findElement(
  p: Presentation,
  elementId: string,
): { slide: Slide; element: SlideElement } | undefined {
  for (const slide of p.slides) {
    const element = slide.elements.find((e) => e.id === elementId);
    if (element) return { slide, element };
  }
  return undefined;
}

/** The slide that owns `elementId`, or undefined. */
export function slideOf(p: Presentation, elementId: string): Slide | undefined {
  return findElement(p, elementId)?.slide;
}

function mapSlide(p: Presentation, slideId: string, fn: (slide: Slide) => Slide): Presentation {
  let changed = false;
  const slides = p.slides.map((s) => {
    if (s.id !== slideId) return s;
    changed = true;
    return fn(s);
  });
  return changed ? { ...p, slides } : p;
}

/* ── slides ─────────────────────────────────────────────────────────────── */

export interface AddSlideOptions {
  /** Insert after this slide. Defaults to the end of the deck. */
  afterSlideId?: string;
  background?: string;
  elements?: SlideElement[];
  id?: string;
}

export function addSlide(p: Presentation, options: AddSlideOptions = {}): { presentation: Presentation; slideId: string } {
  const slide: Slide = {
    ...createSlide(options.background ?? p.theme.backgroundColor, options.elements ?? []),
    ...(options.id ? { id: options.id } : {}),
  };

  const slides = [...p.slides];
  const at = options.afterSlideId ? slideIndex(p, options.afterSlideId) : -1;
  if (at >= 0) slides.splice(at + 1, 0, slide);
  else slides.push(slide);

  return { presentation: { ...p, slides }, slideId: slide.id };
}

/** Removing the last remaining slide is a no-op — the editor always has one. */
export function removeSlide(p: Presentation, slideId: string): Presentation {
  if (p.slides.length <= 1) return p;
  const slides = p.slides.filter((s) => s.id !== slideId);
  return slides.length === p.slides.length ? p : { ...p, slides };
}

export function duplicateSlide(
  p: Presentation,
  slideId: string,
): { presentation: Presentation; slideId: string } {
  const index = slideIndex(p, slideId);
  const source = p.slides[index];
  if (!source) return { presentation: p, slideId };

  const copy: Slide = {
    ...source,
    id: createId(),
    // New IDs throughout: sharing element IDs across slides would break
    // selection and hit-testing.
    elements: source.elements.map((el) => ({ ...el, id: createId() })),
  };

  const slides = [...p.slides];
  slides.splice(index + 1, 0, copy);
  return { presentation: { ...p, slides }, slideId: copy.id };
}

export function moveSlide(p: Presentation, from: number, to: number): Presentation {
  if (from === to) return p;
  if (from < 0 || from >= p.slides.length) return p;
  const clamped = Math.max(0, Math.min(p.slides.length - 1, to));
  const slides = [...p.slides];
  const [moved] = slides.splice(from, 1);
  if (!moved) return p;
  slides.splice(clamped, 0, moved);
  return { ...p, slides };
}

export function updateSlide(p: Presentation, slideId: string, patch: Partial<Omit<Slide, 'id'>>): Presentation {
  return mapSlide(p, slideId, (s) => ({ ...s, ...patch }));
}

/* ── elements ───────────────────────────────────────────────────────────── */

/** Next z-index above everything currently on the slide. */
export function nextZIndex(slide: Slide): number {
  return slide.elements.reduce((max, el) => Math.max(max, el.zIndex), -1) + 1;
}

export function addElements(p: Presentation, slideId: string, elements: SlideElement[]): Presentation {
  if (elements.length === 0) return p;
  return mapSlide(p, slideId, (slide) => {
    // Newly added elements always land on top, in the order given.
    let z = nextZIndex(slide);
    const added = elements.map((el) => ({ ...el, zIndex: z++ }));
    return { ...slide, elements: [...slide.elements, ...added] };
  });
}

export type ElementPatch = Partial<Omit<SlideElement, 'id' | 'type' | 'content'>> & {
  content?: Record<string, unknown>;
};

/**
 * Patch elements wherever they live. Unlike the original `updateElement`, this
 * is not implicitly scoped to the current slide, so multi-slide operations and
 * undo-restored selections behave correctly.
 */
export function updateElements(p: Presentation, ids: string[], patch: ElementPatch): Presentation {
  if (ids.length === 0) return p;
  const idSet = new Set(ids);
  let changed = false;

  const slides = p.slides.map((slide) => {
    if (!slide.elements.some((el) => idSet.has(el.id))) return slide;
    changed = true;
    return {
      ...slide,
      elements: slide.elements.map((el) => {
        if (!idSet.has(el.id)) return el;
        const { content, ...rest } = patch;
        // `content` is merged, not replaced, so a caller can patch one field.
        // The cast is contained here: the discriminated union guarantees the
        // element's own content type, and callers pass partials of it.
        const merged = content
          ? ({ ...el, ...rest, content: { ...el.content, ...content } } as SlideElement)
          : ({ ...el, ...rest } as SlideElement);
        return merged;
      }),
    };
  });

  return changed ? { ...p, slides } : p;
}

export function translateElements(p: Presentation, ids: string[], dx: number, dy: number): Presentation {
  if (ids.length === 0 || (dx === 0 && dy === 0)) return p;
  const idSet = new Set(ids);
  let changed = false;

  const slides = p.slides.map((slide) => {
    if (!slide.elements.some((el) => idSet.has(el.id))) return slide;
    changed = true;
    return {
      ...slide,
      elements: slide.elements.map((el) =>
        idSet.has(el.id) ? { ...el, x: el.x + dx, y: el.y + dy } : el,
      ),
    };
  });

  return changed ? { ...p, slides } : p;
}

export function removeElements(p: Presentation, ids: string[]): Presentation {
  if (ids.length === 0) return p;
  const idSet = new Set(ids);
  let changed = false;

  const slides = p.slides.map((slide) => {
    const elements = slide.elements.filter((el) => !idSet.has(el.id));
    if (elements.length === slide.elements.length) return slide;
    changed = true;
    return { ...slide, elements };
  });

  return changed ? { ...p, slides } : p;
}

export function duplicateElements(
  p: Presentation,
  ids: string[],
  offset = PASTE_OFFSET,
): { presentation: Presentation; ids: string[] } {
  if (ids.length === 0) return { presentation: p, ids: [] };
  const idSet = new Set(ids);
  const newIds: string[] = [];

  const slides = p.slides.map((slide) => {
    const sources = slide.elements.filter((el) => idSet.has(el.id));
    if (sources.length === 0) return slide;

    let z = nextZIndex(slide);
    const copies = sources.map((el) => {
      const copy: SlideElement = {
        ...el,
        id: createId(),
        x: el.x + offset,
        y: el.y + offset,
        zIndex: z++,
      };
      newIds.push(copy.id);
      return copy;
    });

    return { ...slide, elements: [...slide.elements, ...copies] };
  });

  return { presentation: { ...p, slides }, ids: newIds };
}

/* ── z-order ────────────────────────────────────────────────────────────── */

/**
 * Reordering rewrites the whole slide's z-indices into a dense 0..n-1 range.
 * The original nudged individual numbers, which drifted apart over time and
 * could produce ties that made paint order depend on array position.
 */
export function reorderElements(p: Presentation, ids: string[], mode: ReorderMode): Presentation {
  if (ids.length === 0) return p;
  const idSet = new Set(ids);
  let changed = false;

  const slides = p.slides.map((slide) => {
    const moving = slide.elements.filter((el) => idSet.has(el.id));
    if (moving.length === 0) return slide;
    changed = true;

    const ordered = [...slide.elements].sort((a, b) => a.zIndex - b.zIndex);
    const movingSet = new Set(moving.map((el) => el.id));
    const rest = ordered.filter((el) => !movingSet.has(el.id));
    const picked = ordered.filter((el) => movingSet.has(el.id));

    let result: SlideElement[];

    switch (mode) {
      case 'front':
        result = [...rest, ...picked];
        break;
      case 'back':
        result = [...picked, ...rest];
        break;
      case 'forward': {
        result = [...ordered];
        // Walk from the top so a contiguous block moves as a unit.
        for (let i = result.length - 2; i >= 0; i--) {
          const current = result[i];
          const above = result[i + 1];
          if (current && above && movingSet.has(current.id) && !movingSet.has(above.id)) {
            result[i] = above;
            result[i + 1] = current;
          }
        }
        break;
      }
      case 'backward': {
        result = [...ordered];
        for (let i = 1; i < result.length; i++) {
          const current = result[i];
          const below = result[i - 1];
          if (current && below && movingSet.has(current.id) && !movingSet.has(below.id)) {
            result[i] = below;
            result[i - 1] = current;
          }
        }
        break;
      }
    }

    const zByIndex = new Map(result.map((el, i) => [el.id, i]));
    return {
      ...slide,
      elements: slide.elements.map((el) => ({ ...el, zIndex: zByIndex.get(el.id) ?? el.zIndex })),
    };
  });

  return changed ? { ...p, slides } : p;
}

/* ── align & distribute ─────────────────────────────────────────────────── */

/**
 * Align to the selection's bounding box when several elements are selected,
 * or to the slide when only one is. Rotated elements align by their visual
 * (rotated) bounds, which is what the user sees.
 */
export function alignElements(p: Presentation, ids: string[], mode: AlignMode): Presentation {
  if (ids.length === 0) return p;

  const targets: SlideElement[] = [];
  for (const slide of p.slides) {
    for (const el of slide.elements) if (ids.includes(el.id)) targets.push(el);
  }
  if (targets.length === 0) return p;

  const frame =
    targets.length > 1
      ? unionRect(targets.map(rotatedBounds))
      : { x: 0, y: 0, width: p.width, height: p.height };
  if (!frame) return p;

  const deltas = new Map<string, { dx: number; dy: number }>();

  for (const el of targets) {
    const b = rotatedBounds(el);
    let dx = 0;
    let dy = 0;
    switch (mode) {
      case 'left':
        dx = frame.x - b.x;
        break;
      case 'center-x':
        dx = frame.x + frame.width / 2 - (b.x + b.width / 2);
        break;
      case 'right':
        dx = frame.x + frame.width - (b.x + b.width);
        break;
      case 'top':
        dy = frame.y - b.y;
        break;
      case 'center-y':
        dy = frame.y + frame.height / 2 - (b.y + b.height / 2);
        break;
      case 'bottom':
        dy = frame.y + frame.height - (b.y + b.height);
        break;
    }
    if (dx !== 0 || dy !== 0) deltas.set(el.id, { dx, dy });
  }

  if (deltas.size === 0) return p;

  return {
    ...p,
    slides: p.slides.map((slide) => ({
      ...slide,
      elements: slide.elements.map((el) => {
        const d = deltas.get(el.id);
        return d ? { ...el, x: el.x + d.dx, y: el.y + d.dy } : el;
      }),
    })),
  };
}

/** Even spacing between the outermost two elements. Needs at least three. */
export function distributeElements(p: Presentation, ids: string[], axis: DistributeAxis): Presentation {
  const targets: SlideElement[] = [];
  for (const slide of p.slides) {
    for (const el of slide.elements) if (ids.includes(el.id)) targets.push(el);
  }
  if (targets.length < 3) return p;

  const measured = targets
    .map((el) => ({ el, bounds: rotatedBounds(el) }))
    .sort((a, b) => (axis === 'x' ? a.bounds.x - b.bounds.x : a.bounds.y - b.bounds.y));

  const first = measured[0];
  const last = measured[measured.length - 1];
  if (!first || !last) return p;

  const span =
    axis === 'x'
      ? last.bounds.x + last.bounds.width - first.bounds.x
      : last.bounds.y + last.bounds.height - first.bounds.y;
  const used = measured.reduce(
    (sum, m) => sum + (axis === 'x' ? m.bounds.width : m.bounds.height),
    0,
  );
  const gap = (span - used) / (measured.length - 1);

  const deltas = new Map<string, number>();
  let cursor = axis === 'x' ? first.bounds.x : first.bounds.y;

  for (const m of measured) {
    const current = axis === 'x' ? m.bounds.x : m.bounds.y;
    const delta = cursor - current;
    if (delta !== 0) deltas.set(m.el.id, delta);
    cursor += (axis === 'x' ? m.bounds.width : m.bounds.height) + gap;
  }

  if (deltas.size === 0) return p;

  return {
    ...p,
    slides: p.slides.map((slide) => ({
      ...slide,
      elements: slide.elements.map((el) => {
        const d = deltas.get(el.id);
        if (d === undefined) return el;
        return axis === 'x' ? { ...el, x: el.x + d } : { ...el, y: el.y + d };
      }),
    })),
  };
}
