/**
 * The presentation document model.
 *
 * The JSON shape is deliberately identical to the original Soffia editor's
 * `types/schema.ts` so existing documents load without conversion. The only
 * *type-level* change is that `SlideElement` is now a discriminated union
 * instead of `{ type: ElementType; content: A | B | C }` — same runtime data,
 * but TypeScript can narrow it, which removes every `as any` cast the original
 * needed in the renderer, the toolbar and the PPTX exporter.
 *
 * Additive fields (all optional on input, filled in by `normalizePresentation`):
 *   - Presentation.version   schema version, for future migrations
 *   - Presentation.width/height  slide size — was hardcoded to 1920x1080 in
 *     seven separate files in the original.
 */

/* ── primitives ─────────────────────────────────────────────────────────── */

export type ElementType = 'text' | 'image' | 'shape';

export type FontStyle = 'normal' | 'italic';
export type TextDecoration = 'none' | 'underline' | 'line-through';
export type TextAlign = 'left' | 'center' | 'right' | 'justify';
export type VerticalAlign = 'top' | 'middle' | 'bottom';
export type ShapeType = 'rectangle' | 'circle' | 'triangle' | 'star';
export type BorderStyle = 'solid' | 'dashed' | 'dotted' | 'none';

export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Axis-aligned bounding box in slide coordinates. */
export interface Rect extends Point, Size {}

/* ── element content ────────────────────────────────────────────────────── */

export interface TextContent {
  text: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  fontWeight: string | number;
  fontStyle: FontStyle;
  textDecoration: TextDecoration;
  textAlign: TextAlign;
  verticalAlign: VerticalAlign;
  /**
   * Unitless multiplier. The original model carried both `lineHeight` and
   * `lineSpacing`; the renderer read `lineSpacing` while every producer wrote
   * `lineHeight`, so the value was silently ignored. `lineSpacing` is now
   * migrated into this field on load.
   */
  lineHeight: number;
  letterSpacing: number;
  opacity: number;
}

export interface ShapeContent {
  shapeType: ShapeType;
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  borderStyle: BorderStyle;
  borderRadius: number;
  opacity: number;
}

export interface ImageContent {
  /** https URL, `data:` URI or `blob:` URL. The editor never interprets it. */
  url: string;
  alt: string;
  borderRadius: number;
  opacity: number;
  objectFit: 'cover' | 'contain' | 'fill';
}

/* ── elements ───────────────────────────────────────────────────────────── */

export interface BaseElement {
  id: string;
  /** Top-left corner, in slide coordinates. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Degrees clockwise, about the element's centre. */
  rotation: number;
  zIndex: number;
  /** Element is visible but cannot be selected or transformed. */
  locked?: boolean;
  /** Opaque per-element bag. The editor preserves it and never reads it. */
  metadata?: Record<string, unknown>;
}

export interface TextElement extends BaseElement {
  type: 'text';
  content: TextContent;
}

export interface ImageElement extends BaseElement {
  type: 'image';
  content: ImageContent;
}

export interface ShapeElement extends BaseElement {
  type: 'shape';
  content: ShapeContent;
}

export type SlideElement = TextElement | ImageElement | ShapeElement;

/** The content type that belongs to a given element type. */
export type ContentOf<T extends ElementType> = T extends 'text'
  ? TextContent
  : T extends 'image'
    ? ImageContent
    : ShapeContent;

/* ── slides & presentation ──────────────────────────────────────────────── */

export interface Slide {
  id: string;
  /** CSS colour, or a `url(...)` / gradient string. Rendered as `background`. */
  background: string;
  elements: SlideElement[];
  /** Opaque per-slide bag, preserved across save/load. */
  metadata?: Record<string, unknown>;
}

export interface PresentationTheme {
  backgroundColor: string;
  textColor: string;
  primaryColor: string;
  fontFamily: string;
}

export const SCHEMA_VERSION = 1;

export interface Presentation {
  /** Schema version. Written by the editor, checked by `normalizePresentation`. */
  version: number;
  id: string;
  title: string;
  /** Logical slide size in editor units. Defaults to 1920x1080. */
  width: number;
  height: number;
  slides: Slide[];
  theme: PresentationTheme;
}

/**
 * A presentation as it may arrive from disk / an API: everything additive is
 * optional and gets filled in by `normalizePresentation`.
 */
export type PresentationInput = Omit<
  Partial<Presentation>,
  'slides' | 'theme'
> & {
  slides?: unknown;
  theme?: Partial<PresentationTheme>;
};
