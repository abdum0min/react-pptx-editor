import { memo, useCallback, useState } from 'react';

import { useCurrentSlideId, useEditor, useSlideSize, useSlides } from '../react/hooks';
import { SlideView } from '../renderer/SlideView';
import type { Slide, Size } from '../model/types';
import { IconDuplicate, IconPlus, IconTrash } from './icons';
import { mergeLabels, type EditorLabels } from './labels';

const THUMB_WIDTH = 128;

interface ThumbProps {
  slide: Slide;
  index: number;
  active: boolean;
  size: Size;
  canDelete: boolean;
  labels: EditorLabels;
  onSelect: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onDragStart: (index: number) => void;
  onDragOver: (index: number) => void;
  onDrop: (index: number) => void;
}

const SlideThumb = memo(function SlideThumb({
  slide,
  index,
  active,
  size,
  canDelete,
  labels,
  onSelect,
  onDuplicate,
  onDelete,
  onDragStart,
  onDragOver,
  onDrop,
}: ThumbProps) {
  const scale = THUMB_WIDTH / size.width;

  return (
    <div
      className={`pe-thumb${active ? ' pe-thumb--active' : ''}`}
      draggable
      onDragStart={() => onDragStart(index)}
      onDragOver={(e) => {
        e.preventDefault();
        onDragOver(index);
      }}
      onDrop={(e) => {
        e.preventDefault();
        onDrop(index);
      }}
      onClick={() => onSelect(slide.id)}
      role="button"
      tabIndex={0}
      aria-current={active}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(slide.id);
        }
      }}
    >
      <span className="pe-thumb__index">{index + 1}</span>
      <div className="pe-thumb__frame">
        <div className="pe-thumb__inner" style={{ transform: `scale(${scale})` }}>
          <SlideView slide={slide} size={size} />
        </div>

        <div className="pe-thumb__actions">
          <button
            type="button"
            className="pe-thumb__action"
            title={labels.duplicateSlide}
            aria-label={labels.duplicateSlide}
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate(slide.id);
            }}
          >
            <IconDuplicate size={12} />
          </button>
          {canDelete && (
            <button
              type="button"
              className="pe-thumb__action pe-thumb__action--danger"
              title={labels.deleteSlide}
              aria-label={labels.deleteSlide}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(slide.id);
              }}
            >
              <IconTrash size={12} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

export interface SlideListProps {
  labels?: Partial<EditorLabels>;
}

export function SlideList({ labels: labelOverrides }: SlideListProps) {
  const editor = useEditor();
  const slides = useSlides();
  const currentId = useCurrentSlideId();
  const size = useSlideSize();
  const labels = mergeLabels(labelOverrides);

  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const handleDrop = useCallback(
    (dropIndex: number) => {
      if (dragIndex === null || dragIndex === dropIndex) {
        setDragIndex(null);
        return;
      }
      editor.moveSlide(dragIndex, dropIndex);
      setDragIndex(null);
    },
    [dragIndex, editor],
  );

  return (
    <aside className="pe-sidebar" style={{ '--pe-slide-aspect': `${size.width} / ${size.height}` } as React.CSSProperties}>
      <div className="pe-sidebar__head">
        <span>
          {labels.slides} ({slides.length})
        </span>
        <button
          type="button"
          className="pe-btn"
          style={{ height: 24, minWidth: 24, padding: 0 }}
          title={labels.addSlide}
          aria-label={labels.addSlide}
          onClick={() => editor.addSlide()}
        >
          <IconPlus size={14} />
        </button>
      </div>

      <div className="pe-sidebar__list">
        {slides.map((slide, index) => (
          <SlideThumb
            key={slide.id}
            slide={slide}
            index={index}
            active={slide.id === currentId}
            size={size}
            canDelete={slides.length > 1}
            labels={labels}
            onSelect={editor.setCurrentSlide}
            onDuplicate={editor.duplicateSlide}
            onDelete={editor.deleteSlide}
            onDragStart={setDragIndex}
            onDragOver={() => {}}
            onDrop={handleDrop}
          />
        ))}
      </div>
    </aside>
  );
}
