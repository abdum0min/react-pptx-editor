import { useRef, useState } from 'react';

import { useEditor, useSlideSize } from '../react/hooks';
import { centeredRect, createImageElement, createShapeElement, createTextElement, relativeSize } from '../model/factory';
import type { AssetHandler } from '../assets/assets';
import { readFileAsDataUrl } from '../assets/assets';
import type { ShapeType } from '../model/types';
import {
  IconCircle,
  IconImage,
  IconPointer,
  IconSquare,
  IconStar,
  IconText,
  IconTriangle,
} from './icons';
import { mergeLabels, type EditorLabels } from './labels';

export interface ToolStripProps {
  labels?: Partial<EditorLabels>;
  assets?: AssetHandler;
  onError?: (error: Error) => void;
}

const SHAPES: { type: ShapeType; Icon: typeof IconSquare; labelKey: keyof EditorLabels }[] = [
  { type: 'rectangle', Icon: IconSquare, labelKey: 'rectangle' },
  { type: 'circle', Icon: IconCircle, labelKey: 'circle' },
  { type: 'triangle', Icon: IconTriangle, labelKey: 'triangle' },
  { type: 'star', Icon: IconStar, labelKey: 'star' },
];

/** Insert tools. Elements land centred on the slide, sized relative to it. */
export function ToolStrip({ labels: labelOverrides, assets, onError }: ToolStripProps) {
  const editor = useEditor();
  const slideSize = useSlideSize();
  const labels = mergeLabels(labelOverrides);
  const fileRef = useRef<HTMLInputElement>(null);
  const [shapesOpen, setShapesOpen] = useState(false);

  const addText = () => {
    const size = relativeSize(slideSize, 0.5, 0.12);
    editor.addElement(
      createTextElement(
        {
          text: 'Text',
          fontSize: Math.round(slideSize.height * 0.05),
          color: '#111827',
        },
        centeredRect(slideSize, size),
      ),
    );
  };

  const addShape = (shapeType: ShapeType) => {
    const size = relativeSize(slideSize, 0.2, 0.28);
    editor.addElement(createShapeElement({ shapeType }, centeredRect(slideSize, size)));
    setShapesOpen(false);
  };

  const addImageFromFile = async (file: File) => {
    try {
      // With no asset handler the URL is a data: URI, which keeps the
      // zero-config case working. A host that supplies `upload` gets a real
      // URL and a document that stays small.
      const uploaded = await assets?.upload?.(file, { kind: 'image' });
      const url = uploaded?.url ?? (await readFileAsDataUrl(file));

      const natural = uploaded?.width && uploaded?.height
        ? { width: uploaded.width, height: uploaded.height }
        : null;

      const base = relativeSize(slideSize, 0.4, 0.4);
      const size = natural
        ? (() => {
            const ratio = natural.width / natural.height;
            return ratio >= 1
              ? { width: base.width, height: Math.round(base.width / ratio) }
              : { width: Math.round(base.height * ratio), height: base.height };
          })()
        : base;

      editor.addElement(createImageElement({ url, alt: file.name }, centeredRect(slideSize, size)));
    } catch (error) {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  };

  return (
    <div className="pe-panel pe-toolstrip">
      <button
        type="button"
        className="pe-btn"
        title={labels.select}
        aria-label={labels.select}
        onClick={() => editor.clearSelection()}
      >
        <IconPointer size={16} />
      </button>

      <button type="button" className="pe-btn" title={labels.text} aria-label={labels.text} onClick={addText}>
        <IconText size={16} />
      </button>

      <div style={{ position: 'relative' }}>
        <button
          type="button"
          className={`pe-btn${shapesOpen ? ' pe-btn--active' : ''}`}
          title={labels.shape}
          aria-label={labels.shape}
          aria-expanded={shapesOpen}
          onClick={() => setShapesOpen((v) => !v)}
        >
          <IconSquare size={16} />
        </button>

        {shapesOpen && (
          <div className="pe-panel" style={{ position: 'absolute', left: 'calc(100% + 8px)', top: 0 }}>
            {SHAPES.map(({ type, Icon, labelKey }) => (
              <button
                key={type}
                type="button"
                className="pe-btn"
                title={labels[labelKey]}
                aria-label={labels[labelKey]}
                onClick={() => addShape(type)}
              >
                <Icon size={16} />
              </button>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        className="pe-btn"
        title={labels.image}
        aria-label={labels.image}
        onClick={() => fileRef.current?.click()}
      >
        <IconImage size={16} />
      </button>

      <input
        ref={fileRef}
        className="pe-hidden-input"
        type="file"
        accept={assets?.accept?.join(',') ?? 'image/*'}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void addImageFromFile(file);
        }}
      />
    </div>
  );
}
