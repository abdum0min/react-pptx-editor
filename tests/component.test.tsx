import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useRef } from 'react';

import {
  EditorProvider,
  PresentationEditor,
  SlideCanvas,
  SlideList,
  createShapeElement,
  createTextElement,
  normalizePresentation,
  useEditor,
  type Editor,
  type Presentation,
} from '../src/editor';

afterEach(cleanup);

// jsdom has no layout engine, so ResizeObserver never fires and the canvas
// keeps its initial scale. That is fine for these assertions.
class NoopResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', NoopResizeObserver);

const doc = (): Presentation =>
  normalizePresentation({
    title: 'Component deck',
    slides: [
      {
        id: 's1',
        background: '#ffffff',
        elements: [
          { ...createTextElement({ text: 'Hello world' }, { id: 'txt', x: 10, y: 10, width: 400, height: 100 }), zIndex: 0 },
          { ...createShapeElement({ shapeType: 'circle' }, { id: 'shp', x: 500, y: 10, width: 100, height: 100 }), zIndex: 1 },
        ],
      },
      { id: 's2', background: '#eeeeee', elements: [] },
    ],
  });

function Harness({
  onReady,
  onChange,
}: {
  onReady?: (editor: Editor) => void;
  onChange?: (p: Presentation) => void;
}) {
  const ref = useRef<Editor | null>(null);
  return (
    <PresentationEditor
      defaultValue={doc()}
      editorRef={ref}
      onChange={onChange}
      toolbarActions={
        <button
          type="button"
          onClick={() => {
            if (ref.current) onReady?.(ref.current);
          }}
        >
          expose
        </button>
      }
    />
  );
}

describe('<PresentationEditor />', () => {
  it('renders the document', () => {
    render(<PresentationEditor defaultValue={doc()} />);

    expect(screen.getByDisplayValue('Component deck')).toBeDefined();
    // Slide thumbnails plus the canvas both render the text element.
    expect(screen.getAllByText('Hello world').length).toBeGreaterThan(0);
    expect(screen.getByText(/Slides \(2\)/)).toBeDefined();
  });

  it('exposes a working editor instance through editorRef', () => {
    let editor: Editor | null = null;
    render(<Harness onReady={(e) => (editor = e)} />);

    fireEvent.click(screen.getByText('expose'));
    expect(editor).not.toBeNull();

    const instance = editor as unknown as Editor;
    expect(instance.getPresentation().slides).toHaveLength(2);
  });

  it('adds a slide from the sidebar button', () => {
    render(<PresentationEditor defaultValue={doc()} />);

    fireEvent.click(screen.getByLabelText('Add slide'));
    expect(screen.getByText(/Slides \(3\)/)).toBeDefined();
  });

  it('edits the title and reports it through onChange', () => {
    const onChange = vi.fn();
    render(<PresentationEditor defaultValue={doc()} onChange={onChange} />);

    fireEvent.change(screen.getByDisplayValue('Component deck'), { target: { value: 'Renamed' } });

    expect(screen.getByDisplayValue('Renamed')).toBeDefined();
    expect(onChange).toHaveBeenCalled();
    const last = onChange.mock.calls.at(-1)?.[0] as Presentation;
    expect(last.title).toBe('Renamed');
  });

  it('enables undo only after a change, and undo reverts it', () => {
    render(<PresentationEditor defaultValue={doc()} />);

    const undo = screen.getByLabelText('Undo') as HTMLButtonElement;
    expect(undo.disabled).toBe(true);

    fireEvent.click(screen.getByLabelText('Add slide'));
    expect(undo.disabled).toBe(false);

    fireEvent.click(undo);
    expect(screen.getByText(/Slides \(2\)/)).toBeDefined();
  });

  it('shows the element toolbar only when something is selected', () => {
    let editor: Editor | null = null;
    render(<Harness onReady={(e) => (editor = e)} />);
    fireEvent.click(screen.getByText('expose'));
    const instance = editor as unknown as Editor;

    expect(screen.queryByLabelText('Bold')).toBeNull();

    act(() => instance.select(['txt']));
    expect(screen.getByLabelText('Bold')).toBeDefined();

    act(() => instance.clearSelection());
    expect(screen.queryByLabelText('Bold')).toBeNull();
  });

  it('applies formatting from the element toolbar to the document', () => {
    let editor: Editor | null = null;
    render(<Harness onReady={(e) => (editor = e)} />);
    fireEvent.click(screen.getByText('expose'));
    const instance = editor as unknown as Editor;

    act(() => instance.select(['txt']));
    fireEvent.click(screen.getByLabelText('Bold'));

    const el = instance
      .getPresentation()
      .slides.flatMap((s) => s.elements)
      .find((e) => e.id === 'txt');

    expect(el?.type).toBe('text');
    if (el?.type === 'text') expect(el.content.fontWeight).toBe(700);
  });

  it('switches the current slide from the slide list', () => {
    let editor: Editor | null = null;
    render(<Harness onReady={(e) => (editor = e)} />);
    fireEvent.click(screen.getByText('expose'));
    const instance = editor as unknown as Editor;

    expect(instance.getState().currentSlideId).toBe('s1');

    // Query the thumbs exactly — `.pe-thumb__action` (duplicate / delete) is
    // nested inside each thumb and would otherwise match a substring search.
    const thumbs = document.querySelectorAll<HTMLElement>('.pe-thumb');
    expect(thumbs).toHaveLength(2);
    fireEvent.click(thumbs[1] as HTMLElement);

    expect(instance.getState().currentSlideId).toBe('s2');
  });

  it('deletes the selected element with the Delete key', () => {
    let editor: Editor | null = null;
    render(<Harness onReady={(e) => (editor = e)} />);
    fireEvent.click(screen.getByText('expose'));
    const instance = editor as unknown as Editor;

    act(() => instance.select(['shp']));
    fireEvent.keyDown(window, { key: 'Delete' });

    const ids = instance.getPresentation().slides.flatMap((s) => s.elements.map((e) => e.id));
    expect(ids).not.toContain('shp');
  });

  it('undoes with Ctrl+Z — a shortcut the original never bound', () => {
    let editor: Editor | null = null;
    render(<Harness onReady={(e) => (editor = e)} />);
    fireEvent.click(screen.getByText('expose'));
    const instance = editor as unknown as Editor;

    act(() => instance.select(['shp']));
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(instance.getPresentation().slides[0]?.elements).toHaveLength(1);

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(instance.getPresentation().slides[0]?.elements).toHaveLength(2);
  });

  it('runs two editors side by side without sharing state', () => {
    // The regression test for the module-singleton store in the original.
    render(
      <>
        <PresentationEditor defaultValue={normalizePresentation({ title: 'Left', slides: [{ id: 'l' }] })} />
        <PresentationEditor defaultValue={normalizePresentation({ title: 'Right', slides: [{ id: 'r' }] })} />
      </>,
    );

    expect(screen.getByDisplayValue('Left')).toBeDefined();
    expect(screen.getByDisplayValue('Right')).toBeDefined();

    fireEvent.change(screen.getByDisplayValue('Left'), { target: { value: 'Left renamed' } });

    expect(screen.getByDisplayValue('Left renamed')).toBeDefined();
    expect(screen.getByDisplayValue('Right')).toBeDefined();
  });
});

describe('composition', () => {
  it('works with individual parts under EditorProvider', () => {
    function Custom() {
      const editor = useEditor();
      return (
        <button type="button" onClick={() => editor.addSlide()}>
          add
        </button>
      );
    }

    render(
      <EditorProvider defaultValue={doc()}>
        <SlideList />
        <SlideCanvas />
        <Custom />
      </EditorProvider>,
    );

    expect(screen.getByText(/Slides \(2\)/)).toBeDefined();
    fireEvent.click(screen.getByText('add'));
    expect(screen.getByText(/Slides \(3\)/)).toBeDefined();
  });
});
