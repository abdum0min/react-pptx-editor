/**
 * Global input handling: keyboard, paste and pointer gestures.
 *
 * These are the three places the editor listens on `window`, which is where an
 * instance-based store can still leak across instances — the state is
 * per-editor, the input was not.
 */

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  PresentationEditor,
  createShapeElement,
  createTextElement,
  normalizePresentation,
  type Editor,
  type Presentation,
} from '../src/editor';

afterEach(cleanup);

class NoopResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', NoopResizeObserver);

const deck = (title: string, elementId: string): Presentation =>
  normalizePresentation({
    title,
    slides: [
      {
        id: `${title}-s1`,
        background: '#ffffff',
        elements: [
          createTextElement({ text: title }, { id: elementId, x: 10, y: 10, width: 400, height: 100 }),
          createShapeElement({ shapeType: 'circle' }, { id: `${elementId}-shape`, x: 500, y: 10, width: 100, height: 100 }),
        ],
      },
    ],
  });

const roots = () => Array.from(document.querySelectorAll<HTMLElement>('.pe-root'));

const elementIds = (editor: Editor) =>
  editor.getPresentation().slides.flatMap((s) => s.elements.map((e) => e.id));

/** Make one of the mounted editors the active scope, the way a user would. */
const activate = (root: HTMLElement) => fireEvent.pointerDown(root);

function TwoEditors({ left, right }: { left: { current: Editor | null }; right: { current: Editor | null } }) {
  return (
    <>
      <PresentationEditor defaultValue={deck('Left', 'left-el')} editorRef={left} />
      <PresentationEditor defaultValue={deck('Right', 'right-el')} editorRef={right} />
    </>
  );
}

describe('keyboard scoping', () => {
  it('sends shortcuts only to the editor the user last interacted with', () => {
    const left: { current: Editor | null } = { current: null };
    const right: { current: Editor | null } = { current: null };
    render(<TwoEditors left={left} right={right} />);

    const leftEditor = left.current as Editor;
    const rightEditor = right.current as Editor;
    expect(leftEditor).not.toBeNull();
    expect(rightEditor).not.toBeNull();

    // Both editors have a selection, so both *could* respond to Delete.
    act(() => {
      leftEditor.select(['left-el']);
      rightEditor.select(['right-el']);
    });

    activate(roots()[0] as HTMLElement);
    fireEvent.keyDown(window, { key: 'Delete' });

    expect(elementIds(leftEditor)).not.toContain('left-el');
    expect(elementIds(rightEditor)).toContain('right-el');

    // And the other way round, to prove it is not simply "the first one wins".
    activate(roots()[1] as HTMLElement);
    fireEvent.keyDown(window, { key: 'Delete' });

    expect(elementIds(rightEditor)).not.toContain('right-el');
  });

  it('undoes only in the active editor', () => {
    const left: { current: Editor | null } = { current: null };
    const right: { current: Editor | null } = { current: null };
    render(<TwoEditors left={left} right={right} />);

    const leftEditor = left.current as Editor;
    const rightEditor = right.current as Editor;

    act(() => {
      leftEditor.deleteElements(['left-el']);
      rightEditor.deleteElements(['right-el']);
    });

    activate(roots()[1] as HTMLElement);
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });

    expect(elementIds(rightEditor)).toContain('right-el');
    expect(elementIds(leftEditor)).not.toContain('left-el');
  });

  it('keeps working without any interaction when only one editor is mounted', () => {
    const ref: { current: Editor | null } = { current: null };
    render(<PresentationEditor defaultValue={deck('Solo', 'solo-el')} editorRef={ref} />);

    const editor = ref.current as Editor;
    act(() => editor.select(['solo-el']));
    fireEvent.keyDown(window, { key: 'Delete' });

    expect(elementIds(editor)).not.toContain('solo-el');
  });

  it('stops claiming the keyboard once the pointer goes outside every editor', () => {
    const left: { current: Editor | null } = { current: null };
    const right: { current: Editor | null } = { current: null };
    render(<TwoEditors left={left} right={right} />);

    const leftEditor = left.current as Editor;
    act(() => leftEditor.select(['left-el']));

    activate(roots()[0] as HTMLElement);
    fireEvent.pointerDown(document.body);
    fireEvent.keyDown(window, { key: 'Delete' });

    expect(elementIds(leftEditor)).toContain('left-el');
  });
});

describe('paste scoping', () => {
  const pasteImage = () => {
    const file = new File(['fake-png-bytes'], 'pasted.png', { type: 'image/png' });
    fireEvent.paste(window, {
      clipboardData: {
        items: [{ kind: 'file', type: 'image/png', getAsFile: () => file }],
      },
    });
  };

  it('adds the pasted image to the active editor only', async () => {
    const left: { current: Editor | null } = { current: null };
    const right: { current: Editor | null } = { current: null };
    render(<TwoEditors left={left} right={right} />);

    const leftEditor = left.current as Editor;
    const rightEditor = right.current as Editor;
    const rightBefore = elementIds(rightEditor).length;

    activate(roots()[0] as HTMLElement);
    pasteImage();

    await waitFor(() => {
      expect(elementIds(leftEditor).length).toBe(3);
    });
    expect(elementIds(rightEditor).length).toBe(rightBefore);
  });
});

describe('pointer gesture cleanup', () => {
  const startDrag = () => {
    const board = screen.getByTestId('slide-board');
    const element = board.querySelector<HTMLElement>('[data-element-id="solo-el"]');
    expect(element).not.toBeNull();
    fireEvent.pointerDown(element as HTMLElement, {
      button: 0,
      pointerId: 1,
      clientX: 100,
      clientY: 100,
    });
  };

  it('detaches its window listeners when the canvas unmounts mid-drag', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');

    const { unmount } = render(<PresentationEditor defaultValue={deck('Solo', 'solo-el')} />);
    const countAdded = () => addSpy.mock.calls.filter(([type]) => type === 'pointermove').length;
    const countRemoved = () => removeSpy.mock.calls.filter(([type]) => type === 'pointermove').length;

    startDrag();
    expect(countAdded()).toBe(1);
    expect(countRemoved()).toBe(0);

    unmount();
    expect(countRemoved()).toBe(1);

    addSpy.mockRestore();
    removeSpy.mockRestore();
  });

  it('ignores pointer events that arrive after unmount', () => {
    const { unmount } = render(<PresentationEditor defaultValue={deck('Solo', 'solo-el')} />);

    startDrag();
    unmount();

    // Before the fix these still ran the drag handlers against a dead component.
    expect(() => {
      fireEvent.pointerMove(window, { clientX: 260, clientY: 180 });
      fireEvent.pointerUp(window, { clientX: 260, clientY: 180 });
    }).not.toThrow();
  });
});
