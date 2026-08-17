import type {
  ImageContent,
  Presentation,
  PresentationTheme,
  ShapeContent,
  Size,
  TextContent,
} from './types';
import { SCHEMA_VERSION } from './types';

/** 16:9 at the resolution the original editor hardcoded in seven files. */
export const DEFAULT_SLIDE_SIZE: Size = { width: 1920, height: 1080 };

export const DEFAULT_THEME: PresentationTheme = {
  backgroundColor: '#FFFFFF',
  textColor: '#111827',
  primaryColor: '#3B82F6',
  fontFamily: 'Inter, system-ui, sans-serif',
};

export const DEFAULT_TEXT_CONTENT: TextContent = {
  text: '',
  fontFamily: 'Inter, system-ui, sans-serif',
  fontSize: 48,
  color: '#111827',
  fontWeight: 400,
  fontStyle: 'normal',
  textDecoration: 'none',
  textAlign: 'left',
  verticalAlign: 'top',
  lineHeight: 1.3,
  letterSpacing: 0,
  opacity: 1,
};

export const DEFAULT_SHAPE_CONTENT: ShapeContent = {
  shapeType: 'rectangle',
  fillColor: '#3B82F6',
  strokeColor: '#1E40AF',
  strokeWidth: 0,
  borderStyle: 'solid',
  borderRadius: 0,
  opacity: 1,
};

export const DEFAULT_IMAGE_CONTENT: ImageContent = {
  url: '',
  alt: '',
  borderRadius: 0,
  opacity: 1,
  objectFit: 'cover',
};

/** Offset applied to pasted / duplicated elements, in slide units. */
export const PASTE_OFFSET = 24;

/** Minimum element size a resize gesture may produce, in slide units. */
export const MIN_ELEMENT_SIZE = 16;

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback for environments without WebCrypto (older jsdom, some SSR hosts).
  return `id-${Math.random().toString(36).slice(2, 11)}${Date.now().toString(36)}`;
}

export function createEmptyPresentation(size: Size = DEFAULT_SLIDE_SIZE): Presentation {
  return {
    version: SCHEMA_VERSION,
    id: createId(),
    title: 'Untitled presentation',
    width: size.width,
    height: size.height,
    theme: { ...DEFAULT_THEME },
    slides: [
      {
        id: createId(),
        background: DEFAULT_THEME.backgroundColor,
        elements: [],
      },
    ],
  };
}
