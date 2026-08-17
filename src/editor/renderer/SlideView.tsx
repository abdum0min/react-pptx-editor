import { memo } from 'react';

import type { Slide, Size } from '../model/types';
import { ElementView } from './ElementView';

export interface SlideViewProps {
  slide: Slide;
  size: Size;
  resolveUrl?: (url: string) => string;
  className?: string;
}

/**
 * Read-only render of one slide at its natural size. Thumbnails, the presenter
 * and the export preview all use this; the editable canvas builds on the same
 * `ElementView` but adds interaction.
 *
 * Elements are painted in z-order rather than array order so what you see
 * matches what the PPTX exporter writes.
 */
function SlideViewImpl({ slide, size, resolveUrl, className }: SlideViewProps) {
  const ordered = [...slide.elements].sort((a, b) => a.zIndex - b.zIndex);

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        width: size.width,
        height: size.height,
        background: slide.background,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        overflow: 'hidden',
      }}
    >
      {ordered.map((element) => (
        <ElementView
          key={element.id}
          element={element}
          x={element.x}
          y={element.y}
          width={element.width}
          height={element.height}
          rotation={element.rotation}
          interactive={false}
          editing={false}
          resolveUrl={resolveUrl}
        />
      ))}
    </div>
  );
}

export const SlideView = memo(SlideViewImpl);
