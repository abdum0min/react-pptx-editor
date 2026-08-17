/**
 * Every user-facing string, in one place.
 *
 * The original hardcoded Uzbek copy in every component. Nothing here is
 * translated at runtime — a host passes a partial override and the editor
 * merges it, which is enough for a component library and avoids dragging in an
 * i18n runtime.
 */
export interface EditorLabels {
  select: string;
  text: string;
  shape: string;
  image: string;
  rectangle: string;
  circle: string;
  triangle: string;
  star: string;

  slides: string;
  addSlide: string;
  duplicateSlide: string;
  deleteSlide: string;

  undo: string;
  redo: string;
  copy: string;
  cut: string;
  paste: string;
  duplicate: string;
  delete: string;
  lock: string;
  unlock: string;

  bringToFront: string;
  bringForward: string;
  sendBackward: string;
  sendToBack: string;
  alignLeft: string;
  alignCenterX: string;
  alignRight: string;
  alignTop: string;
  alignCenterY: string;
  alignBottom: string;
  distributeH: string;
  distributeV: string;

  zoomIn: string;
  zoomOut: string;
  resetZoom: string;
  present: string;
  exitPresent: string;

  save: string;
  saved: string;
  unsaved: string;
  exportPptx: string;
  importPptx: string;
  exportJson: string;
  importJson: string;

  fill: string;
  stroke: string;
  opacity: string;
  radius: string;
  fontSize: string;
  fontFamily: string;
  textColor: string;
  bold: string;
  italic: string;
  underline: string;
  background: string;
  untitled: string;
  emptySlide: string;
}

export const DEFAULT_LABELS: EditorLabels = {
  select: 'Select',
  text: 'Text',
  shape: 'Shape',
  image: 'Image',
  rectangle: 'Rectangle',
  circle: 'Circle',
  triangle: 'Triangle',
  star: 'Star',

  slides: 'Slides',
  addSlide: 'Add slide',
  duplicateSlide: 'Duplicate slide',
  deleteSlide: 'Delete slide',

  undo: 'Undo',
  redo: 'Redo',
  copy: 'Copy',
  cut: 'Cut',
  paste: 'Paste',
  duplicate: 'Duplicate',
  delete: 'Delete',
  lock: 'Lock',
  unlock: 'Unlock',

  bringToFront: 'Bring to front',
  bringForward: 'Bring forward',
  sendBackward: 'Send backward',
  sendToBack: 'Send to back',
  alignLeft: 'Align left',
  alignCenterX: 'Align centre',
  alignRight: 'Align right',
  alignTop: 'Align top',
  alignCenterY: 'Align middle',
  alignBottom: 'Align bottom',
  distributeH: 'Distribute horizontally',
  distributeV: 'Distribute vertically',

  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  resetZoom: 'Reset zoom',
  present: 'Present',
  exitPresent: 'Exit',

  save: 'Save',
  saved: 'Saved',
  unsaved: 'Unsaved changes',
  exportPptx: 'Export .pptx',
  importPptx: 'Import .pptx',
  exportJson: 'Export .json',
  importJson: 'Import .json',

  fill: 'Fill',
  stroke: 'Stroke',
  opacity: 'Opacity',
  radius: 'Radius',
  fontSize: 'Size',
  fontFamily: 'Font',
  textColor: 'Colour',
  bold: 'Bold',
  italic: 'Italic',
  underline: 'Underline',
  background: 'Background',
  untitled: 'Untitled presentation',
  emptySlide: 'Empty slide — add text, a shape or an image',
};

export function mergeLabels(overrides?: Partial<EditorLabels>): EditorLabels {
  return overrides ? { ...DEFAULT_LABELS, ...overrides } : DEFAULT_LABELS;
}
