import {
  createEmptyPresentation,
  createShapeElement,
  createTextElement,
  normalizePresentation,
  type Presentation,
} from '../editor';

/** A small deck so the playground opens with something to manipulate. */
export function createSamplePresentation(): Presentation {
  const base = createEmptyPresentation();

  return normalizePresentation({
    ...base,
    title: 'Sample deck',
    slides: [
      {
        id: 'sample-title',
        background: '#0F172A',
        elements: [
          createShapeElement(
            { shapeType: 'rectangle', fillColor: '#2563EB', borderRadius: 6 },
            { x: 160, y: 430, width: 120, height: 10, zIndex: 0 },
          ),
          createTextElement(
            { text: 'React PPTX Editor', fontSize: 108, fontWeight: 700, color: '#F8FAFC' },
            { x: 160, y: 470, width: 1500, height: 150, zIndex: 1 },
          ),
          createTextElement(
            {
              text: 'A standalone presentation editor extracted from a production codebase.',
              fontSize: 40,
              color: '#94A3B8',
              lineHeight: 1.5,
            },
            { x: 160, y: 640, width: 1300, height: 120, zIndex: 2 },
          ),
        ],
      },
      {
        id: 'sample-content',
        background: '#FFFFFF',
        elements: [
          createTextElement(
            { text: 'Try it', fontSize: 76, fontWeight: 700, color: '#111827' },
            { x: 160, y: 160, width: 1000, height: 100, zIndex: 0 },
          ),
          createTextElement(
            {
              text: '• Drag, resize and rotate — hold Shift to constrain\n• Marquee-select on the background, Shift to add\n• Ctrl+Z / Ctrl+Y to undo and redo\n• Double-click text to edit it\n• Arrow keys nudge, Shift+arrows nudge further',
              fontSize: 38,
              color: '#374151',
              lineHeight: 1.75,
            },
            { x: 160, y: 300, width: 1100, height: 420, zIndex: 1 },
          ),
          createShapeElement(
            { shapeType: 'circle', fillColor: '#FCD34D' },
            { x: 1380, y: 320, width: 300, height: 300, zIndex: 2 },
          ),
          createShapeElement(
            { shapeType: 'star', fillColor: '#2563EB' },
            { x: 1460, y: 400, width: 140, height: 140, rotation: 12, zIndex: 3 },
          ),
        ],
      },
    ],
  });
}
