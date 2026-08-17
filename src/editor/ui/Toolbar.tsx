import { useEditor, useEditorState, useHistory, useZoom } from '../react/hooks';
import { IconPlay, IconRedo, IconUndo, IconZoomIn, IconZoomOut } from './icons';
import { mergeLabels, type EditorLabels } from './labels';

export interface ToolbarProps {
  labels?: Partial<EditorLabels>;
  onPresent?: () => void;
  /** Host-supplied controls (save, export, import…) rendered on the right. */
  actions?: React.ReactNode;
  showTitle?: boolean;
}

export function Toolbar({ labels: labelOverrides, onPresent, actions, showTitle = true }: ToolbarProps) {
  const editor = useEditor();
  const labels = mergeLabels(labelOverrides);
  const { undo, redo, canUndo, canRedo } = useHistory();
  const zoom = useZoom();
  const title = useEditorState((s) => s.presentation.title);

  return (
    <div className="pe-topbar">
      {showTitle && (
        <input
          className="pe-title-input"
          value={title}
          placeholder={labels.untitled}
          aria-label="Presentation title"
          onChange={(e) => editor.setTitle(e.target.value)}
        />
      )}

      <span className="pe-divider" />

      <button type="button" className="pe-btn" onClick={undo} disabled={!canUndo} title={`${labels.undo} (Ctrl+Z)`} aria-label={labels.undo}>
        <IconUndo size={16} />
      </button>
      <button type="button" className="pe-btn" onClick={redo} disabled={!canRedo} title={`${labels.redo} (Ctrl+Y)`} aria-label={labels.redo}>
        <IconRedo size={16} />
      </button>

      <span className="pe-divider" />

      <button type="button" className="pe-btn" onClick={editor.zoomOut} title={labels.zoomOut} aria-label={labels.zoomOut}>
        <IconZoomOut size={16} />
      </button>
      <button
        type="button"
        className="pe-btn"
        onClick={editor.resetZoom}
        title={labels.resetZoom}
        style={{ minWidth: 52, fontVariantNumeric: 'tabular-nums' }}
      >
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" className="pe-btn" onClick={editor.zoomIn} title={labels.zoomIn} aria-label={labels.zoomIn}>
        <IconZoomIn size={16} />
      </button>

      <span className="pe-spacer" />

      {actions}

      {onPresent && (
        <button type="button" className="pe-btn pe-btn--primary" onClick={onPresent} title={labels.present}>
          <IconPlay size={13} /> {labels.present}
        </button>
      )}
    </div>
  );
}
