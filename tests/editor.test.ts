import { beforeEach, describe, expect, it } from 'vitest';

import {
  createEditor,
  createShapeElement,
  createTextElement,
  type Editor,
} from '../src/editor';

/**
 * A three-element deck loaded as the initial document, so history starts
 * empty — the same way a real host opens a saved presentation.
 */
function seed(options?: { historyCoalesceMs?: number }): Editor {
  return createEditor({
    ...options,
    initial: {
      title: 'Seed deck',
      slides: [
        {
          id: 'slide-1',
          background: '#FFFFFF',
          elements: [
            { ...createShapeElement({ shapeType: 'rectangle' }, { id: 'a', x: 0, y: 0, width: 100, height: 100 }), zIndex: 0 },
            { ...createShapeElement({ shapeType: 'circle' }, { id: 'b', x: 200, y: 0, width: 100, height: 100 }), zIndex: 1 },
            { ...createTextElement({ text: 'hello' }, { id: 'c', x: 400, y: 0, width: 100, height: 100 }), zIndex: 2 },
          ],
        },
      ],
    },
  });
}

const elementIds = (editor: Editor) =>
  editor.getState().presentation.slides.flatMap((s) => s.elements.map((e) => e.id));

const elementById = (editor: Editor, id: string) =>
  editor.getState().presentation.slides.flatMap((s) => s.elements).find((e) => e.id === id);

describe('editor instances', () => {
  it('are fully independent', () => {
    // The original exported a module-scope store, so two editors shared a
    // document. This is the regression test for that.
    const a = createEditor();
    const b = createEditor();

    a.setTitle('Deck A');
    b.setTitle('Deck B');

    expect(a.getPresentation().title).toBe('Deck A');
    expect(b.getPresentation().title).toBe('Deck B');
    expect(a.getPresentation().id).not.toBe(b.getPresentation().id);

    a.addElement(createTextElement({ text: 'only in A' }));
    expect(elementIds(a)).toHaveLength(1);
    expect(elementIds(b)).toHaveLength(0);
  });
});

describe('slides', () => {
  let editor: Editor;
  beforeEach(() => {
    editor = createEditor();
  });

  it('adds a slide after the current one and selects it', () => {
    const first = editor.getState().currentSlideId;
    const second = editor.addSlide();
    const third = editor.addSlide();

    const ids = editor.getPresentation().slides.map((s) => s.id);
    expect(ids).toEqual([first, second, third]);
    expect(editor.getState().currentSlideId).toBe(third);
  });

  it('duplicates a slide with fresh element ids', () => {
    const source = editor.getState().currentSlideId;
    editor.addElement(createTextElement({ text: 'copy me' }));

    const copyId = editor.duplicateSlide(source);
    const slides = editor.getPresentation().slides;

    expect(slides).toHaveLength(2);
    const original = slides.find((s) => s.id === source);
    const copy = slides.find((s) => s.id === copyId);

    expect(copy?.elements).toHaveLength(1);
    expect(copy?.elements[0]?.id).not.toBe(original?.elements[0]?.id);
    expect(copy?.elements[0]?.type).toBe('text');
  });

  it('refuses to delete the only slide', () => {
    const only = editor.getState().currentSlideId;
    editor.deleteSlide(only);
    expect(editor.getPresentation().slides).toHaveLength(1);
    expect(editor.canUndo()).toBe(false);
  });

  it('moves the current slide pointer when the current one is deleted', () => {
    const first = editor.getState().currentSlideId;
    const second = editor.addSlide();
    editor.setCurrentSlide(second);

    editor.deleteSlide(second);
    expect(editor.getState().currentSlideId).toBe(first);
  });

  it('reorders slides', () => {
    const a = editor.getState().currentSlideId;
    const b = editor.addSlide();
    const c = editor.addSlide();

    editor.moveSlide(0, 2);
    expect(editor.getPresentation().slides.map((s) => s.id)).toEqual([b, c, a]);
  });

  it('ignores an out-of-range move', () => {
    const before = editor.getPresentation().slides.map((s) => s.id);
    editor.moveSlide(5, 0);
    expect(editor.getPresentation().slides.map((s) => s.id)).toEqual(before);
  });
});

describe('elements', () => {
  let editor: Editor;
  beforeEach(() => {
    editor = seed();
  });

  it('adds elements on top, in order', () => {
    const z = editor.getState().presentation.slides[0]?.elements.map((e) => e.zIndex);
    expect(z).toEqual([0, 1, 2]);
  });

  it('selects newly added elements', () => {
    const editor2 = createEditor();
    editor2.addElement(createTextElement({ text: 'x' }, { id: 'new' }));
    expect(editor2.getState().selectedElementIds).toEqual(['new']);
  });

  it('patches content without replacing the rest of it', () => {
    editor.updateElement('c', { content: { fontSize: 99 } });
    const el = elementById(editor, 'c');
    expect(el?.type).toBe('text');
    if (el?.type === 'text') {
      expect(el.content.fontSize).toBe(99);
      expect(el.content.text).toBe('hello');
    }
  });

  it('translates several elements at once', () => {
    editor.translateElements(['a', 'b'], 10, -5);
    expect(elementById(editor, 'a')).toMatchObject({ x: 10, y: -5 });
    expect(elementById(editor, 'b')).toMatchObject({ x: 210, y: -5 });
    expect(elementById(editor, 'c')).toMatchObject({ x: 400, y: 0 });
  });

  it('deletes elements and prunes them from the selection', () => {
    editor.select(['a', 'b']);
    editor.deleteElements(['a']);

    expect(elementIds(editor)).toEqual(['b', 'c']);
    expect(editor.getState().selectedElementIds).toEqual(['b']);
  });

  it('duplicates with new ids, an offset and the new copies selected', () => {
    const ids = editor.duplicateElements(['a']);
    expect(ids).toHaveLength(1);
    expect(ids[0]).not.toBe('a');

    const copy = elementById(editor, ids[0] as string);
    expect(copy?.x).toBe(24);
    expect(copy?.y).toBe(24);
    expect(editor.getState().selectedElementIds).toEqual(ids);
  });

  it('does not touch elements on other slides', () => {
    const second = editor.addSlide();
    editor.addElement(createShapeElement({}, { id: 'other', x: 0, y: 0, width: 10, height: 10 }), second);

    editor.translateElements(['a'], 50, 50);
    expect(elementById(editor, 'other')).toMatchObject({ x: 0, y: 0 });
  });

  it('skips the commit entirely when nothing changes', () => {
    editor.translateElements(['a'], 0, 0);
    expect(editor.canUndo()).toBe(false);

    editor.deleteElements([]);
    expect(editor.canUndo()).toBe(false);
  });
});

describe('z-order', () => {
  let editor: Editor;
  beforeEach(() => {
    editor = seed();
  });

  const order = () =>
    [...(editor.getState().presentation.slides[0]?.elements ?? [])]
      .sort((x, y) => x.zIndex - y.zIndex)
      .map((e) => e.id);

  it('brings to front and sends to back', () => {
    editor.reorder(['a'], 'front');
    expect(order()).toEqual(['b', 'c', 'a']);

    editor.reorder(['a'], 'back');
    expect(order()).toEqual(['a', 'b', 'c']);
  });

  it('steps one place forward and backward', () => {
    editor.reorder(['a'], 'forward');
    expect(order()).toEqual(['b', 'a', 'c']);

    editor.reorder(['a'], 'backward');
    expect(order()).toEqual(['a', 'b', 'c']);
  });

  it('produces a dense, tie-free ordering', () => {
    editor.reorder(['c'], 'back');
    const zs = (editor.getState().presentation.slides[0]?.elements ?? []).map((e) => e.zIndex).sort();
    expect(zs).toEqual([0, 1, 2]);
  });

  it('moves a multi-selection as one block', () => {
    editor.reorder(['a', 'b'], 'front');
    expect(order()).toEqual(['c', 'a', 'b']);
  });
});

describe('align and distribute', () => {
  it('aligns a multi-selection to its own bounding box', () => {
    const editor = createEditor();
    editor.addElements([
      createShapeElement({}, { id: 'a', x: 0, y: 0, width: 100, height: 100 }),
      createShapeElement({}, { id: 'b', x: 300, y: 50, width: 100, height: 100 }),
    ]);

    editor.align(['a', 'b'], 'top');
    expect(elementById(editor, 'a')?.y).toBe(0);
    expect(elementById(editor, 'b')?.y).toBe(0);
  });

  it('aligns a single element to the slide', () => {
    const editor = createEditor();
    editor.addElements([createShapeElement({}, { id: 'a', x: 0, y: 0, width: 100, height: 100 })]);

    editor.align(['a'], 'center-x');
    expect(elementById(editor, 'a')?.x).toBe((1920 - 100) / 2);
  });

  it('distributes evenly and needs at least three elements', () => {
    const editor = createEditor();
    editor.addElements([
      createShapeElement({}, { id: 'a', x: 0, y: 0, width: 100, height: 100 }),
      createShapeElement({}, { id: 'b', x: 130, y: 0, width: 100, height: 100 }),
      createShapeElement({}, { id: 'c', x: 400, y: 0, width: 100, height: 100 }),
    ]);

    editor.distribute(['a', 'b', 'c'], 'x');
    // Span 0..500, 300 used by the boxes, so a 100px gap between each.
    expect(elementById(editor, 'a')?.x).toBe(0);
    expect(elementById(editor, 'b')?.x).toBe(200);
    expect(elementById(editor, 'c')?.x).toBe(400);
  });

  it('does nothing with fewer than three elements', () => {
    const editor = createEditor();
    editor.addElements([
      createShapeElement({}, { id: 'a', x: 0, y: 0, width: 100, height: 100 }),
      createShapeElement({}, { id: 'b', x: 130, y: 0, width: 100, height: 100 }),
    ]);

    editor.distribute(['a', 'b'], 'x');
    expect(elementById(editor, 'b')?.x).toBe(130);
  });
});

describe('selection', () => {
  let editor: Editor;
  beforeEach(() => {
    editor = seed();
  });

  it('replaces, toggles and clears', () => {
    editor.select(['a']);
    expect(editor.getState().selectedElementIds).toEqual(['a']);

    editor.toggleSelect('b');
    expect(editor.getState().selectedElementIds).toEqual(['a', 'b']);

    editor.toggleSelect('a');
    expect(editor.getState().selectedElementIds).toEqual(['b']);

    editor.clearSelection();
    expect(editor.getState().selectedElementIds).toEqual([]);
  });

  it('scopes select-all to the current slide', () => {
    const second = editor.addSlide();
    editor.addElement(createShapeElement({}, { id: 'other' }), second);
    editor.setCurrentSlide(second);

    editor.selectAll();
    expect(editor.getState().selectedElementIds).toEqual(['other']);
  });

  it('excludes locked elements from select-all', () => {
    editor.updateElement('a', { locked: true });
    editor.selectAll();
    expect(editor.getState().selectedElementIds).toEqual(['b', 'c']);
  });

  it('clears the selection when the slide changes', () => {
    editor.select(['a']);
    const second = editor.addSlide();
    editor.setCurrentSlide(second);
    expect(editor.getState().selectedElementIds).toEqual([]);
  });
});

describe('clipboard', () => {
  let editor: Editor;
  beforeEach(() => {
    editor = seed();
  });

  it('copies and pastes with new ids and an offset', () => {
    editor.select(['a']);
    editor.copy();
    const pasted = editor.paste();

    expect(pasted).toHaveLength(1);
    expect(pasted[0]).not.toBe('a');

    const copy = elementById(editor, pasted[0] as string);
    expect(copy).toMatchObject({ x: 24, y: 24 });
    expect(editor.getState().selectedElementIds).toEqual(pasted);
  });

  it('cuts: copies then removes', () => {
    editor.select(['a']);
    editor.cut();

    expect(elementIds(editor)).toEqual(['b', 'c']);
    const pasted = editor.paste();
    expect(pasted).toHaveLength(1);
  });

  it('pastes onto a different slide', () => {
    editor.select(['a']);
    editor.copy();

    const second = editor.addSlide();
    editor.paste(second);

    const slide = editor.getPresentation().slides.find((s) => s.id === second);
    expect(slide?.elements).toHaveLength(1);
  });

  it('does nothing with an empty clipboard', () => {
    expect(editor.paste()).toEqual([]);
  });

  it('keeps clipboards separate between instances', () => {
    editor.select(['a']);
    editor.copy();

    const other = createEditor();
    expect(other.paste()).toEqual([]);
  });
});

describe('undo and redo', () => {
  let editor: Editor;
  beforeEach(() => {
    editor = seed();
  });

  it('restores geometry after a move', () => {
    const before = elementById(editor, 'a');
    editor.translateElements(['a'], 100, 100);
    expect(elementById(editor, 'a')).toMatchObject({ x: 100, y: 100 });

    editor.undo();
    expect(elementById(editor, 'a')).toMatchObject({ x: before?.x, y: before?.y });

    editor.redo();
    expect(elementById(editor, 'a')).toMatchObject({ x: 100, y: 100 });
  });

  it('undoes a delete', () => {
    editor.deleteElements(['a']);
    expect(elementIds(editor)).toEqual(['b', 'c']);

    editor.undo();
    expect(elementIds(editor)).toContain('a');
  });

  it('records title edits', () => {
    // The original never snapshotted the title at all, so undo silently
    // reverted it to whatever the last unrelated snapshot held.
    const solo = seed({ historyCoalesceMs: 0 });
    solo.setTitle('First');
    solo.setTitle('Second');
    solo.undo();
    expect(solo.getPresentation().title).toBe('First');
  });

  it('coalesces a burst of title edits into one undo step', () => {
    // Typing a title must not produce one history entry per keystroke.
    editor.setTitle('A');
    editor.setTitle('Ab');
    editor.setTitle('Abc');

    editor.undo();
    expect(editor.getPresentation().title).toBe('Seed deck');
    expect(editor.canUndo()).toBe(false);
  });

  it('groups a transaction into one step', () => {
    editor.transaction('batch', () => {
      editor.translateElements(['a'], 10, 0);
      editor.translateElements(['b'], 10, 0);
      editor.translateElements(['c'], 10, 0);
    });

    editor.undo();
    expect(elementById(editor, 'a')?.x).toBe(0);
    expect(elementById(editor, 'b')?.x).toBe(200);
    expect(elementById(editor, 'c')?.x).toBe(400);
    expect(editor.canUndo()).toBe(false);
  });

  it('mirrors canUndo / canRedo into observable state', () => {
    expect(editor.getState().canUndo).toBe(false);

    editor.translateElements(['a'], 1, 1);
    expect(editor.getState().canUndo).toBe(true);
    expect(editor.getState().canRedo).toBe(false);

    editor.undo();
    expect(editor.getState().canRedo).toBe(true);
  });

  it('clears history on load', () => {
    editor.translateElements(['a'], 1, 1);
    expect(editor.canUndo()).toBe(true);

    editor.load({ slides: [{ elements: [] }] });
    expect(editor.canUndo()).toBe(false);
    expect(editor.getState().dirty).toBe(false);
  });

  it('drops stale ids from the selection when undo removes them', () => {
    editor.addElement(createShapeElement({}, { id: 'fresh', x: 0, y: 0, width: 10, height: 10 }));
    expect(editor.getState().selectedElementIds).toEqual(['fresh']);

    editor.undo();
    expect(elementIds(editor)).not.toContain('fresh');
    expect(editor.getState().selectedElementIds).toEqual([]);
  });
});

describe('onChange', () => {
  it('fires once per committed mutation and not on no-ops', () => {
    const seen: number[] = [];
    const editor = createEditor({ onChange: (p) => seen.push(p.slides[0]?.elements.length ?? 0) });

    editor.addElement(createShapeElement({}, { id: 'a' }));
    editor.translateElements(['a'], 5, 5);
    editor.translateElements(['a'], 0, 0); // no-op
    editor.select(['a']); // selection is UI state, not a document change

    expect(seen).toHaveLength(2);
  });
});

describe('zoom', () => {
  it('steps and clamps', () => {
    const editor = createEditor();
    expect(editor.getState().zoom).toBe(1);

    editor.zoomIn();
    expect(editor.getState().zoom).toBeGreaterThan(1);

    editor.resetZoom();
    expect(editor.getState().zoom).toBe(1);

    editor.setZoom(500);
    expect(editor.getState().zoom).toBeLessThanOrEqual(8);

    editor.setZoom(-3);
    expect(editor.getState().zoom).toBeGreaterThan(0);
  });
});
