/**
 * Load-time boundary: turn unknown JSON into a valid `Presentation`.
 *
 * The original editor had no validation at all — `loadFromBackend(data: any)`
 * accepted literally anything and malformed input surfaced as a render crash.
 * Everything that enters the editor goes through `normalizePresentation`, so
 * the rest of the codebase can assume every field is present and well-typed.
 *
 * Normalisation is lenient by design: unknown element types and unparseable
 * slides are dropped with a warning rather than throwing, because a partially
 * recoverable document is more useful than none. Use `validatePresentation`
 * when you want to know what was wrong.
 */

import {
  DEFAULT_IMAGE_CONTENT,
  DEFAULT_SHAPE_CONTENT,
  DEFAULT_SLIDE_SIZE,
  DEFAULT_TEXT_CONTENT,
  DEFAULT_THEME,
  createId,
} from './defaults';
import {
  SCHEMA_VERSION,
  type BorderStyle,
  type FontStyle,
  type ImageContent,
  type ImageElement,
  type Presentation,
  type ShapeContent,
  type ShapeElement,
  type ShapeType,
  type Slide,
  type SlideElement,
  type TextAlign,
  type TextContent,
  type TextDecoration,
  type TextElement,
  type VerticalAlign,
} from './types';

export interface ValidationIssue {
  path: string;
  message: string;
}

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const num = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

const str = (v: unknown, fallback: string): string =>
  typeof v === 'string' ? v : fallback;

const bool = (v: unknown, fallback: boolean): boolean =>
  typeof v === 'boolean' ? v : fallback;

const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

const clamp01 = (v: unknown, fallback: number): number => {
  const n = num(v, fallback);
  return Math.min(1, Math.max(0, n));
};

const FONT_STYLES = ['normal', 'italic'] as const satisfies readonly FontStyle[];
const DECORATIONS = ['none', 'underline', 'line-through'] as const satisfies readonly TextDecoration[];
const ALIGNS = ['left', 'center', 'right', 'justify'] as const satisfies readonly TextAlign[];
const V_ALIGNS = ['top', 'middle', 'bottom'] as const satisfies readonly VerticalAlign[];
const SHAPE_TYPES = ['rectangle', 'circle', 'triangle', 'star'] as const satisfies readonly ShapeType[];
const BORDER_STYLES = ['solid', 'dashed', 'dotted', 'none'] as const satisfies readonly BorderStyle[];
const OBJECT_FITS = ['cover', 'contain', 'fill'] as const;

/* ── content ────────────────────────────────────────────────────────────── */

function normalizeTextContent(raw: unknown): TextContent {
  const c = isObject(raw) ? raw : {};
  const d = DEFAULT_TEXT_CONTENT;
  return {
    text: str(c.text, d.text),
    fontFamily: str(c.fontFamily, d.fontFamily),
    fontSize: Math.max(1, num(c.fontSize, d.fontSize)),
    color: str(c.color, d.color),
    fontWeight:
      typeof c.fontWeight === 'number' || typeof c.fontWeight === 'string'
        ? c.fontWeight
        : d.fontWeight,
    fontStyle: oneOf(c.fontStyle, FONT_STYLES, d.fontStyle),
    textDecoration: oneOf(c.textDecoration, DECORATIONS, d.textDecoration),
    textAlign: oneOf(c.textAlign, ALIGNS, d.textAlign),
    verticalAlign: oneOf(c.verticalAlign, V_ALIGNS, d.verticalAlign),
    // Legacy: the original model carried both `lineHeight` and `lineSpacing`.
    // The renderer read `lineSpacing`, every producer wrote `lineHeight`.
    // Prefer whichever is present, `lineHeight` winning when both are.
    lineHeight: num(c.lineHeight, num(c.lineSpacing, d.lineHeight)),
    letterSpacing: num(c.letterSpacing, d.letterSpacing),
    opacity: clamp01(c.opacity, d.opacity),
  };
}

function normalizeShapeContent(raw: unknown): ShapeContent {
  const c = isObject(raw) ? raw : {};
  const d = DEFAULT_SHAPE_CONTENT;
  return {
    shapeType: oneOf(c.shapeType, SHAPE_TYPES, d.shapeType),
    fillColor: str(c.fillColor, d.fillColor),
    strokeColor: str(c.strokeColor, d.strokeColor),
    strokeWidth: Math.max(0, num(c.strokeWidth, d.strokeWidth)),
    borderStyle: oneOf(c.borderStyle, BORDER_STYLES, d.borderStyle),
    borderRadius: Math.max(0, num(c.borderRadius, d.borderRadius)),
    opacity: clamp01(c.opacity, d.opacity),
  };
}

function normalizeImageContent(raw: unknown): ImageContent {
  const c = isObject(raw) ? raw : {};
  const d = DEFAULT_IMAGE_CONTENT;
  return {
    url: str(c.url, d.url),
    alt: str(c.alt, d.alt),
    borderRadius: Math.max(0, num(c.borderRadius, d.borderRadius)),
    opacity: clamp01(c.opacity, d.opacity),
    objectFit: oneOf(c.objectFit, OBJECT_FITS, d.objectFit),
  };
}

/* ── elements ───────────────────────────────────────────────────────────── */

function normalizeElement(raw: unknown, index: number, issues: ValidationIssue[], path: string): SlideElement | null {
  if (!isObject(raw)) {
    issues.push({ path: `${path}[${index}]`, message: 'element is not an object' });
    return null;
  }

  const type = raw.type;
  if (type !== 'text' && type !== 'image' && type !== 'shape') {
    issues.push({
      path: `${path}[${index}]`,
      message: `unknown element type ${JSON.stringify(type)}`,
    });
    return null;
  }

  const base = {
    id: str(raw.id, createId()),
    x: num(raw.x, 0),
    y: num(raw.y, 0),
    // A zero-size element is invisible and unselectable — clamp it to something
    // the user can grab.
    width: Math.max(1, num(raw.width, 100)),
    height: Math.max(1, num(raw.height, 100)),
    rotation: num(raw.rotation, 0),
    // `?? index` rather than `|| index`: the original used `||`, which silently
    // rejected a legitimate zIndex of 0.
    zIndex: typeof raw.zIndex === 'number' && Number.isFinite(raw.zIndex) ? raw.zIndex : index,
    locked: bool(raw.locked, false),
    metadata: isObject(raw.metadata) ? raw.metadata : undefined,
  };

  switch (type) {
    case 'text':
      return { ...base, type, content: normalizeTextContent(raw.content) } satisfies TextElement;
    case 'image':
      return { ...base, type, content: normalizeImageContent(raw.content) } satisfies ImageElement;
    case 'shape':
      return { ...base, type, content: normalizeShapeContent(raw.content) } satisfies ShapeElement;
  }
}

/* ── slides ─────────────────────────────────────────────────────────────── */

function normalizeSlide(raw: unknown, index: number, issues: ValidationIssue[], fallbackBg: string): Slide {
  const s = isObject(raw) ? raw : {};
  if (!isObject(raw)) {
    issues.push({ path: `slides[${index}]`, message: 'slide is not an object' });
  }

  const rawElements = Array.isArray(s.elements) ? s.elements : [];
  if (!Array.isArray(s.elements) && s.elements !== undefined) {
    issues.push({ path: `slides[${index}].elements`, message: 'elements is not an array' });
  }

  const elements = rawElements
    .map((el, i) => normalizeElement(el, i, issues, `slides[${index}].elements`))
    .filter((el): el is SlideElement => el !== null);

  return {
    id: str(s.id, createId()),
    background: str(s.background, fallbackBg),
    elements,
    metadata: isObject(s.metadata) ? s.metadata : undefined,
  };
}

/* ── presentation ───────────────────────────────────────────────────────── */

export interface NormalizeResult {
  presentation: Presentation;
  issues: ValidationIssue[];
}

/**
 * Normalise unknown input into a valid `Presentation`, collecting everything
 * that had to be repaired or dropped.
 */
export function normalizePresentationWithIssues(raw: unknown): NormalizeResult {
  const issues: ValidationIssue[] = [];
  const p = isObject(raw) ? raw : {};

  if (!isObject(raw)) {
    issues.push({ path: '', message: 'presentation is not an object' });
  }

  const version = num(p.version, 0);
  if (version > SCHEMA_VERSION) {
    issues.push({
      path: 'version',
      message: `document version ${version} is newer than the supported version ${SCHEMA_VERSION}`,
    });
  }

  const theme = isObject(p.theme) ? p.theme : {};
  const normalizedTheme = {
    backgroundColor: str(theme.backgroundColor, DEFAULT_THEME.backgroundColor),
    textColor: str(theme.textColor, DEFAULT_THEME.textColor),
    primaryColor: str(theme.primaryColor, DEFAULT_THEME.primaryColor),
    fontFamily: str(theme.fontFamily, DEFAULT_THEME.fontFamily),
  };

  const rawSlides = Array.isArray(p.slides) ? p.slides : [];
  if (!Array.isArray(p.slides) && p.slides !== undefined) {
    issues.push({ path: 'slides', message: 'slides is not an array' });
  }

  let slides = rawSlides.map((s, i) => normalizeSlide(s, i, issues, normalizedTheme.backgroundColor));

  // A presentation with no slides is not a state the editor can render.
  if (slides.length === 0) {
    slides = [{ id: createId(), background: normalizedTheme.backgroundColor, elements: [] }];
  }

  // Slide and element IDs must be unique — duplicates make selection and
  // history ambiguous. Reassign rather than drop, so no content is lost.
  const seen = new Set<string>();
  slides = slides.map((slide, si) => {
    let id = slide.id;
    if (seen.has(id)) {
      issues.push({ path: `slides[${si}].id`, message: `duplicate slide id ${id}` });
      id = createId();
    }
    seen.add(id);

    const seenEl = new Set<string>();
    const elements = slide.elements.map((el, ei) => {
      if (!seenEl.has(el.id)) {
        seenEl.add(el.id);
        return el;
      }
      issues.push({
        path: `slides[${si}].elements[${ei}].id`,
        message: `duplicate element id ${el.id}`,
      });
      const fresh = { ...el, id: createId() };
      seenEl.add(fresh.id);
      return fresh;
    });

    return { ...slide, id, elements };
  });

  const presentation: Presentation = {
    version: SCHEMA_VERSION,
    id: str(p.id, createId()),
    title: str(p.title, 'Untitled presentation'),
    width: Math.max(1, num(p.width, DEFAULT_SLIDE_SIZE.width)),
    height: Math.max(1, num(p.height, DEFAULT_SLIDE_SIZE.height)),
    theme: normalizedTheme,
    slides,
  };

  return { presentation, issues };
}

/** Normalise unknown input into a valid `Presentation`, discarding the report. */
export function normalizePresentation(raw: unknown): Presentation {
  return normalizePresentationWithIssues(raw).presentation;
}

/** Report what is wrong with a document without loading it. */
export function validatePresentation(raw: unknown): ValidationIssue[] {
  return normalizePresentationWithIssues(raw).issues;
}

/** Parse a JSON string into a presentation. Throws only on invalid JSON. */
export function parsePresentation(json: string): Presentation {
  return normalizePresentation(JSON.parse(json) as unknown);
}

/** Serialize to a stable JSON string. */
export function serializePresentation(presentation: Presentation, pretty = false): string {
  return JSON.stringify(presentation, null, pretty ? 2 : undefined);
}

/** Structured deep clone, with a JSON fallback for older runtimes. */
export function clonePresentation(presentation: Presentation): Presentation {
  if (typeof structuredClone === 'function') return structuredClone(presentation);
  return JSON.parse(JSON.stringify(presentation)) as Presentation;
}
