/**
 * Selector hooks.
 *
 * The original subscribed with bare destructures — `const { presentation, ... }
 * = useEditorStore()` — in almost every component. Zustand's default selector
 * is identity, so every component re-rendered on every store write; typing one
 * character re-rendered every element and every thumbnail, and the
 * `React.memo` on the element renderer was decorative. Every hook here selects
 * the narrowest slice it can.
 */

import { useCallback, useMemo } from 'react';
import { useStore } from 'zustand';

import type { Editor, EditorState, Tool } from '../core/createEditor';
import { findSlide } from '../core/document';
import type { Presentation, Slide, SlideElement } from '../model/types';
import { useEditorInstance } from './context';

export function useEditor(): Editor {
  return useEditorInstance();
}

export function useEditorState<T>(selector: (state: EditorState) => T): T {
  const editor = useEditorInstance();
  return useStore(editor.store, selector);
}

export function usePresentation(): Presentation {
  return useEditorState((s) => s.presentation);
}

export function useSlides(): Slide[] {
  return useEditorState((s) => s.presentation.slides);
}

export function useSlideSize(): { width: number; height: number } {
  const width = useEditorState((s) => s.presentation.width);
  const height = useEditorState((s) => s.presentation.height);
  return useMemo(() => ({ width, height }), [width, height]);
}

export function useCurrentSlideId(): string {
  return useEditorState((s) => s.currentSlideId);
}

export function useCurrentSlide(): Slide | undefined {
  return useEditorState((s) => findSlide(s.presentation, s.currentSlideId));
}

export function useSlide(slideId: string): Slide | undefined {
  const selector = useCallback(
    (s: EditorState) => findSlide(s.presentation, slideId),
    [slideId],
  );
  return useEditorState(selector);
}

export function useSelectedIds(): string[] {
  return useEditorState((s) => s.selectedElementIds);
}

export function useIsSelected(elementId: string): boolean {
  const selector = useCallback(
    (s: EditorState) => s.selectedElementIds.includes(elementId),
    [elementId],
  );
  return useEditorState(selector);
}

/**
 * The single selected element, or null when zero or several are selected.
 * This is what the contextual toolbar binds to.
 */
export function useSingleSelection(): SlideElement | null {
  return useEditorState((s) => {
    if (s.selectedElementIds.length !== 1) return null;
    const id = s.selectedElementIds[0];
    const slide = findSlide(s.presentation, s.currentSlideId);
    return slide?.elements.find((el) => el.id === id) ?? null;
  });
}

export function useSelectedElements(): SlideElement[] {
  const ids = useSelectedIds();
  const slide = useCurrentSlide();
  return useMemo(() => {
    if (!slide) return [];
    const set = new Set(ids);
    return slide.elements.filter((el) => set.has(el.id));
  }, [ids, slide]);
}

export interface HistoryApi {
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

export function useHistory(): HistoryApi {
  const editor = useEditorInstance();
  const canUndo = useEditorState((s) => s.canUndo);
  const canRedo = useEditorState((s) => s.canRedo);
  return useMemo(
    () => ({ undo: editor.undo, redo: editor.redo, canUndo, canRedo }),
    [editor, canUndo, canRedo],
  );
}

export function useZoom(): number {
  return useEditorState((s) => s.zoom);
}

export function useTool(): Tool {
  return useEditorState((s) => s.tool);
}

export function useIsDirty(): boolean {
  return useEditorState((s) => s.dirty);
}
