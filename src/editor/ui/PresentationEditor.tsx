import { useEffect, useRef, useState, type ReactNode } from 'react';

import { EditorProvider, type EditorProviderProps } from '../react/EditorProvider';
import { useEditor } from '../react/hooks';
import { useKeyboardShortcuts } from '../interactions/useKeyboardShortcuts';
import { isScopeActive } from '../interactions/scope';
import { readFileAsDataUrl, type AssetHandler } from '../assets/assets';
import { centeredRect, createImageElement, relativeSize } from '../model/factory';
import type { EditorLabels } from './labels';
import { themeToCssVars, resolveTheme, type EditorTheme } from './theme';
import { ContextMenu, type ContextMenuTarget } from './ContextMenu';
import { ElementToolbar } from './ElementToolbar';
import { Presenter } from './Presenter';
import { SlideCanvas } from './SlideCanvas';
import { SlideList } from './SlideList';
import { ToolStrip } from './ToolStrip';
import { Toolbar } from './Toolbar';

// The stylesheet is deliberately NOT imported here. A library that injects
// global CSS as a side effect of importing a component gives its consumer no
// way to opt out or to control ordering. Import it explicitly instead:
//
//   import 'react-pptx-editor/styles.css';

export interface PresentationEditorProps
  extends Pick<EditorProviderProps, 'value' | 'defaultValue' | 'onChange' | 'editorRef' | 'historyLimit' | 'historyCoalesceMs'> {
  theme?: Partial<EditorTheme>;
  labels?: Partial<EditorLabels>;
  assets?: AssetHandler;
  /** Which chrome to render. Everything defaults to on. */
  showToolbar?: boolean;
  showSlideList?: boolean;
  showToolStrip?: boolean;
  showElementToolbar?: boolean;
  /** Extra controls for the right-hand side of the toolbar. */
  toolbarActions?: ReactNode;
  onError?: (error: Error) => void;
  className?: string;
  style?: React.CSSProperties;
}

/** Inner shell — needs to be under the provider to use the editor hooks. */
function EditorShell({
  theme,
  labels,
  assets,
  showToolbar = true,
  showSlideList = true,
  showToolStrip = true,
  showElementToolbar = true,
  toolbarActions,
  onError,
  className,
  style,
}: Omit<PresentationEditorProps, 'value' | 'defaultValue' | 'onChange' | 'editorRef' | 'historyLimit' | 'historyCoalesceMs'>) {
  const editor = useEditor();
  const resolved = resolveTheme(theme);
  const rootRef = useRef<HTMLDivElement>(null);

  const [menu, setMenu] = useState<ContextMenuTarget | null>(null);
  const [presenting, setPresenting] = useState(false);

  // `scope` keeps two editors on one page from answering each other's keys.
  useKeyboardShortcuts(editor, { enabled: !presenting, scope: rootRef });

  // Paste an image straight onto the canvas. Ported from the original's global
  // paste handler, minus the URL / HTML-fragment branches whose data ended up
  // as unvalidated third-party URLs in the document.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      // Same scoping as the shortcuts: only the active editor takes the image.
      if (!isScopeActive(rootRef.current)) return;
      const file = Array.from(e.clipboardData?.items ?? [])
        .find((item) => item.type.startsWith('image/'))
        ?.getAsFile();
      if (!file) return;

      e.preventDefault();
      void (async () => {
        try {
          const uploaded = await assets?.upload?.(file, { kind: 'image' });
          const url = uploaded?.url ?? (await readFileAsDataUrl(file));
          const { presentation } = editor.getState();
          const size = relativeSize(presentation, 0.4, 0.4);
          editor.addElement(createImageElement({ url }, centeredRect(presentation, size)));
        } catch (error) {
          onError?.(error instanceof Error ? error : new Error(String(error)));
        }
      })();
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [editor, assets, onError]);

  return (
    <div
      ref={rootRef}
      className={`pe-root${className ? ` ${className}` : ''}`}
      style={{ ...themeToCssVars(resolved), ...style }}
    >
      {showToolbar && (
        <Toolbar labels={labels} onPresent={() => setPresenting(true)} actions={toolbarActions} />
      )}

      <div className="pe-body">
        {showSlideList && <SlideList labels={labels} />}

        <div style={{ position: 'relative', flex: 1, minWidth: 0, display: 'flex' }}>
          <SlideCanvas
            accentColor={resolved.accent}
            resolveUrl={assets?.resolve}
            onContextMenu={setMenu}
          />
          {showToolStrip && <ToolStrip labels={labels} assets={assets} onError={onError} />}
          {showElementToolbar && <ElementToolbar labels={labels} />}
        </div>
      </div>

      {menu && <ContextMenu target={menu} labels={labels} onClose={() => setMenu(null)} />}

      <Presenter
        open={presenting}
        onClose={() => setPresenting(false)}
        labels={labels}
        resolveUrl={assets?.resolve}
      />
    </div>
  );
}

/**
 * The all-in-one editor.
 *
 * For custom chrome, compose the parts directly instead:
 *
 * ```tsx
 * <EditorProvider value={p} onChange={setP}>
 *   <SlideList />
 *   <SlideCanvas />
 *   <ElementToolbar />
 * </EditorProvider>
 * ```
 */
export function PresentationEditor({
  value,
  defaultValue,
  onChange,
  editorRef,
  historyLimit,
  historyCoalesceMs,
  ...shell
}: PresentationEditorProps) {
  return (
    <EditorProvider
      value={value}
      defaultValue={defaultValue}
      onChange={onChange}
      editorRef={editorRef}
      historyLimit={historyLimit}
      historyCoalesceMs={historyCoalesceMs}
    >
      <EditorShell {...shell} />
    </EditorProvider>
  );
}
