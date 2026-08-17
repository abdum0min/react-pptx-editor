import { createContext, useContext } from 'react';
import type { Editor } from '../core/createEditor';

export const EditorContext = createContext<Editor | null>(null);

export function useEditorInstance(): Editor {
  const editor = useContext(EditorContext);
  if (!editor) {
    throw new Error('useEditor must be used inside <EditorProvider> or <PresentationEditor>');
  }
  return editor;
}

/**
 * The canvas scale, published by `SlideCanvas`.
 *
 * The original recovered this by walking the DOM from inside the element
 * renderer — `closest('main').querySelector('div')` then parsing
 * `getComputedStyle().transform`. That selector matched the wrapper element,
 * which carries no transform, so it always fell through to `1` and drag and
 * resize deltas were never scale-corrected. Passing the number the viewport
 * already knows removes both the bug and a forced style recalc per frame.
 */
export const ScaleContext = createContext<number>(1);

export function useCanvasScale(): number {
  return useContext(ScaleContext);
}
