import { useEffect, type RefObject } from 'react';

import type { Editor } from '../core/createEditor';
import { isScopeActive, registerScope } from './scope';

export interface ShortcutOptions {
  /** Slide units moved per arrow press. Shift multiplies by 10. */
  nudge?: number;
  enabled?: boolean;
  /**
   * Root element of this editor. Pass it when more than one editor can be on
   * the page: shortcuts then only fire for the instance the user last
   * interacted with. Omitted, the handler is global — which is fine for a
   * single editor and is what `<PresentationEditor />` used to do for all of
   * them.
   */
  scope?: RefObject<HTMLElement | null>;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Global editor shortcuts.
 *
 * Beyond porting the original's Ctrl+C/X/V/A and Delete, this adds the ones it
 * was missing entirely: **Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y** (undo was
 * button-only), duplicate, nudge with the arrow keys, zoom, and Escape to
 * clear the selection.
 */
export function useKeyboardShortcuts(editor: Editor, options: ShortcutOptions = {}) {
  const { nudge = 1, enabled = true, scope } = options;

  // Registration is independent of `enabled`: an editor that is presenting (and
  // so has its shortcuts off) is still a scope, otherwise the *other* editor on
  // the page would see itself as the only one and claim every key.
  useEffect(() => {
    const root = scope?.current;
    if (!root) return;
    return registerScope(root);
  }, [scope]);

  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      if (scope && !isScopeActive(scope.current)) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const { selectedElementIds } = editor.getState();

      if (mod) {
        switch (key) {
          case 'z':
            e.preventDefault();
            if (e.shiftKey) editor.redo();
            else editor.undo();
            return;
          case 'y':
            e.preventDefault();
            editor.redo();
            return;
          case 'c':
            e.preventDefault();
            editor.copy();
            return;
          case 'x':
            e.preventDefault();
            editor.cut();
            return;
          case 'v':
            e.preventDefault();
            editor.paste();
            return;
          case 'a':
            e.preventDefault();
            editor.selectAll();
            return;
          case 'd':
            e.preventDefault();
            if (selectedElementIds.length > 0) editor.duplicateElements(selectedElementIds);
            return;
          case ']':
            e.preventDefault();
            editor.reorder(selectedElementIds, e.shiftKey ? 'front' : 'forward');
            return;
          case '[':
            e.preventDefault();
            editor.reorder(selectedElementIds, e.shiftKey ? 'back' : 'backward');
            return;
          case '=':
          case '+':
            e.preventDefault();
            editor.zoomIn();
            return;
          case '-':
            e.preventDefault();
            editor.zoomOut();
            return;
          case '0':
            e.preventDefault();
            editor.resetZoom();
            return;
          default:
            return;
        }
      }

      switch (e.key) {
        case 'Delete':
        case 'Backspace':
          if (selectedElementIds.length > 0) {
            e.preventDefault();
            editor.deleteElements(selectedElementIds);
          }
          return;
        case 'Escape':
          editor.clearSelection();
          return;
        case 'ArrowLeft':
        case 'ArrowRight':
        case 'ArrowUp':
        case 'ArrowDown': {
          if (selectedElementIds.length === 0) return;
          e.preventDefault();
          const step = nudge * (e.shiftKey ? 10 : 1);
          const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
          // Same label + the history coalesce window means a held arrow key
          // produces one undo entry, not one per repeat.
          editor.translateElements(selectedElementIds, dx, dy, { label: 'nudge' });
          return;
        }
        default:
          return;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editor, nudge, enabled, scope]);
}
