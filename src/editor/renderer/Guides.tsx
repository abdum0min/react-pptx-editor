import { memo } from 'react';
import type { Guide } from '../geometry/snap';

export interface GuidesProps {
  guides: Guide[];
  color?: string;
  /** Canvas scale, so the guide stays 1px on screen at any zoom. */
  scale: number;
}

/** Ported from the original `GuidesRenderer`, with the colour injectable. */
function GuidesImpl({ guides, color = '#2563EB', scale }: GuidesProps) {
  const thickness = Math.max(0.5, 1 / scale);

  return (
    <>
      {guides.map((guide) => (
        <div
          key={`${guide.axis}-${guide.position}`}
          style={{
            position: 'absolute',
            background: color,
            pointerEvents: 'none',
            zIndex: 2_000_000,
            ...(guide.axis === 'y'
              ? { top: guide.position, left: 0, right: 0, height: thickness }
              : { left: guide.position, top: 0, bottom: 0, width: thickness }),
          }}
        />
      ))}
    </>
  );
}

export const Guides = memo(GuidesImpl);
