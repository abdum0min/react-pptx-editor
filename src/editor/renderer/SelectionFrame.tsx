import { memo, type PointerEvent as ReactPointerEvent } from 'react';

import { RESIZE_HANDLES, type ResizeHandle } from '../geometry/transform';
import type { Rect } from '../model/types';

export interface SelectionFrameProps {
  rect: Rect;
  rotation: number;
  /** Canvas scale, so chrome keeps a constant on-screen size at any zoom. */
  scale: number;
  color: string;
  showHandles: boolean;
  onResizeStart?: (handle: ResizeHandle, e: ReactPointerEvent) => void;
  onRotateStart?: (e: ReactPointerEvent) => void;
}

const HANDLE_CURSOR: Record<ResizeHandle, string> = {
  nw: 'nwse-resize',
  n: 'ns-resize',
  ne: 'nesw-resize',
  e: 'ew-resize',
  se: 'nwse-resize',
  s: 'ns-resize',
  sw: 'nesw-resize',
  w: 'ew-resize',
};

function handleOffset(handle: ResizeHandle): { left: string; top: string } {
  const left = handle.includes('w') ? '0%' : handle.includes('e') ? '100%' : '50%';
  const top = handle.includes('n') ? '0%' : handle.includes('s') ? '100%' : '50%';
  return { left, top };
}

/**
 * The transform chrome. In the original this was rendered inside the element's
 * own rotated box by `ElementRenderer`; extracting it means the outline and
 * handles are drawn once for the selection rather than per element, and the
 * element renderer no longer needs to know anything about selection.
 */
function SelectionFrameImpl({
  rect,
  rotation,
  scale,
  color,
  showHandles,
  onResizeStart,
  onRotateStart,
}: SelectionFrameProps) {
  const px = (n: number) => `${n / scale}px`;
  const handleSize = 10 / scale;

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: rect.width,
        height: rect.height,
        transform: `translate3d(${rect.x}px, ${rect.y}px, 0) rotate(${rotation}deg)`,
        outline: `${px(1.5)} solid ${color}`,
        pointerEvents: 'none',
        zIndex: 1_000_000,
      }}
    >
      {showHandles && (
        <>
          {/* rotate stalk + knob */}
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: px(-28),
              width: px(1.5),
              height: px(28),
              background: color,
              transform: 'translateX(-50%)',
              pointerEvents: 'none',
            }}
          />
          <div
            onPointerDown={onRotateStart}
            role="slider"
            aria-label="Rotate"
            aria-valuenow={Math.round(rotation)}
            aria-valuemin={0}
            aria-valuemax={360}
            tabIndex={-1}
            style={{
              position: 'absolute',
              left: '50%',
              top: px(-28),
              width: handleSize,
              height: handleSize,
              marginLeft: -handleSize / 2,
              marginTop: -handleSize,
              borderRadius: '50%',
              background: '#fff',
              border: `${px(1.5)} solid ${color}`,
              cursor: 'grab',
              pointerEvents: 'auto',
              touchAction: 'none',
            }}
          />

          {RESIZE_HANDLES.map((handle) => {
            const { left, top } = handleOffset(handle);
            const isEdge = handle.length === 1;
            return (
              <div
                key={handle}
                data-handle={handle}
                onPointerDown={(e) => onResizeStart?.(handle, e)}
                style={{
                  position: 'absolute',
                  left,
                  top,
                  width: handleSize,
                  height: handleSize,
                  marginLeft: -handleSize / 2,
                  marginTop: -handleSize / 2,
                  background: '#fff',
                  border: `${px(1.5)} solid ${color}`,
                  borderRadius: isEdge ? px(2) : '50%',
                  cursor: HANDLE_CURSOR[handle],
                  pointerEvents: 'auto',
                  touchAction: 'none',
                }}
              />
            );
          })}
        </>
      )}
    </div>
  );
}

export const SelectionFrame = memo(SelectionFrameImpl);
