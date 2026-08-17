import type { CSSProperties } from 'react';

/**
 * Theme tokens.
 *
 * The original read Soffia's global CSS custom properties (`--brand`,
 * `--accent-primary`, `--bg-panel`, ...) which only existed in the host app,
 * and shipped an `index.css` that reset `*`, set `overflow: hidden` on `body`
 * and restyled every `<button>` on the page. Tokens here are namespaced under
 * `--pe-` and applied to the editor root only, so nothing leaks.
 */
export interface EditorTheme {
  accent: string;
  surface: string;
  surfaceAlt: string;
  canvasBg: string;
  border: string;
  text: string;
  textMuted: string;
  danger: string;
  radius: string;
  fontFamily: string;
}

export const DEFAULT_THEME: EditorTheme = {
  accent: '#2563EB',
  surface: '#FFFFFF',
  surfaceAlt: '#F4F6F9',
  canvasBg: '#E4E8EE',
  border: '#DCE0E8',
  text: '#111827',
  textMuted: '#6B7280',
  danger: '#DC2626',
  radius: '8px',
  fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
};

export function themeToCssVars(theme: Partial<EditorTheme> = {}): CSSProperties {
  const t = { ...DEFAULT_THEME, ...theme };
  return {
    '--pe-accent': t.accent,
    '--pe-surface': t.surface,
    '--pe-surface-alt': t.surfaceAlt,
    '--pe-canvas-bg': t.canvasBg,
    '--pe-border': t.border,
    '--pe-text': t.text,
    '--pe-text-muted': t.textMuted,
    '--pe-danger': t.danger,
    '--pe-radius': t.radius,
    '--pe-font': t.fontFamily,
  } as CSSProperties;
}

export function resolveTheme(theme: Partial<EditorTheme> = {}): EditorTheme {
  return { ...DEFAULT_THEME, ...theme };
}
