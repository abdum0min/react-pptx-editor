/**
 * PPTX import, export and round-trip.
 *
 * The package is named after this interchange path and it had no test at all:
 * `pptx/` was 884 LOC covered only by the type checker. These run against a
 * real ZIP-of-OOXML in both directions.
 *
 * Note the environment limit: jsdom has no canvas and cannot decode images, so
 * `exportToPptx` drops image elements here and reports them through
 * `onWarning`. Text, shapes, backgrounds and geometry are unaffected, and that
 * is what these assertions cover.
 */

import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';

import {
  createShapeElement,
  createTextElement,
  exportToPptx,
  importPptx,
  normalizePresentation,
  type Presentation,
  type SlideElement,
} from '../src/editor';
import {
  BODY_EMU,
  FIXTURE_ACCENT,
  FIXTURE_BACKGROUND,
  FIXTURE_PX,
  LAYOUT_TITLE_EMU,
  PICTURE_EMU,
  SHAPE_EMU,
  buildMinimalPptx,
  emuToPx,
} from './fixtures/minimal-pptx';

const byType = (elements: SlideElement[], type: SlideElement['type']) =>
  elements.filter((el) => el.type === type);

const textOf = (elements: SlideElement[], needle: string) =>
  byType(elements, 'text').find((el) => el.type === 'text' && el.content.text.includes(needle));

/* ── import ─────────────────────────────────────────────────────────────── */

describe('importPptx', () => {
  it('reads the deck size from the presentation part', async () => {
    const deck = await importPptx(await buildMinimalPptx());

    expect(deck.width).toBe(FIXTURE_PX.width);
    expect(deck.height).toBe(FIXTURE_PX.height);
    expect(deck.slides).toHaveLength(1);
  });

  it('reads the slide background', async () => {
    const deck = await importPptx(await buildMinimalPptx());
    expect(deck.slides[0]?.background.toUpperCase()).toBe(FIXTURE_BACKGROUND);
  });

  it('inherits placeholder geometry from the layout when the slide has none', async () => {
    const deck = await importPptx(await buildMinimalPptx());
    const title = textOf(deck.slides[0]?.elements ?? [], 'Inherited title');

    expect(title).toBeDefined();
    expect(title?.x).toBeCloseTo(emuToPx(LAYOUT_TITLE_EMU.x, 'x'), 1);
    expect(title?.y).toBeCloseTo(emuToPx(LAYOUT_TITLE_EMU.y, 'y'), 1);
    expect(title?.width).toBeCloseTo(emuToPx(LAYOUT_TITLE_EMU.cx, 'x'), 1);
    expect(title?.height).toBeCloseTo(emuToPx(LAYOUT_TITLE_EMU.cy, 'y'), 1);
  });

  it('converts EMU geometry, rotation and run formatting', async () => {
    const deck = await importPptx(await buildMinimalPptx());
    const body = textOf(deck.slides[0]?.elements ?? [], 'Styled body');

    expect(body).toBeDefined();
    expect(body?.x).toBeCloseTo(emuToPx(BODY_EMU.x, 'x'), 1);
    expect(body?.y).toBeCloseTo(emuToPx(BODY_EMU.y, 'y'), 1);
    expect(body?.width).toBeCloseTo(emuToPx(BODY_EMU.cx, 'x'), 1);
    // 5400000 / 60000 = 90 degrees.
    expect(body?.rotation).toBe(90);

    if (body?.type !== 'text') throw new Error('expected a text element');
    // sz is hundredths of a point: 2400 → 24pt → 32 CSS px.
    expect(body.content.fontSize).toBe(32);
    expect(body.content.fontWeight).toBe(700);
    expect(body.content.fontStyle).toBe('italic');
    expect(body.content.textDecoration).toBe('underline');
    expect(body.content.color.toUpperCase()).toBe('#C00000');
    expect(body.content.fontFamily).toBe('Georgia');
    expect(body.content.textAlign).toBe('center');
    // Both paragraphs land in one element, joined by a newline.
    expect(body.content.text).toBe('Styled body\nSecond line');
  });

  it('resolves an autoshape fill through the theme colour scheme', async () => {
    const deck = await importPptx(await buildMinimalPptx());
    const shapes = byType(deck.slides[0]?.elements ?? [], 'shape');

    expect(shapes).toHaveLength(1);
    const shape = shapes[0];
    if (shape?.type !== 'shape') throw new Error('expected a shape element');

    expect(shape.content.shapeType).toBe('circle');
    expect(shape.content.fillColor.toUpperCase()).toBe(FIXTURE_ACCENT);
    expect(shape.x).toBeCloseTo(emuToPx(SHAPE_EMU.x, 'x'), 1);
  });

  it('embeds pictures as data URIs', async () => {
    const deck = await importPptx(await buildMinimalPptx());
    const images = byType(deck.slides[0]?.elements ?? [], 'image');

    expect(images).toHaveLength(1);
    const image = images[0];
    if (image?.type !== 'image') throw new Error('expected an image element');

    expect(image.content.url.startsWith('data:image/png;base64,')).toBe(true);
    expect(image.x).toBeCloseTo(emuToPx(PICTURE_EMU.x, 'x'), 1);
    expect(image.width).toBeCloseTo(emuToPx(PICTURE_EMU.cx, 'x'), 1);
  });

  it('honours a requested slide width and keeps the deck aspect ratio', async () => {
    const deck = await importPptx(await buildMinimalPptx(), {
      title: 'Resized',
      slideSize: { width: 1920 },
    });

    expect(deck.title).toBe('Resized');
    expect(deck.width).toBe(1920);
    // A 16:9 source stays 16:9 rather than being stretched.
    expect(deck.height).toBe(1080);
  });

  it('honours both dimensions when a full size is given', async () => {
    const deck = await importPptx(await buildMinimalPptx(), { slideSize: { width: 800, height: 600 } });

    expect(deck.width).toBe(800);
    expect(deck.height).toBe(600);
  });

  it('produces a document that needs no repair', async () => {
    const deck = await importPptx(await buildMinimalPptx());
    // Round-tripping through the load boundary must not change anything.
    expect(JSON.stringify(normalizePresentation(deck))).toBe(JSON.stringify(deck));
  });
});

/* ── export ─────────────────────────────────────────────────────────────── */

const sampleDeck = (): Presentation =>
  normalizePresentation({
    title: 'Export deck',
    width: 1280,
    height: 720,
    slides: [
      {
        id: 'one',
        background: '#FFFFFF',
        elements: [
          createTextElement(
            { text: 'Exported heading', fontSize: 48, fontWeight: 700, textAlign: 'center' },
            { id: 't1', x: 100, y: 80, width: 800, height: 120 },
          ),
          createShapeElement(
            { shapeType: 'circle', fillColor: '#4472C4' },
            { id: 's1', x: 200, y: 300, width: 240, height: 240, rotation: 30 },
          ),
        ],
      },
      {
        id: 'two',
        background: '#101820',
        elements: [
          createTextElement({ text: 'Second slide' }, { id: 't2', x: 60, y: 60, width: 600, height: 100 }),
        ],
      },
    ],
  });

describe('exportToPptx', () => {
  it('writes a real PPTX package', async () => {
    const blob = await exportToPptx(sampleDeck());
    expect(blob.size).toBeGreaterThan(0);

    const zip = await JSZip.loadAsync(await blob.arrayBuffer());

    // A .pptx is a ZIP of OOXML — check the parts PowerPoint requires.
    expect(zip.file('[Content_Types].xml')).not.toBeNull();
    expect(zip.file('ppt/presentation.xml')).not.toBeNull();
    expect(zip.file('ppt/slides/slide1.xml')).not.toBeNull();
    expect(zip.file('ppt/slides/slide2.xml')).not.toBeNull();
    expect(zip.file('ppt/slides/slide3.xml')).toBeNull();
  });

  it('writes the document slide size into the presentation part', async () => {
    const blob = await exportToPptx(sampleDeck());
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const xml = await zip.file('ppt/presentation.xml')!.async('text');

    // 1280 × 720 px at 96dpi = 13.333in × 7.5in.
    expect(xml).toContain(`cx="${Math.round((1280 / 96) * 914400)}"`);
    expect(xml).toContain(`cy="${Math.round((720 / 96) * 914400)}"`);
  });

  it('writes text content and shape geometry into the slide parts', async () => {
    const blob = await exportToPptx(sampleDeck());
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());

    const slide1 = await zip.file('ppt/slides/slide1.xml')!.async('text');
    expect(slide1).toContain('Exported heading');
    expect(slide1).toContain('ellipse');
    // Rotation is carried, in 60000ths of a degree.
    expect(slide1).toContain('rot="1800000"');

    const slide2 = await zip.file('ppt/slides/slide2.xml')!.async('text');
    expect(slide2).toContain('Second slide');
    expect(slide2).toContain('101820');
  });

  it('reports images it cannot decode instead of failing the export', async () => {
    const warnings: string[] = [];
    const deck = normalizePresentation({
      width: 1280,
      height: 720,
      slides: [
        {
          id: 'img',
          elements: [
            {
              id: 'i1',
              type: 'image',
              x: 0,
              y: 0,
              width: 100,
              height: 100,
              rotation: 0,
              zIndex: 0,
              content: { url: 'https://example.invalid/missing.png' },
            },
          ],
        },
      ],
    });

    const blob = await exportToPptx(deck, { onWarning: (m) => warnings.push(m) });

    expect(blob.size).toBeGreaterThan(0);
    expect(warnings.some((w) => w.includes('Image skipped'))).toBe(true);
  });
});

/* ── round-trip ─────────────────────────────────────────────────────────── */

describe('export → import round-trip', () => {
  it('preserves slide count, text and geometry within tolerance', async () => {
    const source = sampleDeck();
    const blob = await exportToPptx(source);
    const reimported = await importPptx(await blob.arrayBuffer(), { title: 'Round-tripped' });

    expect(reimported.slides).toHaveLength(source.slides.length);
    expect(reimported.width).toBe(source.width);
    expect(reimported.height).toBe(source.height);

    const heading = textOf(reimported.slides[0]?.elements ?? [], 'Exported heading');
    expect(heading).toBeDefined();

    const original = source.slides[0]?.elements.find((el) => el.id === 't1');
    // PPTX stores inches; the conversion there and back is lossy by rounding.
    expect(heading?.x).toBeCloseTo(original?.x ?? 0, 0);
    expect(heading?.y).toBeCloseTo(original?.y ?? 0, 0);
    expect(heading?.width).toBeCloseTo(original?.width ?? 0, 0);

    if (heading?.type !== 'text') throw new Error('expected a text element');
    expect(heading.content.fontWeight).toBe(700);
    expect(heading.content.textAlign).toBe('center');
    // 48px → 36pt on the way out → 48px on the way back in.
    expect(heading.content.fontSize).toBe(48);

    expect(textOf(reimported.slides[1]?.elements ?? [], 'Second slide')).toBeDefined();
  });

  it('preserves shape rotation through both conversions', async () => {
    const blob = await exportToPptx(sampleDeck());
    const reimported = await importPptx(await blob.arrayBuffer());
    const shapes = byType(reimported.slides[0]?.elements ?? [], 'shape');

    expect(shapes).toHaveLength(1);
    expect(shapes[0]?.rotation).toBeCloseTo(30, 0);
  });
});
