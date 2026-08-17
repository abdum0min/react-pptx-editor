import { describe, expect, it } from 'vitest';

import {
  SCHEMA_VERSION,
  createEmptyPresentation,
  normalizePresentation,
  normalizePresentationWithIssues,
  parsePresentation,
  serializePresentation,
  validatePresentation,
} from '../src/editor';

describe('normalizePresentation', () => {
  it('fills in every field from an empty object', () => {
    const p = normalizePresentation({});

    expect(p.version).toBe(SCHEMA_VERSION);
    expect(p.width).toBe(1920);
    expect(p.height).toBe(1080);
    expect(p.slides).toHaveLength(1);
    expect(p.slides[0]?.elements).toEqual([]);
    expect(p.theme.backgroundColor).toBe('#FFFFFF');
    expect(typeof p.id).toBe('string');
  });

  it('survives entirely malformed input', () => {
    for (const input of [null, undefined, 42, 'nope', [], true]) {
      const p = normalizePresentation(input);
      expect(p.slides.length).toBeGreaterThan(0);
    }
  });

  it('never produces a deck with zero slides', () => {
    expect(normalizePresentation({ slides: [] }).slides).toHaveLength(1);
    expect(normalizePresentation({ slides: 'not an array' }).slides).toHaveLength(1);
  });

  it('drops elements with an unknown type and reports them', () => {
    const { presentation, issues } = normalizePresentationWithIssues({
      slides: [
        {
          id: 's1',
          background: '#fff',
          elements: [
            { id: 'a', type: 'text', x: 0, y: 0, width: 10, height: 10, content: { text: 'ok' } },
            { id: 'b', type: 'video', x: 0, y: 0, width: 10, height: 10 },
          ],
        },
      ],
    });

    expect(presentation.slides[0]?.elements).toHaveLength(1);
    expect(presentation.slides[0]?.elements[0]?.id).toBe('a');
    expect(issues.some((i) => i.message.includes('unknown element type'))).toBe(true);
  });

  it('preserves a zIndex of 0 rather than treating it as missing', () => {
    // The original used `el.zIndex || idx`, which silently rejected 0.
    const p = normalizePresentation({
      slides: [
        {
          elements: [
            { id: 'a', type: 'shape', x: 0, y: 0, width: 5, height: 5, zIndex: 0, content: {} },
            { id: 'b', type: 'shape', x: 0, y: 0, width: 5, height: 5, zIndex: 7, content: {} },
          ],
        },
      ],
    });

    expect(p.slides[0]?.elements[0]?.zIndex).toBe(0);
    expect(p.slides[0]?.elements[1]?.zIndex).toBe(7);
  });

  it('migrates the legacy lineSpacing field onto lineHeight', () => {
    const p = normalizePresentation({
      slides: [
        {
          elements: [
            { id: 'a', type: 'text', x: 0, y: 0, width: 10, height: 10, content: { text: 'x', lineSpacing: 2 } },
          ],
        },
      ],
    });

    const el = p.slides[0]?.elements[0];
    expect(el?.type).toBe('text');
    if (el?.type === 'text') expect(el.content.lineHeight).toBe(2);
  });

  it('prefers lineHeight when both legacy fields are present', () => {
    const p = normalizePresentation({
      slides: [
        {
          elements: [
            {
              id: 'a',
              type: 'text',
              x: 0,
              y: 0,
              width: 10,
              height: 10,
              content: { text: 'x', lineSpacing: 2, lineHeight: 1.5 },
            },
          ],
        },
      ],
    });

    const el = p.slides[0]?.elements[0];
    if (el?.type === 'text') expect(el.content.lineHeight).toBe(1.5);
  });

  it('reassigns duplicate slide and element ids', () => {
    const { presentation, issues } = normalizePresentationWithIssues({
      slides: [
        { id: 'dup', elements: [{ id: 'e', type: 'shape', x: 0, y: 0, width: 1, height: 1, content: {} }] },
        { id: 'dup', elements: [{ id: 'e', type: 'shape', x: 0, y: 0, width: 1, height: 1, content: {} }] },
      ],
    });

    const slideIds = presentation.slides.map((s) => s.id);
    expect(new Set(slideIds).size).toBe(2);
    expect(issues.some((i) => i.message.includes('duplicate slide id'))).toBe(true);
  });

  it('clamps opacity into 0..1 and rejects zero-size elements', () => {
    const p = normalizePresentation({
      slides: [
        {
          elements: [
            { id: 'a', type: 'shape', x: 0, y: 0, width: 0, height: -5, content: { opacity: 4 } },
          ],
        },
      ],
    });

    const el = p.slides[0]?.elements[0];
    expect(el?.width).toBeGreaterThan(0);
    expect(el?.height).toBeGreaterThan(0);
    expect(el?.content.opacity).toBe(1);
  });

  it('flags a document from a future schema version', () => {
    const issues = validatePresentation({ version: 99 });
    expect(issues.some((i) => i.path === 'version')).toBe(true);
  });

  it('preserves opaque metadata bags', () => {
    const p = normalizePresentation({
      slides: [
        {
          metadata: { source: 'import' },
          elements: [
            { id: 'a', type: 'shape', x: 0, y: 0, width: 1, height: 1, content: {}, metadata: { tag: 7 } },
          ],
        },
      ],
    });

    expect(p.slides[0]?.metadata).toEqual({ source: 'import' });
    expect(p.slides[0]?.elements[0]?.metadata).toEqual({ tag: 7 });
  });
});

describe('serialization', () => {
  it('round-trips to identity', () => {
    const original = createEmptyPresentation();
    const restored = parsePresentation(serializePresentation(original));
    expect(restored).toEqual(original);
  });

  it('round-trips a populated deck without drift', () => {
    const p = normalizePresentation({
      title: 'Deck',
      slides: [
        {
          id: 's1',
          background: '#101010',
          elements: [
            {
              id: 'a',
              type: 'text',
              x: 10,
              y: 20,
              width: 300,
              height: 80,
              rotation: 45,
              zIndex: 3,
              content: { text: 'Hello', fontSize: 32, color: '#ABCDEF' },
            },
            {
              id: 'b',
              type: 'image',
              x: 5,
              y: 5,
              width: 100,
              height: 100,
              content: { url: 'https://example.com/a.png' },
            },
          ],
        },
      ],
    });

    expect(parsePresentation(serializePresentation(p))).toEqual(p);
    // A second pass through normalize must be a fixed point.
    expect(normalizePresentation(p)).toEqual(p);
  });
});
