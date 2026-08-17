import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

export interface GestureContext {
  /** Pointer delta since gesture start, in CSS pixels. */
  dxRaw: number;
  dyRaw: number;
  /** Pointer delta divided by the canvas scale — i.e. in slide units. */
  dx: number;
  dy: number;
  clientX: number;
  clientY: number;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
}

export interface GestureHandlers {
  onStart?: (e: ReactPointerEvent) => void;
  onMove: (ctx: GestureContext) => void;
  onEnd: (ctx: GestureContext, cancelled: boolean) => void;
}

/**
 * Pointer-based drag loop, shared by drag / resize / rotate / marquee.
 *
 * Three things it fixes relative to the original, which bound
 * `window.addEventListener('mousemove' | 'mouseup')` by hand in three places:
 *
 *  - it uses pointer events with `setPointerCapture`, so touch and pen work
 *    and the gesture survives the pointer leaving the element;
 *  - it takes the scale as an argument instead of recovering it by parsing
 *    `getComputedStyle().transform` off a DOM ancestor;
 *  - `requestAnimationFrame` coalescing and listener teardown are in one place
 *    rather than duplicated per gesture.
 */
export function usePointerGesture(scale: number, handlers: GestureHandlers) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const scaleRef = useRef(scale);
  scaleRef.current = scale;

  const active = useRef(false);

  /**
   * Teardown for the gesture in flight, so unmounting mid-drag does not leave
   * five window listeners and a queued animation frame behind. It detaches
   * only — `onEnd` belongs to a component that no longer exists.
   */
  const teardownRef = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      teardownRef.current?.();
      teardownRef.current = null;
    },
    [],
  );

  return useCallback((e: ReactPointerEvent) => {
    // Primary button only — right-click opens the context menu instead.
    if (e.button !== 0 || active.current) return;

    e.stopPropagation();
    active.current = true;

    const startX = e.clientX;
    const startY = e.clientY;
    const target = e.currentTarget as HTMLElement;
    const pointerId = e.pointerId;

    try {
      target.setPointerCapture(pointerId);
    } catch {
      // Capture is best-effort; the window listeners below still work.
    }

    handlersRef.current.onStart?.(e);

    let frame = 0;
    let latest: GestureContext = {
      dxRaw: 0,
      dyRaw: 0,
      dx: 0,
      dy: 0,
      clientX: startX,
      clientY: startY,
      shiftKey: e.shiftKey,
      altKey: e.altKey,
      metaKey: e.metaKey,
      ctrlKey: e.ctrlKey,
    };

    const toContext = (ev: PointerEvent | KeyboardEvent): GestureContext => {
      if ('clientX' in ev) {
        const s = scaleRef.current || 1;
        const dxRaw = ev.clientX - startX;
        const dyRaw = ev.clientY - startY;
        return {
          dxRaw,
          dyRaw,
          dx: dxRaw / s,
          dy: dyRaw / s,
          clientX: ev.clientX,
          clientY: ev.clientY,
          shiftKey: ev.shiftKey,
          altKey: ev.altKey,
          metaKey: ev.metaKey,
          ctrlKey: ev.ctrlKey,
        };
      }
      // Keyboard event: reuse the last pointer position, refresh modifiers.
      return { ...latest, shiftKey: ev.shiftKey, altKey: ev.altKey };
    };

    const onMove = (ev: PointerEvent) => {
      latest = toContext(ev);
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        handlersRef.current.onMove(latest);
      });
    };

    // Holding or releasing Shift/Alt mid-gesture changes constrain behaviour,
    // so replay the last position when a modifier toggles.
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Shift' && ev.key !== 'Alt' && ev.key !== 'Escape') return;
      if (ev.key === 'Escape') {
        finish(true);
        return;
      }
      latest = toContext(ev);
      handlersRef.current.onMove(latest);
    };

    const detach = () => {
      if (!active.current) return false;
      active.current = false;
      teardownRef.current = null;

      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);

      try {
        target.releasePointerCapture(pointerId);
      } catch {
        /* already released */
      }
      return true;
    };

    const finish = (cancelled: boolean) => {
      if (!detach()) return;
      handlersRef.current.onEnd(latest, cancelled);
    };

    const onUp = (ev: PointerEvent) => {
      latest = toContext(ev);
      finish(false);
    };
    const onCancel = () => finish(true);

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    teardownRef.current = detach;
  }, []);
}
