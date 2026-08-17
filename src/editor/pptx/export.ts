/**
 * PPTX export.
 *
 * Ported from the original `utils/exportPptx.ts`. Changes made during the
 * extraction:
 *
 *  - returns a `Blob` instead of triggering a download or posting the base64
 *    to a parent iframe via the Soffia host bridge;
 *  - takes the slide size from the document rather than assuming 1920x1080;
 *  - **exports text rotation**, which the original dropped (it passed `rotate`
 *    for shapes and images but not for text);
 *  - fetches images through the asset handler, so cross-origin images behind
 *    auth no longer vanish silently from the deck;
 *  - image fetch/compress runs once per unique URL, in parallel, before
 *    writing — the original awaited each image inside nested loops.
 */

import type { AssetHandler } from '../assets/assets';
import { blobToDataUrl, defaultFetchAsset } from '../assets/assets';
import type { Presentation, SlideElement } from '../model/types';
import { combineTransparency, toPptxColor } from './color';

export interface ExportPptxOptions {
  assets?: AssetHandler;
  /** Longest edge, in pixels, that images are downscaled to. */
  maxImageSize?: number;
  /** JPEG quality for re-encoded images, 0..1. */
  imageQuality?: number;
  onWarning?: (message: string) => void;
}

/** 1 slide unit = 1/96 inch, matching CSS pixels. */
const PX_PER_INCH = 96;

type ImageMap = Map<string, string>;

async function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image could not be decoded'));
    img.src = src;
  });
}

/** Fetch, downscale and re-encode one image as a base64 data URI. */
async function prepareImage(
  url: string,
  options: Required<Pick<ExportPptxOptions, 'maxImageSize' | 'imageQuality'>> & { assets?: AssetHandler },
): Promise<string | null> {
  try {
    let src = url;

    if (!url.startsWith('data:')) {
      const fetcher = options.assets?.fetch ?? defaultFetchAsset;
      const blob = await fetcher(options.assets?.resolve ? options.assets.resolve(url) : url);
      src = await blobToDataUrl(blob);
    }

    const img = await loadImage(src);

    let { width, height } = img;
    const longest = Math.max(width, height);
    if (longest > options.maxImageSize) {
      const factor = options.maxImageSize / longest;
      width = Math.round(width * factor);
      height = Math.round(height * factor);
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return src;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    // PNG preserves the alpha channel that JPEG would flatten onto black.
    const hasAlpha = src.startsWith('data:image/png') || src.startsWith('data:image/webp');
    return hasAlpha ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', options.imageQuality);
  } catch {
    return null;
  }
}

async function collectImages(
  presentation: Presentation,
  options: Required<Pick<ExportPptxOptions, 'maxImageSize' | 'imageQuality'>> & { assets?: AssetHandler },
  onWarning?: (message: string) => void,
): Promise<ImageMap> {
  const urls = new Set<string>();
  for (const slide of presentation.slides) {
    for (const el of slide.elements) {
      if (el.type === 'image' && el.content.url) urls.add(el.content.url);
    }
    const match = slide.background.match(/url\(["']?([^"')]+)["']?\)/);
    if (match?.[1]) urls.add(match[1]);
  }

  const entries = await Promise.all(
    [...urls].map(async (url) => {
      const data = await prepareImage(url, options);
      if (!data) onWarning?.(`Image skipped: ${url.slice(0, 80)}`);
      return [url, data] as const;
    }),
  );

  const map: ImageMap = new Map();
  for (const [url, data] of entries) if (data) map.set(url, data);
  return map;
}

export async function exportToPptx(
  presentation: Presentation,
  options: ExportPptxOptions = {},
): Promise<Blob> {
  const { default: PptxGenJS } = await import('pptxgenjs');

  const settings = {
    maxImageSize: options.maxImageSize ?? 1600,
    imageQuality: options.imageQuality ?? 0.82,
    assets: options.assets,
  };

  const images = await collectImages(presentation, settings, options.onWarning);

  const pptx = new PptxGenJS();
  pptx.title = presentation.title;

  const widthIn = presentation.width / PX_PER_INCH;
  const heightIn = presentation.height / PX_PER_INCH;
  pptx.defineLayout({ name: 'EDITOR', width: widthIn, height: heightIn });
  pptx.layout = 'EDITOR';

  const toIn = {
    x: (v: number) => (v / presentation.width) * widthIn,
    y: (v: number) => (v / presentation.height) * heightIn,
  };

  const geometry = (el: SlideElement) => ({
    x: toIn.x(el.x),
    y: toIn.y(el.y),
    w: toIn.x(el.width),
    h: toIn.y(el.height),
    rotate: el.rotation || 0,
  });

  for (const slideData of presentation.slides) {
    const slide = pptx.addSlide();

    const bgMatch = slideData.background.match(/url\(["']?([^"')]+)["']?\)/);
    const bgImage = bgMatch?.[1] ? images.get(bgMatch[1]) : undefined;

    if (bgImage) {
      slide.background = { data: bgImage };
    } else {
      const bg = toPptxColor(slideData.background, 'FFFFFF');
      slide.background = { color: bg.color, transparency: bg.transparency };
    }

    // z-order is the paint order PPTX uses, so sort rather than trust the array.
    const ordered = [...slideData.elements].sort((a, b) => a.zIndex - b.zIndex);

    for (const el of ordered) {
      const geo = geometry(el);

      switch (el.type) {
        case 'text': {
          const c = el.content;
          const color = toPptxColor(c.color, '000000');
          // PPTX font sizes are points; the document stores CSS pixels.
          const fontSize = Math.max(1, Math.round(c.fontSize * (72 / PX_PER_INCH)));
          const weight = Number(c.fontWeight);
          const bold = c.fontWeight === 'bold' || (Number.isFinite(weight) && weight >= 600);

          slide.addText(c.text, {
            ...geo,
            fontSize,
            fontFace: c.fontFamily.split(',')[0]?.replace(/["']/g, '').trim() || 'Arial',
            color: color.color,
            transparency: combineTransparency(color.transparency, c.opacity),
            bold,
            italic: c.fontStyle === 'italic',
            underline: c.textDecoration === 'underline' ? { style: 'sng' } : undefined,
            strike: c.textDecoration === 'line-through',
            align: c.textAlign,
            valign: c.verticalAlign === 'middle' ? 'middle' : c.verticalAlign === 'bottom' ? 'bottom' : 'top',
            lineSpacingMultiple: c.lineHeight,
            charSpacing: c.letterSpacing || undefined,
            margin: 0,
            wrap: true,
          });
          break;
        }

        case 'shape': {
          const c = el.content;
          const fill = toPptxColor(c.fillColor, '000000');
          const hasStroke = c.borderStyle !== 'none' && c.strokeWidth > 0;
          const stroke = toPptxColor(c.strokeColor, '000000');

          const shapeType =
            c.shapeType === 'circle'
              ? pptx.ShapeType.ellipse
              : c.shapeType === 'triangle'
                ? pptx.ShapeType.triangle
                : c.shapeType === 'star'
                  ? pptx.ShapeType.star5
                  : c.borderRadius > 0
                    ? pptx.ShapeType.roundRect
                    : pptx.ShapeType.rect;

          slide.addShape(shapeType, {
            ...geo,
            fill: {
              color: fill.color,
              transparency: combineTransparency(fill.transparency, c.opacity),
            },
            line: hasStroke
              ? {
                  color: stroke.color,
                  transparency: combineTransparency(stroke.transparency, c.opacity),
                  width: c.strokeWidth,
                  dashType: c.borderStyle === 'dashed' ? 'dash' : c.borderStyle === 'dotted' ? 'sysDot' : 'solid',
                }
              : { type: 'none' },
            rectRadius:
              c.borderRadius > 0
                ? Math.min(1, c.borderRadius / Math.max(1, Math.min(el.width, el.height)))
                : undefined,
          });
          break;
        }

        case 'image': {
          const data = images.get(el.content.url);
          if (!data) break;
          slide.addImage({
            ...geo,
            data,
            transparency: Math.round((1 - el.content.opacity) * 100),
            // PPTX only offers a full circle crop, not an arbitrary radius —
            // approximate a fully-rounded element and ignore smaller radii.
            rounding: el.content.borderRadius >= Math.min(el.width, el.height) / 2,
          });
          break;
        }
      }
    }
  }

  const blob = (await pptx.write({ outputType: 'blob' })) as Blob;
  return blob;
}

/** Convenience helper for the playground and for hosts with no custom saving. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoke on the next tick so the click has definitely been processed.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
