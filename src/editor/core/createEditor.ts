/**
 * The editor instance.
 *
 * The original exported a module-scope Zustand store
 * (`export const useEditorStore = create(...)`), so every editor on a page
 * shared one document and SSR shared it across requests. Here each call to
 * `createEditor()` builds its own store, its own history and its own
 * clipboard, which is what makes two `<PresentationEditor />`s independent.
 *
 * State is split three ways:
 *   - document state  `presentation`      — the only thing history snapshots
 *   - editor UI state `currentSlideId`, `selectedElementIds`, `zoom`, `tool`
 *   - transient state  drag/resize/rotate — NOT here; it lives in the gesture
 *     hooks and never reaches the document or history
 */

import { createStore, type StoreApi } from 'zustand/vanilla';

import * as doc from './document';
import { History, createHistory } from './history';
import { PASTE_OFFSET, createId } from '../model/defaults';
import { clonePresentation, normalizePresentation, serializePresentation } from '../model/normalize';
import type { Presentation, PresentationTheme, Size, Slide, SlideElement } from '../model/types';

export type Tool = 'select' | 'text' | 'shape' | 'image';

export interface EditorState {
  /** Document state. The only slice recorded in history. */
  presentation: Presentation;

  /** Editor UI state. */
  currentSlideId: string;
  selectedElementIds: string[];
  /** Multiplier applied on top of the fit-to-container scale. 1 = fit. */
  zoom: number;
  tool: Tool;

  /** Derived, mirrored into state so React re-renders when they change. */
  canUndo: boolean;
  canRedo: boolean;
  hasClipboard: boolean;
  /** True once the document differs from the last `markSaved()`. */
  dirty: boolean;
}

export interface EditorOptions {
  /** Initial document. Normalised on the way in. */
  initial?: unknown;
  /** History depth. Default 100. */
  historyLimit?: number;
  /** Collapse same-label edits within this window. Default 400ms. */
  historyCoalesceMs?: number;
  /** Called after every committed document change. */
  onChange?: (presentation: Presentation) => void;
}

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 8;
const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

export interface Editor {
  readonly store: StoreApi<EditorState>;
  getState(): EditorState;
  subscribe(listener: (state: EditorState, prev: EditorState) => void): () => void;
  destroy(): void;

  /* document */
  getPresentation(): Presentation;
  toJSON(): Presentation;
  serialize(pretty?: boolean): string;
  load(input: unknown): void;
  setTitle(title: string): void;
  setTheme(patch: Partial<PresentationTheme>): void;
  setSlideSize(size: Size): void;
  markSaved(): void;

  /* slides */
  getCurrentSlide(): Slide | undefined;
  addSlide(options?: doc.AddSlideOptions): string;
  deleteSlide(slideId: string): void;
  duplicateSlide(slideId: string): string;
  moveSlide(from: number, to: number): void;
  setCurrentSlide(slideId: string): void;
  setSlideBackground(slideId: string, background: string): void;

  /* elements */
  addElement(element: SlideElement, slideId?: string): string;
  addElements(elements: SlideElement[], slideId?: string): string[];
  updateElement(id: string, patch: doc.ElementPatch, options?: CommitOptions): void;
  updateElements(ids: string[], patch: doc.ElementPatch, options?: CommitOptions): void;
  translateElements(ids: string[], dx: number, dy: number, options?: CommitOptions): void;
  deleteElements(ids: string[]): void;
  duplicateElements(ids: string[]): string[];
  reorder(ids: string[], mode: doc.ReorderMode): void;
  align(ids: string[], mode: doc.AlignMode): void;
  distribute(ids: string[], axis: doc.DistributeAxis): void;

  /* selection */
  select(ids: string[]): void;
  toggleSelect(id: string): void;
  clearSelection(): void;
  selectAll(): void;
  getSelectedElements(): SlideElement[];

  /* clipboard */
  copy(): void;
  cut(): void;
  paste(targetSlideId?: string): string[];

  /* history */
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;
  transaction<R>(label: string, fn: () => R): R;

  /* view */
  setZoom(zoom: number): void;
  zoomIn(): void;
  zoomOut(): void;
  resetZoom(): void;
  setTool(tool: Tool): void;
}

export interface CommitOptions {
  /**
   * Skip the history entry. Used by gesture hooks for intermediate frames —
   * though the gestures in this editor stage locally and commit once, so this
   * is mostly an escape hatch for hosts driving the editor programmatically.
   */
  silent?: boolean;
  /** History label; same-label edits inside the coalesce window merge. */
  label?: string;
}

export function createEditor(options: EditorOptions = {}): Editor {
  const initial = normalizePresentation(options.initial ?? {});

  const history: History<Presentation> = createHistory<Presentation>({
    limit: options.historyLimit ?? 100,
    clone: clonePresentation,
    coalesceMs: options.historyCoalesceMs ?? 400,
  });

  /** Per-instance clipboard. The original kept it in shared store state. */
  let clipboard: SlideElement[] = [];

  const store = createStore<EditorState>(() => ({
    presentation: initial,
    currentSlideId: initial.slides[0]?.id ?? '',
    selectedElementIds: [],
    zoom: 1,
    tool: 'select',
    canUndo: false,
    canRedo: false,
    hasClipboard: false,
    dirty: false,
  }));

  const syncHistoryFlags = () => {
    const s = store.getState();
    if (s.canUndo !== history.canUndo || s.canRedo !== history.canRedo) {
      store.setState({ canUndo: history.canUndo, canRedo: history.canRedo });
    }
  };

  /**
   * Apply a document mutation: snapshot for undo, write, prune selection,
   * notify. `mutate` returning the same object means nothing changed and the
   * whole commit is skipped — no history entry, no onChange.
   */
  const commit = (
    label: string,
    mutate: (p: Presentation) => Presentation,
    opts: CommitOptions = {},
  ): boolean => {
    const before = store.getState().presentation;
    const after = mutate(before);
    if (after === before) return false;

    if (!opts.silent) history.push(before, opts.label ?? label);

    store.setState({ presentation: after, dirty: true });
    pruneSelection();
    syncHistoryFlags();
    options.onChange?.(after);
    return true;
  };

  /** Drop selected IDs and a current slide that no longer exist. */
  const pruneSelection = () => {
    const s = store.getState();
    const p = s.presentation;

    const alive = new Set<string>();
    for (const slide of p.slides) for (const el of slide.elements) alive.add(el.id);

    const selected = s.selectedElementIds.filter((id) => alive.has(id));
    const slideExists = p.slides.some((sl) => sl.id === s.currentSlideId);

    const patch: Partial<EditorState> = {};
    if (selected.length !== s.selectedElementIds.length) patch.selectedElementIds = selected;
    if (!slideExists) {
      patch.currentSlideId = p.slides[0]?.id ?? '';
      patch.selectedElementIds = [];
    }
    if (Object.keys(patch).length > 0) store.setState(patch);
  };

  const currentSlideId = () => store.getState().currentSlideId;

  const getCurrentSlide = (): Slide | undefined =>
    doc.findSlide(store.getState().presentation, currentSlideId());

  const getSelectedElements = (): SlideElement[] => {
    const { presentation, selectedElementIds } = store.getState();
    const ids = new Set(selectedElementIds);
    const out: SlideElement[] = [];
    for (const slide of presentation.slides) {
      for (const el of slide.elements) if (ids.has(el.id)) out.push(el);
    }
    return out;
  };

  const restore = (next: Presentation | null) => {
    if (!next) return;
    store.setState({ presentation: next, dirty: true });
    pruneSelection();
    syncHistoryFlags();
    options.onChange?.(next);
  };

  const editor: Editor = {
    store,
    getState: () => store.getState(),
    subscribe: (listener) => store.subscribe(listener),
    destroy: () => {
      history.clear();
      clipboard = [];
    },

    /* ── document ─────────────────────────────────────────────────────── */

    getPresentation: () => store.getState().presentation,
    toJSON: () => clonePresentation(store.getState().presentation),
    serialize: (pretty = false) => serializePresentation(store.getState().presentation, pretty),

    load: (input) => {
      const presentation = normalizePresentation(input);
      history.clear();
      clipboard = [];
      store.setState({
        presentation,
        currentSlideId: presentation.slides[0]?.id ?? '',
        selectedElementIds: [],
        zoom: 1,
        canUndo: false,
        canRedo: false,
        hasClipboard: false,
        dirty: false,
      });
      options.onChange?.(presentation);
    },

    setTitle: (title) => {
      // The original never recorded title edits, so undo silently reverted them.
      commit('title', (p) => (p.title === title ? p : { ...p, title }), { label: 'title' });
    },

    setTheme: (patch) => {
      commit('theme', (p) => ({ ...p, theme: { ...p.theme, ...patch } }));
    },

    setSlideSize: (size) => {
      commit('slide-size', (p) =>
        p.width === size.width && p.height === size.height
          ? p
          : { ...p, width: Math.max(1, size.width), height: Math.max(1, size.height) },
      );
    },

    markSaved: () => store.setState({ dirty: false }),

    /* ── slides ───────────────────────────────────────────────────────── */

    getCurrentSlide,

    addSlide: (opts = {}) => {
      let newId = '';
      commit('add-slide', (p) => {
        const result = doc.addSlide(p, { afterSlideId: opts.afterSlideId ?? currentSlideId(), ...opts });
        newId = result.slideId;
        return result.presentation;
      });
      if (newId) store.setState({ currentSlideId: newId, selectedElementIds: [] });
      return newId;
    },

    deleteSlide: (slideId) => {
      const before = store.getState().presentation;
      const index = doc.slideIndex(before, slideId);
      const changed = commit('delete-slide', (p) => doc.removeSlide(p, slideId));
      if (!changed) return;
      if (currentSlideId() === slideId) {
        const slides = store.getState().presentation.slides;
        const next = slides[Math.min(index, slides.length - 1)];
        store.setState({ currentSlideId: next?.id ?? '', selectedElementIds: [] });
      }
    },

    duplicateSlide: (slideId) => {
      let newId = '';
      commit('duplicate-slide', (p) => {
        const result = doc.duplicateSlide(p, slideId);
        newId = result.slideId;
        return result.presentation;
      });
      if (newId) store.setState({ currentSlideId: newId, selectedElementIds: [] });
      return newId;
    },

    moveSlide: (from, to) => {
      commit('move-slide', (p) => doc.moveSlide(p, from, to));
    },

    setCurrentSlide: (slideId) => {
      if (currentSlideId() === slideId) return;
      store.setState({ currentSlideId: slideId, selectedElementIds: [] });
    },

    setSlideBackground: (slideId, background) => {
      commit('slide-background', (p) => doc.updateSlide(p, slideId, { background }));
    },

    /* ── elements ─────────────────────────────────────────────────────── */

    addElement: (element, slideId) => editor.addElements([element], slideId)[0] ?? '',

    addElements: (elements, slideId) => {
      if (elements.length === 0) return [];
      const target = slideId ?? currentSlideId();
      const ids = elements.map((el) => el.id);
      const added = commit('add-element', (p) => doc.addElements(p, target, elements));
      if (added) store.setState({ selectedElementIds: ids });
      return added ? ids : [];
    },

    updateElement: (id, patch, opts) => editor.updateElements([id], patch, opts),

    updateElements: (ids, patch, opts = {}) => {
      commit('update-element', (p) => doc.updateElements(p, ids, patch), opts);
    },

    translateElements: (ids, dx, dy, opts = {}) => {
      commit('move-element', (p) => doc.translateElements(p, ids, dx, dy), opts);
    },

    deleteElements: (ids) => {
      commit('delete-element', (p) => doc.removeElements(p, ids));
    },

    duplicateElements: (ids) => {
      let newIds: string[] = [];
      commit('duplicate-element', (p) => {
        const result = doc.duplicateElements(p, ids);
        newIds = result.ids;
        return result.presentation;
      });
      if (newIds.length > 0) store.setState({ selectedElementIds: newIds });
      return newIds;
    },

    reorder: (ids, mode) => {
      commit('reorder', (p) => doc.reorderElements(p, ids, mode));
    },

    align: (ids, mode) => {
      commit('align', (p) => doc.alignElements(p, ids, mode));
    },

    distribute: (ids, axis) => {
      commit('distribute', (p) => doc.distributeElements(p, ids, axis));
    },

    /* ── selection ────────────────────────────────────────────────────── */

    select: (ids) => {
      const current = store.getState().selectedElementIds;
      if (current.length === ids.length && current.every((id, i) => id === ids[i])) return;
      store.setState({ selectedElementIds: [...ids] });
    },

    toggleSelect: (id) => {
      const current = store.getState().selectedElementIds;
      store.setState({
        selectedElementIds: current.includes(id)
          ? current.filter((x) => x !== id)
          : [...current, id],
      });
    },

    clearSelection: () => {
      if (store.getState().selectedElementIds.length === 0) return;
      store.setState({ selectedElementIds: [] });
    },

    selectAll: () => {
      const slide = getCurrentSlide();
      if (!slide) return;
      editor.select(slide.elements.filter((el) => !el.locked).map((el) => el.id));
    },

    getSelectedElements,

    /* ── clipboard ────────────────────────────────────────────────────── */

    copy: () => {
      const selected = getSelectedElements();
      if (selected.length === 0) return;
      clipboard = selected.map((el) => structuredClone(el));
      store.setState({ hasClipboard: true });
    },

    cut: () => {
      const ids = store.getState().selectedElementIds;
      if (ids.length === 0) return;
      editor.copy();
      editor.deleteElements(ids);
    },

    paste: (targetSlideId) => {
      if (clipboard.length === 0) return [];
      const target = targetSlideId ?? currentSlideId();
      const copies = clipboard.map((el) => ({
        ...structuredClone(el),
        id: createId(),
        x: el.x + PASTE_OFFSET,
        y: el.y + PASTE_OFFSET,
      }));
      return editor.addElements(copies, target);
    },

    /* ── history ──────────────────────────────────────────────────────── */

    undo: () => restore(history.undo(store.getState().presentation)),
    redo: () => restore(history.redo(store.getState().presentation)),
    canUndo: () => history.canUndo,
    canRedo: () => history.canRedo,

    /**
     * Group several mutations into one undo step. The inner `commit` calls skip
     * their own history push because the transaction already captured the
     * pre-state.
     */
    transaction: (label, fn) => {
      const before = store.getState().presentation;
      const result = history.transaction(before, label, fn);
      syncHistoryFlags();
      return result;
    },

    /* ── view ─────────────────────────────────────────────────────────── */

    setZoom: (zoom) => {
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
      if (store.getState().zoom === next) return;
      store.setState({ zoom: next });
    },

    zoomIn: () => {
      const z = store.getState().zoom;
      editor.setZoom(ZOOM_STEPS.find((s) => s > z + 1e-6) ?? MAX_ZOOM);
    },

    zoomOut: () => {
      const z = store.getState().zoom;
      const lower = [...ZOOM_STEPS].reverse().find((s) => s < z - 1e-6);
      editor.setZoom(lower ?? MIN_ZOOM);
    },

    resetZoom: () => editor.setZoom(1),

    setTool: (tool) => {
      if (store.getState().tool === tool) return;
      store.setState({ tool });
    },
  };

  return editor;
}
