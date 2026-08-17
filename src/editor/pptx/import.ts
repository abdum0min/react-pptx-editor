/**
 * PPTX import.
 *
 * Ported from the original `utils/importPptx.ts`, which is a genuine
 * client-side OOXML parser and by some distance the most valuable single file
 * in the source project. Changes made during the extraction:
 *
 *  - the target canvas size is a parameter instead of a module constant, and
 *    the deck's own aspect ratio is preserved rather than stretched to 16:9;
 *  - the font-size conversion is fixed. The original computed
 *    `(sz / 100) * EMU_PER_PT * scaleX`, mixing points, EMUs and an EMU→px
 *    scale in one expression; sizes only looked right because the factors
 *    happened to nearly cancel. Points now convert to CSS pixels directly.
 *  - it returns a full `Presentation` matching this editor's model.
 *
 * Scope is unchanged and deliberately honest: text, pictures and simple
 * autoshapes with position, size, rotation, font, weight, colour and
 * alignment. Groups, tables, charts, SmartArt, gradients, transitions and
 * animations are NOT imported.
 */

import type JSZip from 'jszip';

import { createId } from '../model/defaults';
import { normalizePresentation } from '../model/normalize';
import type {
  Presentation,
  Size,
  Slide,
  SlideElement,
  TextAlign,
} from '../model/types';

export interface ImportPptxOptions {
  title?: string;
  /**
   * Target canvas. Both dimensions are honoured when given; omit `height` and
   * it follows the deck's own aspect ratio. Omit `slideSize` entirely and the
   * size comes from the deck's `p:sldSz`.
   */
  slideSize?: { width: number; height?: number };
  onWarning?: (message: string) => void;
}

const EMU_PER_INCH = 914_400;
const PX_PER_INCH = 96;
const DEFAULT_EMU_W = 12_192_000;
const DEFAULT_EMU_H = 6_858_000;

type ColorMap = Record<string, string>;

interface Xfrm {
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
}

interface TextStyle {
  text: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string;
  font: string;
  align: TextAlign;
}

/* ── XML helpers ────────────────────────────────────────────────────────── */

/**
 * Created on first use, never at module scope. `index.ts` re-exports this
 * module statically, so a module-scope `new DOMParser()` made the whole package
 * unimportable in Node and crashed every SSR host on `import`.
 */
let parser: DOMParser | null = null;

function getParser(): DOMParser {
  parser ??= new DOMParser();
  return parser;
}

/**
 * Fail loudly at the entry point rather than inside `parseXml`, whose `catch`
 * would turn a missing DOM into a silently empty deck.
 */
function assertDomAvailable(): void {
  if (typeof DOMParser === 'undefined') {
    throw new Error(
      'importPptx requires a DOM environment (DOMParser is not available). ' +
        'Run it in the browser, or provide a DOM implementation such as jsdom.',
    );
  }
}

function parseXml(text: string): Document | null {
  if (!text) return null;
  try {
    const doc = getParser().parseFromString(text, 'application/xml');
    return doc.getElementsByTagName('parsererror').length > 0 ? null : doc;
  } catch {
    return null;
  }
}

const all = (node: Element | Document, tag: string): Element[] =>
  Array.from(node.getElementsByTagName(tag));

function directChild(node: Element, tag: string): Element | null {
  for (const child of Array.from(node.children)) if (child.tagName === tag) return child;
  return null;
}

const deepFirst = (node: Element, tag: string): Element | null =>
  node.getElementsByTagName(tag)[0] ?? null;

function normalizePath(path: string): string {
  const out: string[] = [];
  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') out.pop();
    else out.push(segment);
  }
  return out.join('/');
}

async function readText(zip: JSZip, path: string): Promise<string> {
  const file = zip.file(path.replace(/^\//, ''));
  return file ? file.async('text') : '';
}

/** Map rId → target part path for one part's `_rels` file. */
async function readRels(zip: JSZip, partPath: string): Promise<Record<string, string>> {
  const dir = partPath.substring(0, partPath.lastIndexOf('/'));
  const name = partPath.substring(partPath.lastIndexOf('/') + 1);
  const doc = parseXml(await readText(zip, `${dir}/_rels/${name}.rels`));

  const map: Record<string, string> = {};
  if (!doc) return map;

  for (const rel of all(doc, 'Relationship')) {
    const id = rel.getAttribute('Id');
    const target = rel.getAttribute('Target') ?? '';
    if (!id) continue;
    map[id] = rel.getAttribute('TargetMode') === 'External' ? target : normalizePath(`${dir}/${target}`);
  }
  return map;
}

/* ── theme colours ──────────────────────────────────────────────────────── */

function parseThemeColors(doc: Document | null): ColorMap {
  const map: ColorMap = {};
  if (!doc) return map;

  const scheme = doc.getElementsByTagName('a:clrScheme')[0];
  if (!scheme) return map;

  for (const child of Array.from(scheme.children)) {
    const name = child.tagName.replace('a:', '');
    const srgb = directChild(child, 'a:srgbClr');
    const sys = directChild(child, 'a:sysClr');
    if (srgb) map[name] = `#${srgb.getAttribute('val') ?? '000000'}`;
    else if (sys) map[name] = `#${sys.getAttribute('lastClr') ?? '000000'}`;
  }

  // OOXML aliases: tx1/bg1 point at dk1/lt1, tx2/bg2 at dk2/lt2.
  if (map.dk1) map.tx1 = map.dk1;
  if (map.lt1) map.bg1 = map.lt1;
  if (map.dk2) map.tx2 = map.dk2;
  if (map.lt2) map.bg2 = map.lt2;

  return map;
}

function resolveColor(container: Element | null, theme: ColorMap): string | null {
  if (!container) return null;

  const srgb = deepFirst(container, 'a:srgbClr');
  if (srgb) return `#${srgb.getAttribute('val') ?? '000000'}`;

  const scheme = deepFirst(container, 'a:schemeClr');
  if (scheme) {
    const val = scheme.getAttribute('val') ?? '';
    return theme[val] ?? theme[val.replace('window', '')] ?? null;
  }

  const sys = deepFirst(container, 'a:sysClr');
  if (sys) return `#${sys.getAttribute('lastClr') ?? '000000'}`;

  return null;
}

/* ── geometry ───────────────────────────────────────────────────────────── */

function parseXfrm(sp: Element, scaleX: number, scaleY: number): Xfrm | null {
  const xfrm = deepFirst(sp, 'a:xfrm');
  if (!xfrm) return null;

  const off = directChild(xfrm, 'a:off');
  const ext = directChild(xfrm, 'a:ext');
  if (!off || !ext) return null;

  const rot = xfrm.getAttribute('rot');
  return {
    x: Number(off.getAttribute('x') ?? 0) * scaleX,
    y: Number(off.getAttribute('y') ?? 0) * scaleY,
    w: Number(ext.getAttribute('cx') ?? 0) * scaleX,
    h: Number(ext.getAttribute('cy') ?? 0) * scaleY,
    // OOXML stores rotation in 60000ths of a degree.
    rot: rot ? Number(rot) / 60000 : 0,
  };
}

type PlaceholderGeometry = Record<string, Xfrm>;

const phKey = (type: string, idx: string) => `${type || 'body'}:${idx || '0'}`;

function collectPlaceholders(doc: Document | null, scaleX: number, scaleY: number): PlaceholderGeometry {
  const out: PlaceholderGeometry = {};
  if (!doc) return out;

  for (const sp of all(doc, 'p:sp')) {
    const ph = deepFirst(sp, 'p:ph');
    if (!ph) continue;
    const xfrm = parseXfrm(sp, scaleX, scaleY);
    if (!xfrm) continue;

    const type = ph.getAttribute('type') ?? 'body';
    const idx = ph.getAttribute('idx') ?? '0';
    out[phKey(type, idx)] = xfrm;
    out[type] ??= xfrm;
  }
  return out;
}

function defaultPlaceholder(type: string, size: Size): Xfrm {
  const pad = size.width * 0.0625;
  switch (type) {
    case 'title':
    case 'ctrTitle':
      return { x: pad, y: size.height * 0.1, w: size.width - pad * 2, h: size.height * 0.19, rot: 0 };
    case 'subTitle':
      return { x: pad, y: size.height * 0.31, w: size.width - pad * 2, h: size.height * 0.15, rot: 0 };
    default:
      return { x: pad, y: size.height * 0.31, w: size.width - pad * 2, h: size.height * 0.56, rot: 0 };
  }
}

/* ── text ───────────────────────────────────────────────────────────────── */

const ALIGN_MAP: Record<string, TextAlign> = {
  ctr: 'center',
  r: 'right',
  just: 'justify',
  l: 'left',
};

function parseTextBody(sp: Element, theme: ColorMap, fallbackColor: string, defaultSize: number): TextStyle | null {
  const body = deepFirst(sp, 'p:txBody');
  if (!body) return null;

  const paragraphs = all(body, 'a:p');
  if (paragraphs.length === 0) return null;

  const lines: string[] = [];
  let fontSize = 0;
  let bold = false;
  let italic = false;
  let underline = false;
  let color = '';
  let font = '';
  let align: TextAlign = 'left';
  let styleCaptured = false;

  for (const p of paragraphs) {
    const pPr = directChild(p, 'a:pPr');
    if (pPr && !styleCaptured) {
      const a = pPr.getAttribute('algn');
      if (a && ALIGN_MAP[a]) align = ALIGN_MAP[a];
    }

    const runs = all(p, 'a:r');
    let line = '';

    for (const run of runs) {
      line += directChild(run, 'a:t')?.textContent ?? '';

      // Only the first styled run drives the whole element: the model has no
      // per-run formatting, so mixing styles is not representable.
      if (styleCaptured) continue;
      const rPr = directChild(run, 'a:rPr');
      if (!rPr) continue;

      const sz = rPr.getAttribute('sz');
      // `sz` is in hundredths of a point. Points → CSS pixels is *96/72.
      if (sz) fontSize = (Number(sz) / 100) * (PX_PER_INCH / 72);

      bold = rPr.getAttribute('b') === '1';
      italic = rPr.getAttribute('i') === '1';
      const u = rPr.getAttribute('u');
      underline = !!u && u !== 'none';

      const resolved = resolveColor(directChild(rPr, 'a:solidFill'), theme);
      if (resolved) color = resolved;

      font = directChild(rPr, 'a:latin')?.getAttribute('typeface') ?? '';
      styleCaptured = true;
    }

    if (runs.length > 0 || directChild(p, 'a:br')) lines.push(line);
  }

  const text = lines.join('\n').trim();
  if (!text) return null;

  return {
    text,
    fontSize: fontSize || defaultSize,
    bold,
    italic,
    underline,
    color: color || fallbackColor,
    font: font || 'Inter, system-ui, sans-serif',
    align,
  };
}

/* ── element builders ───────────────────────────────────────────────────── */

function textElement(xf: Xfrm, style: TextStyle, z: number): SlideElement {
  return {
    id: createId(),
    type: 'text',
    x: xf.x,
    y: xf.y,
    width: Math.max(40, xf.w),
    height: Math.max(24, xf.h),
    rotation: xf.rot,
    zIndex: z,
    content: {
      text: style.text,
      fontFamily: style.font,
      fontSize: Math.round(style.fontSize),
      color: style.color,
      fontWeight: style.bold ? 700 : 400,
      fontStyle: style.italic ? 'italic' : 'normal',
      textDecoration: style.underline ? 'underline' : 'none',
      textAlign: style.align,
      verticalAlign: 'top',
      lineHeight: 1.25,
      letterSpacing: 0,
      opacity: 1,
    },
  };
}

function imageElement(xf: Xfrm, url: string, z: number): SlideElement {
  return {
    id: createId(),
    type: 'image',
    x: xf.x,
    y: xf.y,
    width: Math.max(16, xf.w),
    height: Math.max(16, xf.h),
    rotation: xf.rot,
    zIndex: z,
    content: { url, alt: '', borderRadius: 0, opacity: 1, objectFit: 'fill' },
  };
}

function shapeElement(xf: Xfrm, fill: string, preset: string, z: number): SlideElement {
  const isEllipse = preset.includes('ellipse') || preset.includes('oval') || preset.includes('circle');
  return {
    id: createId(),
    type: 'shape',
    x: xf.x,
    y: xf.y,
    width: Math.max(8, xf.w),
    height: Math.max(8, xf.h),
    rotation: xf.rot,
    zIndex: z,
    content: {
      shapeType: isEllipse ? 'circle' : preset.includes('triangle') ? 'triangle' : 'rectangle',
      fillColor: fill,
      strokeColor: 'transparent',
      strokeWidth: 0,
      borderStyle: 'none',
      borderRadius: preset.includes('round') ? 16 : 0,
      opacity: 1,
    },
  };
}

function mimeFor(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() ?? 'png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'svg') return 'image/svg+xml';
  if (ext === 'webp') return 'image/webp';
  return 'image/png';
}

/* ── slide parsing ──────────────────────────────────────────────────────── */

async function parseSlide(
  zip: JSZip,
  slidePath: string,
  theme: ColorMap,
  scaleX: number,
  scaleY: number,
  size: Size,
): Promise<Slide> {
  const doc = parseXml(await readText(zip, slidePath));
  const rels = await readRels(zip, slidePath);

  // Placeholders inherit geometry from the layout, and the layout from the master.
  let placeholders: PlaceholderGeometry = {};
  const layoutRid = Object.keys(rels).find((id) => /slideLayout/i.test(rels[id] ?? ''));
  if (layoutRid) {
    const layoutPath = rels[layoutRid] as string;
    placeholders = collectPlaceholders(parseXml(await readText(zip, layoutPath)), scaleX, scaleY);

    const layoutRels = await readRels(zip, layoutPath);
    const masterRid = Object.keys(layoutRels).find((id) => /slideMaster/i.test(layoutRels[id] ?? ''));
    if (masterRid) {
      const master = collectPlaceholders(
        parseXml(await readText(zip, layoutRels[masterRid] as string)),
        scaleX,
        scaleY,
      );
      placeholders = { ...master, ...placeholders };
    }
  }

  const elements: SlideElement[] = [];
  let z = 0;
  let background = '#FFFFFF';
  const defaultFontSize = Math.round(size.height * 0.03);

  if (doc) {
    const bg = doc.getElementsByTagName('p:bg')[0];
    if (bg) {
      const color = resolveColor(directChild(bg, 'p:bgPr') ?? bg, theme);
      if (color) background = color;
    }

    const tree = doc.getElementsByTagName('p:spTree')[0];
    if (tree) {
      for (const node of Array.from(tree.children)) {
        if (node.tagName === 'p:sp') {
          const ph = deepFirst(node, 'p:ph');
          let xf = parseXfrm(node, scaleX, scaleY);

          if (!xf && ph) {
            const type = ph.getAttribute('type') ?? 'body';
            const idx = ph.getAttribute('idx') ?? '0';
            xf = placeholders[phKey(type, idx)] ?? placeholders[type] ?? defaultPlaceholder(type, size);
          }
          if (!xf) continue;

          const phType = ph?.getAttribute('type') ?? '';
          const fallbackColor = phType === 'title' || phType === 'ctrTitle' ? '#1A1A2E' : '#222222';
          const style = parseTextBody(node, theme, fallbackColor, defaultFontSize);

          if (style) {
            elements.push(textElement(xf, style, z++));
          } else {
            const fill = resolveColor(deepFirst(node, 'a:solidFill'), theme);
            const preset = deepFirst(node, 'a:prstGeom')?.getAttribute('prst') ?? 'rect';
            if (fill) elements.push(shapeElement(xf, fill, preset, z++));
          }
        } else if (node.tagName === 'p:pic') {
          const xf = parseXfrm(node, scaleX, scaleY);
          if (!xf) continue;

          const embed = deepFirst(node, 'a:blip')?.getAttribute('r:embed');
          const target = embed ? rels[embed] : undefined;
          if (!target) continue;

          const file = zip.file(target);
          if (!file) continue;

          const base64 = await file.async('base64');
          elements.push(imageElement(xf, `data:${mimeFor(target)};base64,${base64}`, z++));
        }
        // p:graphicFrame (tables / charts) and p:grpSp (groups) are not imported.
      }
    }
  }

  return { id: createId(), background, elements };
}

/* ── public API ─────────────────────────────────────────────────────────── */

export async function importPptx(
  buffer: ArrayBuffer,
  options: ImportPptxOptions = {},
): Promise<Presentation> {
  assertDomAvailable();

  const { default: JSZipCtor } = await import('jszip');
  const zip = await JSZipCtor.loadAsync(buffer);

  const presDoc = parseXml(await readText(zip, 'ppt/presentation.xml'));
  const sldSz = presDoc?.getElementsByTagName('p:sldSz')[0];
  const emuW = Number(sldSz?.getAttribute('cx') ?? DEFAULT_EMU_W) || DEFAULT_EMU_W;
  const emuH = Number(sldSz?.getAttribute('cy') ?? DEFAULT_EMU_H) || DEFAULT_EMU_H;

  // Honour the requested width but keep the deck's own aspect ratio, so a 4:3
  // deck is not stretched into 16:9 as the original did.
  const targetWidth = options.slideSize?.width ?? Math.round((emuW / EMU_PER_INCH) * PX_PER_INCH);
  const targetHeight = options.slideSize?.height ?? Math.round(targetWidth * (emuH / emuW));
  const size: Size = { width: targetWidth, height: targetHeight };

  const scaleX = size.width / emuW;
  const scaleY = size.height / emuH;

  const themePath = Object.keys(zip.files).find((p) => /^ppt\/theme\/theme\d+\.xml$/.test(p));
  const theme = parseThemeColors(themePath ? parseXml(await readText(zip, themePath)) : null);

  // Slide order comes from the presentation's relationship list.
  const presRels = await readRels(zip, 'ppt/presentation.xml');
  const order: string[] = [];
  if (presDoc) {
    for (const sldId of all(presDoc, 'p:sldId')) {
      const rid = sldId.getAttribute('r:id');
      const path = rid ? presRels[rid] : undefined;
      if (path) order.push(path);
    }
  }
  if (order.length === 0) {
    Object.keys(zip.files)
      .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
      .sort((a, b) => Number(a.match(/\d+/)?.[0] ?? 0) - Number(b.match(/\d+/)?.[0] ?? 0))
      .forEach((p) => order.push(p));
  }

  const slides: Slide[] = [];
  for (const path of order) {
    try {
      slides.push(await parseSlide(zip, path, theme, scaleX, scaleY, size));
    } catch (error) {
      options.onWarning?.(`Slide skipped (${path}): ${(error as Error).message}`);
    }
  }

  return normalizePresentation({
    id: createId(),
    title: options.title ?? 'Imported presentation',
    width: size.width,
    height: size.height,
    slides,
    theme: {
      backgroundColor: '#FFFFFF',
      textColor: '#111827',
      primaryColor: '#2563EB',
      fontFamily: 'Inter, system-ui, sans-serif',
    },
  } satisfies Partial<Presentation>);
}
