/**
 * Element constructors.
 *
 * Replaces the original `ElementFactory` class, which mixed these primitives
 * with a dozen Soffia-specific design helpers (`createCard`, `createGlow`,
 * `createBadge`, `createBarChart`, `createPresenterProfile`). Those belong to
 * the product's template engine, not to the editor.
 */

import {
  DEFAULT_IMAGE_CONTENT,
  DEFAULT_SHAPE_CONTENT,
  DEFAULT_TEXT_CONTENT,
  createId,
} from './defaults';
import type {
  ImageContent,
  ImageElement,
  Rect,
  ShapeContent,
  ShapeElement,
  Size,
  Slide,
  SlideElement,
  TextContent,
  TextElement,
} from './types';

export interface ElementInit extends Partial<Rect> {
  id?: string;
  rotation?: number;
  zIndex?: number;
  locked?: boolean;
  metadata?: Record<string, unknown>;
}

function base(init: ElementInit, fallback: Rect) {
  return {
    id: init.id ?? createId(),
    x: init.x ?? fallback.x,
    y: init.y ?? fallback.y,
    width: init.width ?? fallback.width,
    height: init.height ?? fallback.height,
    rotation: init.rotation ?? 0,
    zIndex: init.zIndex ?? 0,
    locked: init.locked ?? false,
    ...(init.metadata ? { metadata: init.metadata } : {}),
  };
}

export function createTextElement(
  content: Partial<TextContent> = {},
  init: ElementInit = {},
): TextElement {
  return {
    ...base(init, { x: 0, y: 0, width: 800, height: 160 }),
    type: 'text',
    content: { ...DEFAULT_TEXT_CONTENT, ...content },
  };
}

export function createShapeElement(
  content: Partial<ShapeContent> = {},
  init: ElementInit = {},
): ShapeElement {
  return {
    ...base(init, { x: 0, y: 0, width: 320, height: 320 }),
    type: 'shape',
    content: { ...DEFAULT_SHAPE_CONTENT, ...content },
  };
}

export function createImageElement(
  content: Partial<ImageContent> & { url: string },
  init: ElementInit = {},
): ImageElement {
  return {
    ...base(init, { x: 0, y: 0, width: 640, height: 480 }),
    type: 'image',
    content: { ...DEFAULT_IMAGE_CONTENT, ...content },
  };
}

export function createSlide(background: string, elements: SlideElement[] = []): Slide {
  return { id: createId(), background, elements };
}

/**
 * Centre a rect of the given size on the slide, so toolbar-inserted elements
 * land somewhere visible. The original hardcoded absolute spawn coordinates
 * (800, 400) tuned for a 1920x1080 canvas.
 */
export function centeredRect(slide: Size, size: Size): Rect {
  return {
    x: Math.round((slide.width - size.width) / 2),
    y: Math.round((slide.height - size.height) / 2),
    width: size.width,
    height: size.height,
  };
}

/** Size proportional to the slide, so defaults work at any canvas size. */
export function relativeSize(slide: Size, widthRatio: number, heightRatio: number): Size {
  return {
    width: Math.round(slide.width * widthRatio),
    height: Math.round(slide.height * heightRatio),
  };
}
