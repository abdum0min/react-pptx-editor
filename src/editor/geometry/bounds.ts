import type { Point, Rect, SlideElement } from '../model/types';

export function elementRect(el: SlideElement): Rect {
  return { x: el.x, y: el.y, width: el.width, height: el.height };
}

export function rectCenter(r: Rect): Point {
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

/** Axis-aligned union of several rects. Returns null for an empty list. */
export function unionRect(rects: Rect[]): Rect | null {
  if (rects.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function boundsOf(elements: SlideElement[]): Rect | null {
  return unionRect(elements.map(elementRect));
}

/** Standard AABB overlap. Used by marquee selection. */
export function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export function rectContainsPoint(r: Rect, p: Point): boolean {
  return p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
}

const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Rotate `p` around `origin` by `deg` degrees clockwise. */
export function rotatePoint(p: Point, origin: Point, deg: number): Point {
  if (deg === 0) return p;
  const rad = toRad(deg);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  return {
    x: origin.x + dx * cos - dy * sin,
    y: origin.y + dx * sin + dy * cos,
  };
}

/**
 * Hit-test a point against an element, accounting for rotation: rotate the
 * point back into the element's local frame and do a plain AABB test.
 */
export function hitTest(el: SlideElement, p: Point): boolean {
  const rect = elementRect(el);
  if (!el.rotation) return rectContainsPoint(rect, p);
  const local = rotatePoint(p, rectCenter(rect), -el.rotation);
  return rectContainsPoint(rect, local);
}

/** The four corners of an element after rotation, in slide coordinates. */
export function rotatedCorners(el: SlideElement): Point[] {
  const c = rectCenter(elementRect(el));
  const corners: Point[] = [
    { x: el.x, y: el.y },
    { x: el.x + el.width, y: el.y },
    { x: el.x + el.width, y: el.y + el.height },
    { x: el.x, y: el.y + el.height },
  ];
  if (!el.rotation) return corners;
  return corners.map((p) => rotatePoint(p, c, el.rotation));
}

/** AABB that encloses a rotated element — what selection and align operate on. */
export function rotatedBounds(el: SlideElement): Rect {
  if (!el.rotation) return elementRect(el);
  const pts = rotatedCorners(el);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return { x: minX, y: minY, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY };
}
