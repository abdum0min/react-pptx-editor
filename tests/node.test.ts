/**
 * Headless / SSR guarantees.
 *
 * @vitest-environment node
 *
 * This file runs with no DOM at all, which is the point: it fails if anything
 * reachable from the package entry touches `window`, `document` or `DOMParser`
 * at module scope. That regression shipped once — `pptx/import.ts` held a
 * module-scope `new DOMParser()`, so `import('react-pptx-editor')` threw
 * `DOMParser is not defined` in Node and crashed every SSR host.
 */

import { describe, expect, it } from 'vitest';

import {
  createEditor,
  createEmptyPresentation,
  createTextElement,
  importPptx,
  normalizePresentation,
  parsePresentation,
  serializePresentation,
  validatePresentation,
} from '../src/editor';

describe('node environment', () => {
  it('really has no DOM', () => {
    // Guards the guard: if jsdom leaked in, every assertion below is vacuous.
    expect(typeof document).toBe('undefined');
    expect(typeof window).toBe('undefined');
    expect(typeof DOMParser).toBe('undefined');
  });

  it('imports the package entry without a DOM', async () => {
    const entry = await import('../src/editor');
    expect(typeof entry.createEditor).toBe('function');
    expect(typeof entry.PresentationEditor).toBe('function');
    expect(typeof entry.exportToPptx).toBe('function');
    expect(typeof entry.importPptx).toBe('function');
  });

  it('drives a full editing session with createEditor()', () => {
    const editor = createEditor({ initial: createEmptyPresentation() });

    const slideId = editor.addSlide();
    expect(editor.getPresentation().slides).toHaveLength(2);

    const id = editor.addElement(
      createTextElement({ text: 'Hello from Node' }, { x: 100, y: 100, width: 800, height: 120 }),
      slideId,
    );

    editor.transaction('layout', () => {
      editor.translateElements([id], 40, 20);
      editor.updateElement(id, { rotation: 15 });
    });

    const moved = editor.getPresentation().slides[1]?.elements[0];
    expect(moved?.x).toBe(140);
    expect(moved?.rotation).toBe(15);

    editor.undo();
    const reverted = editor.getPresentation().slides[1]?.elements[0];
    expect(reverted?.x).toBe(100);
    expect(reverted?.rotation).toBe(0);

    editor.destroy();
  });

  it('round-trips JSON without a DOM', () => {
    const editor = createEditor({ initial: { title: 'Server deck', slides: [{ id: 's1' }] } });
    const json = editor.serialize(true);

    const reloaded = parsePresentation(json);
    expect(reloaded.title).toBe('Server deck');
    expect(validatePresentation(JSON.parse(json))).toEqual([]);
    expect(serializePresentation(normalizePresentation(reloaded))).toBe(
      serializePresentation(reloaded),
    );
  });

  it('rejects importPptx with a clear message instead of a ReferenceError', async () => {
    await expect(importPptx(new ArrayBuffer(8))).rejects.toThrow(/requires a DOM environment/);
  });
});
