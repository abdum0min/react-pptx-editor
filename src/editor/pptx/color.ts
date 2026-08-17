/**
 * Colour conversion for PPTX.
 *
 * Ported from the original `exportPptx.sanitizeColor` / `combineTransparency`.
 * PPTX wants an `RRGGBB` string plus a 0..100 transparency, while the document
 * carries CSS colours plus a separate 0..1 element opacity.
 */

export interface PptxColor {
  color: string;
  transparency: number;
}

const NAMED: Record<string, string> = {
  black: '000000',
  white: 'FFFFFF',
  red: 'FF0000',
  green: '008000',
  blue: '0000FF',
  yellow: 'FFFF00',
  orange: 'FFA500',
  purple: '800080',
  gray: '808080',
  grey: '808080',
  silver: 'C0C0C0',
};

const toHex = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0').toUpperCase();

/** Parse any CSS colour the editor can produce into PPTX form. */
export function toPptxColor(input: string | undefined, fallback = '000000'): PptxColor {
  if (!input) return { color: fallback, transparency: 0 };

  const value = input.trim().toLowerCase();

  if (value === 'transparent' || value === 'none') return { color: fallback, transparency: 100 };
  if (value.startsWith('url(') || value.startsWith('linear-gradient') || value.startsWith('radial-gradient')) {
    // Not representable as a solid fill — caller decides what to do.
    return { color: fallback, transparency: 100 };
  }

  if (value.startsWith('rgb')) {
    const m = value.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+))?\s*\)/);
    if (m) {
      const [, r, g, b, a] = m;
      const alpha = a === undefined ? 1 : Number(a);
      return {
        color: `${toHex(Number(r))}${toHex(Number(g))}${toHex(Number(b))}`,
        transparency: Math.round((1 - alpha) * 100),
      };
    }
  }

  let hex = value.startsWith('#') ? value.slice(1) : (NAMED[value] ?? value);

  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((c) => c + c)
      .join('');
  }

  if (hex.length === 8) {
    const alpha = parseInt(hex.slice(6, 8), 16) / 255;
    return { color: hex.slice(0, 6).toUpperCase(), transparency: Math.round((1 - alpha) * 100) };
  }

  if (hex.length === 6 && /^[0-9a-f]{6}$/i.test(hex)) {
    return { color: hex.toUpperCase(), transparency: 0 };
  }

  return { color: fallback, transparency: 0 };
}

/** Fold the element's 0..1 opacity into the colour's own transparency. */
export function combineTransparency(colorTransparency: number, opacity = 1): number {
  const visible = (1 - colorTransparency / 100) * opacity;
  return Math.min(100, Math.max(0, Math.round((1 - visible) * 100)));
}
