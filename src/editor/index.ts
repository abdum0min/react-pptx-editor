/**
 * Public surface of the editor.
 *
 * This is the boundary a future NPM package would publish. Anything not
 * exported here — gesture hooks, the selection frame, the snap internals, the
 * Zustand store instance — is implementation and free to change.
 */

/* ── document model ─────────────────────────────────────────────────────── */
export type {
  BaseElement,
  BorderStyle,
  ContentOf,
  ElementType,
  FontStyle,
  ImageContent,
  ImageElement,
  Point,
  Presentation,
  PresentationInput,
  PresentationTheme,
  Rect,
  ShapeContent,
  ShapeElement,
  ShapeType,
  Size,
  Slide,
  SlideElement,
  TextAlign,
  TextContent,
  TextDecoration,
  TextElement,
  VerticalAlign,
} from './model/types';

export { SCHEMA_VERSION } from './model/types';

export {
  DEFAULT_IMAGE_CONTENT,
  DEFAULT_SHAPE_CONTENT,
  DEFAULT_SLIDE_SIZE,
  DEFAULT_TEXT_CONTENT,
  DEFAULT_THEME as DEFAULT_PRESENTATION_THEME,
  createEmptyPresentation,
  createId,
} from './model/defaults';

export {
  centeredRect,
  createImageElement,
  createShapeElement,
  createSlide,
  createTextElement,
  relativeSize,
  type ElementInit,
} from './model/factory';

export {
  clonePresentation,
  normalizePresentation,
  normalizePresentationWithIssues,
  parsePresentation,
  serializePresentation,
  validatePresentation,
  type NormalizeResult,
  type ValidationIssue,
} from './model/normalize';

/* ── editor instance ────────────────────────────────────────────────────── */
export {
  MAX_ZOOM,
  MIN_ZOOM,
  createEditor,
  type CommitOptions,
  type Editor,
  type EditorOptions,
  type EditorState,
  type Tool,
} from './core/createEditor';

export type {
  AlignMode,
  DistributeAxis,
  ElementPatch,
  ReorderMode,
} from './core/document';

// `core/history`, `core/document`'s implementation, `geometry/*`,
// `interactions/usePointerGesture`, `renderer/ElementView`,
// `renderer/SelectionFrame` and `renderer/Guides` are intentionally NOT
// exported. They are implementation detail and must stay free to change
// without a major version bump.

/* ── React bindings ─────────────────────────────────────────────────────── */
export { EditorProvider, type EditorProviderProps } from './react/EditorProvider';
export {
  useCurrentSlide,
  useCurrentSlideId,
  useEditor,
  useEditorState,
  useHistory,
  useIsDirty,
  usePresentation,
  useSelectedElements,
  useSelectedIds,
  useSingleSelection,
  useSlide,
  useSlideSize,
  useSlides,
  useTool,
  useZoom,
  type HistoryApi,
} from './react/hooks';

/* ── components ─────────────────────────────────────────────────────────── */
export { PresentationEditor, type PresentationEditorProps } from './ui/PresentationEditor';
export { SlideCanvas, type SlideCanvasProps } from './ui/SlideCanvas';
export { SlideList, type SlideListProps } from './ui/SlideList';
export { Toolbar, type ToolbarProps } from './ui/Toolbar';
export { ToolStrip, type ToolStripProps } from './ui/ToolStrip';
export { ElementToolbar, type ElementToolbarProps } from './ui/ElementToolbar';
export { ContextMenu, type ContextMenuProps, type ContextMenuTarget } from './ui/ContextMenu';
export { Presenter, type PresenterProps } from './ui/Presenter';
export { SlideView, type SlideViewProps } from './renderer/SlideView';

/* ── configuration ──────────────────────────────────────────────────────── */
export { DEFAULT_LABELS, type EditorLabels } from './ui/labels';
export { DEFAULT_THEME as DEFAULT_EDITOR_THEME, type EditorTheme } from './ui/theme';
export type { AssetHandler, UploadedAsset } from './assets/assets';

/* ── PPTX ───────────────────────────────────────────────────────────────── */
export { downloadBlob, exportToPptx, type ExportPptxOptions } from './pptx/export';
export { importPptx, type ImportPptxOptions } from './pptx/import';

/* ── keyboard ───────────────────────────────────────────────────────────── */
export { useKeyboardShortcuts, type ShortcutOptions } from './interactions/useKeyboardShortcuts';
