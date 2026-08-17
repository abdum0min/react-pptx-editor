import { memo } from 'react';
import type { ShapeContent } from '../../model/types';

export interface ShapeElementViewProps {
  content: ShapeContent;
  width: number;
  height: number;
}

/**
 * Ported from the original `ShapeElement`: an inline SVG on a 0..100 viewBox
 * with `preserveAspectRatio="none"`, so the shape stretches with the element
 * while `vector-effect: non-scaling-stroke` keeps the outline an even width.
 */
function ShapeElementViewImpl({ content, width, height }: ShapeElementViewProps) {
  const hasStroke = content.borderStyle !== 'none' && content.strokeWidth > 0;

  const common = {
    fill: content.fillColor || 'transparent',
    stroke: hasStroke ? content.strokeColor : 'transparent',
    strokeWidth: hasStroke ? content.strokeWidth : 0,
    strokeDasharray:
      content.borderStyle === 'dashed' ? '10,10' : content.borderStyle === 'dotted' ? '3,5' : undefined,
    vectorEffect: 'non-scaling-stroke' as const,
  };

  const renderShape = () => {
    switch (content.shapeType) {
      case 'circle':
        return <ellipse cx="50" cy="50" rx="50" ry="50" {...common} />;
      case 'triangle':
        return <polygon points="50,0 100,100 0,100" {...common} />;
      case 'star':
        return <polygon points="50,5 61,35 98,35 68,57 79,91 50,70 21,91 32,57 2,35 39,35" {...common} />;
      case 'rectangle':
      default: {
        // borderRadius is authored in slide units but the viewBox is 0..100,
        // so it has to be converted per axis. Clamped at 50 (a full pill).
        const rx = width > 0 ? Math.min((content.borderRadius / width) * 100, 50) : 0;
        const ry = height > 0 ? Math.min((content.borderRadius / height) * 100, 50) : 0;
        return <rect x="0" y="0" width="100" height="100" rx={rx} ry={ry} {...common} />;
      }
    }
  };

  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      style={{ display: 'block', overflow: 'visible', pointerEvents: 'none' }}
    >
      {renderShape()}
    </svg>
  );
}

export const ShapeElementView = memo(ShapeElementViewImpl);
