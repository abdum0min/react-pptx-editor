import { useEffect, useMemo, useRef, type ReactNode } from 'react';

import { createEditor, type Editor, type EditorOptions } from '../core/createEditor';
import type { Presentation } from '../model/types';
import { EditorContext } from './context';

export interface EditorProviderProps extends Omit<EditorOptions, 'initial'> {
  /**
   * Controlled document. The editor keeps its own internal state and only
   * reloads when this prop's *identity* changes to something it did not itself
   * emit — the same approach CodeMirror and Lexical take. A fully-controlled
   * round-trip through the host's React state on every drag commit would
   * stutter on large decks.
   */
  value?: Presentation;
  /** Initial document for uncontrolled use. Read once. */
  defaultValue?: unknown;
  onChange?: (presentation: Presentation) => void;
  /** Receives the instance so hosts can drive the editor imperatively. */
  editorRef?: { current: Editor | null };
  children: ReactNode;
}

export function EditorProvider({
  value,
  defaultValue,
  onChange,
  editorRef,
  historyLimit,
  historyCoalesceMs,
  children,
}: EditorProviderProps) {
  // `onChange` is read through a ref so a new closure each render does not
  // rebuild the editor and blow away the document.
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  /** Last document this editor emitted, so we can ignore the echo. */
  const lastEmitted = useRef<Presentation | null>(null);

  const editor = useMemo(
    () =>
      createEditor({
        initial: value ?? defaultValue ?? {},
        historyLimit,
        historyCoalesceMs,
        onChange: (presentation) => {
          lastEmitted.current = presentation;
          onChangeRef.current?.(presentation);
        },
      }),
    // Deliberately built once, with no dependencies: `value` and `defaultValue`
    // are read for the initial document only, and `value` changes are applied
    // by the sync effect below rather than by rebuilding the editor.
    [],
  );

  useEffect(() => {
    if (editorRef) editorRef.current = editor;
    return () => {
      if (editorRef) editorRef.current = null;
    };
  }, [editor, editorRef]);

  useEffect(() => {
    if (!value) return;
    if (value === lastEmitted.current) return;
    if (value === editor.getState().presentation) return;
    editor.load(value);
  }, [editor, value]);

  useEffect(() => () => editor.destroy(), [editor]);

  return <EditorContext.Provider value={editor}>{children}</EditorContext.Provider>;
}
