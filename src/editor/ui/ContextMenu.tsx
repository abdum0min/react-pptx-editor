import { useEffect, useRef } from 'react';

import { useEditor, useEditorState } from '../react/hooks';
import {
  IconArrowDown,
  IconArrowUp,
  IconBringFront,
  IconCopy,
  IconCut,
  IconDuplicate,
  IconLock,
  IconPaste,
  IconSendBack,
  IconTrash,
  IconUnlock,
} from './icons';
import { mergeLabels, type EditorLabels } from './labels';

export interface ContextMenuTarget {
  clientX: number;
  clientY: number;
  elementId?: string;
}

export interface ContextMenuProps {
  target: ContextMenuTarget;
  onClose: () => void;
  labels?: Partial<EditorLabels>;
}

export function ContextMenu({ target, onClose, labels: labelOverrides }: ContextMenuProps) {
  const editor = useEditor();
  const labels = mergeLabels(labelOverrides);
  const ref = useRef<HTMLDivElement>(null);

  const selectedIds = useEditorState((s) => s.selectedElementIds);
  const hasClipboard = useEditorState((s) => s.hasClipboard);
  const hasSelection = selectedIds.length > 0;

  const allLocked = useEditorState((s) => {
    if (s.selectedElementIds.length === 0) return false;
    const ids = new Set(s.selectedElementIds);
    const elements = s.presentation.slides.flatMap((sl) => sl.elements).filter((el) => ids.has(el.id));
    return elements.length > 0 && elements.every((el) => el.locked === true);
  });

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  // Keep the menu inside the viewport.
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const overflowX = rect.right - window.innerWidth + 8;
    const overflowY = rect.bottom - window.innerHeight + 8;
    if (overflowX > 0) node.style.left = `${target.clientX - overflowX}px`;
    if (overflowY > 0) node.style.top = `${target.clientY - overflowY}px`;
  }, [target.clientX, target.clientY]);

  const run = (fn: () => void) => () => {
    fn();
    onClose();
  };

  return (
    <div
      ref={ref}
      className="pe-menu"
      style={{ left: target.clientX, top: target.clientY }}
      role="menu"
      onContextMenu={(e) => e.preventDefault()}
    >
      {hasSelection && (
        <>
          <button type="button" role="menuitem" className="pe-menu__item" onClick={run(editor.cut)}>
            <IconCut size={14} /> {labels.cut} <span className="pe-menu__shortcut">Ctrl+X</span>
          </button>
          <button type="button" role="menuitem" className="pe-menu__item" onClick={run(editor.copy)}>
            <IconCopy size={14} /> {labels.copy} <span className="pe-menu__shortcut">Ctrl+C</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="pe-menu__item"
            onClick={run(() => editor.duplicateElements(selectedIds))}
          >
            <IconDuplicate size={14} /> {labels.duplicate} <span className="pe-menu__shortcut">Ctrl+D</span>
          </button>
        </>
      )}

      <button
        type="button"
        role="menuitem"
        className="pe-menu__item"
        disabled={!hasClipboard}
        onClick={run(() => editor.paste())}
      >
        <IconPaste size={14} /> {labels.paste} <span className="pe-menu__shortcut">Ctrl+V</span>
      </button>

      {hasSelection && (
        <>
          <div className="pe-menu__sep" />

          <button type="button" role="menuitem" className="pe-menu__item" onClick={run(() => editor.reorder(selectedIds, 'front'))}>
            <IconBringFront size={14} /> {labels.bringToFront}
          </button>
          <button type="button" role="menuitem" className="pe-menu__item" onClick={run(() => editor.reorder(selectedIds, 'forward'))}>
            <IconArrowUp size={14} /> {labels.bringForward}
          </button>
          <button type="button" role="menuitem" className="pe-menu__item" onClick={run(() => editor.reorder(selectedIds, 'backward'))}>
            <IconArrowDown size={14} /> {labels.sendBackward}
          </button>
          <button type="button" role="menuitem" className="pe-menu__item" onClick={run(() => editor.reorder(selectedIds, 'back'))}>
            <IconSendBack size={14} /> {labels.sendToBack}
          </button>

          <div className="pe-menu__sep" />

          <button
            type="button"
            role="menuitem"
            className="pe-menu__item"
            onClick={run(() => editor.updateElements(selectedIds, { locked: !allLocked }))}
          >
            {allLocked ? <IconUnlock size={14} /> : <IconLock size={14} />}
            {allLocked ? labels.unlock : labels.lock}
          </button>

          <div className="pe-menu__sep" />

          <button
            type="button"
            role="menuitem"
            className="pe-menu__item pe-menu__item--danger"
            onClick={run(() => editor.deleteElements(selectedIds))}
          >
            <IconTrash size={14} /> {labels.delete} <span className="pe-menu__shortcut">Del</span>
          </button>
        </>
      )}
    </div>
  );
}
