import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

import { ScaleContext } from '../react/context';
import {
  useCurrentSlide,
  useEditor,
  useSelectedIds,
  useSlideSize,
  useZoom,
} from '../react/hooks';
import { ElementView } from '../renderer/ElementView';
import { Guides } from '../renderer/Guides';
import { SelectionFrame } from '../renderer/SelectionFrame';
import { buildSnapTargets, snapRect, type Guide, type SnapTargets } from '../geometry/snap';
import { rectsIntersect, unionRect } from '../geometry/bounds';
import { angleFromCenter, resizeRect, snapAngle, type ResizeHandle } from '../geometry/transform';
import type { Rect, SlideElement } from '../model/types';
import { usePointerGesture } from '../interactions/usePointerGesture';
import { EMPTY_TRANSIENT, type TransientState } from '../interactions/types';

export interface SlideCanvasProps {
  /** Padding between the slide and the viewport edge, in CSS pixels. */
  padding?: number;
  accentColor?: string;
  resolveUrl?: (url: string) => string;
  onContextMenu?: (payload: { clientX: number; clientY: number; elementId?: string }) => void;
  className?: string;
}

interface MarqueeState {
  origin: { x: number; y: number };
  rect: Rect;
}

export function SlideCanvas({
  padding = 48,
  accentColor = '#2563EB',
  resolveUrl,
  onContextMenu,
  className,
}: SlideCanvasProps) {
  const editor = useEditor();
  const slide = useCurrentSlide();
  const slideSize = useSlideSize();
  const selectedIds = useSelectedIds();
  const zoom = useZoom();

  const viewportRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  const [fitScale, setFitScale] = useState(0.5);
  const [transient, setTransient] = useState<TransientState>(EMPTY_TRANSIENT);
  const [marquee, setMarquee] = useState<MarqueeState | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const scale = fitScale * zoom;

  /* ── viewport: fit the slide to the container ─────────────────────────── */

  useLayoutEffect(() => {
    const node = viewportRef.current;
    if (!node) return;

    const measure = () => {
      const availableW = node.clientWidth - padding * 2;
      const availableH = node.clientHeight - padding * 2;
      if (availableW <= 0 || availableH <= 0) return;
      setFitScale(Math.min(availableW / slideSize.width, availableH / slideSize.height));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [padding, slideSize.width, slideSize.height]);

  // Leaving a slide should not leave a text box in edit mode.
  useEffect(() => setEditingId(null), [slide?.id]);

  /* ── coordinate conversion ────────────────────────────────────────────── */

  const clientToSlide = useCallback(
    (clientX: number, clientY: number) => {
      const board = boardRef.current;
      if (!board) return { x: 0, y: 0 };
      const rect = board.getBoundingClientRect();
      return { x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale };
    },
    [scale],
  );

  /* ── drag ─────────────────────────────────────────────────────────────── */

  const dragRef = useRef<{
    ids: string[];
    primary: SlideElement;
    targets: SnapTargets;
  } | null>(null);

  const beginDrag = usePointerGesture(scale, {
    onMove: (ctx) => {
      const state = dragRef.current;
      if (!state) return;

      const { primary, targets } = state;
      let dx = ctx.dx;
      let dy = ctx.dy;
      let guides: Guide[] = [];

      // Shift locks the drag to the dominant axis.
      if (ctx.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      } else {
        const snapped = snapRect(
          { x: primary.x + dx, y: primary.y + dy, width: primary.width, height: primary.height },
          targets,
        );
        dx = snapped.x - primary.x;
        dy = snapped.y - primary.y;
        guides = snapped.guides;
      }

      setTransient({ ...EMPTY_TRANSIENT, drag: { ids: state.ids, dx, dy }, guides });
    },
    onEnd: (_ctx, cancelled) => {
      const state = dragRef.current;
      const drag = transientRef.current.drag;
      dragRef.current = null;
      setTransient(EMPTY_TRANSIENT);

      if (cancelled || !state || !drag) return;
      if (drag.dx === 0 && drag.dy === 0) return;

      // One commit for the whole gesture — so one history entry, and the
      // pre-drag state is what undo restores.
      editor.translateElements(state.ids, drag.dx, drag.dy);
    },
  });

  // `onEnd` runs in a stable callback, so it reads transient through a ref.
  const transientRef = useRef(transient);
  transientRef.current = transient;

  const handleElementPointerDown = useCallback(
    (element: SlideElement) => (e: ReactPointerEvent) => {
      if (element.locked || editingId === element.id) return;
      if (e.button !== 0) return;

      const current = editor.getState().selectedElementIds;
      const additive = e.shiftKey || e.metaKey || e.ctrlKey;

      let ids: string[];
      if (additive) {
        editor.toggleSelect(element.id);
        ids = editor.getState().selectedElementIds;
      } else if (current.includes(element.id)) {
        // Already part of a multi-selection: drag the whole set.
        ids = current;
      } else {
        editor.select([element.id]);
        ids = [element.id];
      }

      if (ids.length === 0 || !ids.includes(element.id)) return;

      const slideElements = slide?.elements ?? [];
      const moving = new Set(ids);
      dragRef.current = {
        ids,
        primary: element,
        // Built once per gesture — the original rebuilt this list on every
        // animation frame.
        targets: buildSnapTargets(
          slideElements.filter((el) => !moving.has(el.id)),
          slideSize,
        ),
      };

      beginDrag(e);
    },
    [editor, editingId, slide, slideSize, beginDrag],
  );

  /* ── resize ───────────────────────────────────────────────────────────── */

  const resizeRef = useRef<{ element: SlideElement; handle: ResizeHandle } | null>(null);

  const beginResize = usePointerGesture(scale, {
    onMove: (ctx) => {
      const state = resizeRef.current;
      if (!state) return;
      const next = resizeRect(
        { x: state.element.x, y: state.element.y, width: state.element.width, height: state.element.height },
        state.handle,
        ctx.dx,
        ctx.dy,
        state.element.rotation,
        { preserveAspect: ctx.shiftKey, fromCenter: ctx.altKey },
      );
      setTransient({ ...EMPTY_TRANSIENT, resize: { id: state.element.id, ...next } });
    },
    onEnd: (_ctx, cancelled) => {
      const state = resizeRef.current;
      const resize = transientRef.current.resize;
      resizeRef.current = null;
      setTransient(EMPTY_TRANSIENT);

      if (cancelled || !state || !resize) return;
      const { id, ...rect } = resize;
      editor.updateElement(id, rect);
    },
  });

  const handleResizeStart = useCallback(
    (element: SlideElement) => (handle: ResizeHandle, e: ReactPointerEvent) => {
      resizeRef.current = { element, handle };
      beginResize(e);
    },
    [beginResize],
  );

  /* ── rotate ───────────────────────────────────────────────────────────── */

  const rotateRef = useRef<{ element: SlideElement; center: { x: number; y: number } } | null>(null);

  const beginRotate = usePointerGesture(scale, {
    onMove: (ctx) => {
      const state = rotateRef.current;
      if (!state) return;
      const raw = angleFromCenter(state.center, { x: ctx.clientX, y: ctx.clientY });
      setTransient({
        ...EMPTY_TRANSIENT,
        rotate: { id: state.element.id, rotation: ctx.shiftKey ? snapAngle(raw, 15) : Math.round(raw) },
      });
    },
    onEnd: (_ctx, cancelled) => {
      const state = rotateRef.current;
      const rotate = transientRef.current.rotate;
      rotateRef.current = null;
      setTransient(EMPTY_TRANSIENT);

      if (cancelled || !state || !rotate) return;
      editor.updateElement(rotate.id, { rotation: rotate.rotation });
    },
  });

  const handleRotateStart = useCallback(
    (element: SlideElement) => (e: ReactPointerEvent) => {
      const board = boardRef.current;
      if (!board) return;
      const rect = board.getBoundingClientRect();
      rotateRef.current = {
        element,
        center: {
          x: rect.left + (element.x + element.width / 2) * scale,
          y: rect.top + (element.y + element.height / 2) * scale,
        },
      };
      beginRotate(e);
    },
    [beginRotate, scale],
  );

  /* ── marquee selection ────────────────────────────────────────────────── */

  const marqueeRef = useRef<{ origin: { x: number; y: number }; additive: boolean; base: string[] } | null>(null);

  const beginMarquee = usePointerGesture(scale, {
    onMove: (ctx) => {
      const state = marqueeRef.current;
      if (!state || !slide) return;

      const current = clientToSlide(ctx.clientX, ctx.clientY);
      const rect: Rect = {
        x: Math.min(state.origin.x, current.x),
        y: Math.min(state.origin.y, current.y),
        width: Math.abs(current.x - state.origin.x),
        height: Math.abs(current.y - state.origin.y),
      };
      setMarquee({ origin: state.origin, rect });

      if (rect.width < 3 && rect.height < 3) return;

      const hits = slide.elements
        .filter((el) => !el.locked)
        .filter((el) => rectsIntersect(rect, { x: el.x, y: el.y, width: el.width, height: el.height }))
        .map((el) => el.id);

      editor.select(state.additive ? [...new Set([...state.base, ...hits])] : hits);
    },
    onEnd: () => {
      marqueeRef.current = null;
      setMarquee(null);
    },
  });

  const handleBackgroundPointerDown = useCallback(
    (e: ReactPointerEvent) => {
      if (e.button !== 0) return;
      // Only when the press really started on the background, not on an element.
      if (e.target !== e.currentTarget) return;

      setEditingId(null);
      const additive = e.shiftKey || e.metaKey || e.ctrlKey;
      const base = editor.getState().selectedElementIds;
      if (!additive) editor.clearSelection();

      marqueeRef.current = {
        origin: clientToSlide(e.clientX, e.clientY),
        additive,
        base,
      };
      beginMarquee(e);
    },
    [editor, clientToSlide, beginMarquee],
  );

  /* ── derived render data ──────────────────────────────────────────────── */

  const ordered = useMemo(
    () => (slide ? [...slide.elements].sort((a, b) => a.zIndex - b.zIndex) : []),
    [slide],
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  /** Geometry after transient overrides — what actually gets painted. */
  const geometryOf = useCallback(
    (el: SlideElement) => {
      const t = transient;
      if (t.resize && t.resize.id === el.id) {
        return {
          x: t.resize.x,
          y: t.resize.y,
          width: t.resize.width,
          height: t.resize.height,
          rotation: el.rotation,
        };
      }
      if (t.rotate && t.rotate.id === el.id) {
        return { x: el.x, y: el.y, width: el.width, height: el.height, rotation: t.rotate.rotation };
      }
      if (t.drag && t.drag.ids.includes(el.id)) {
        return {
          x: el.x + t.drag.dx,
          y: el.y + t.drag.dy,
          width: el.width,
          height: el.height,
          rotation: el.rotation,
        };
      }
      return { x: el.x, y: el.y, width: el.width, height: el.height, rotation: el.rotation };
    },
    [transient],
  );

  const selectedElements = useMemo(
    () => ordered.filter((el) => selectedSet.has(el.id)),
    [ordered, selectedSet],
  );

  /** Single selection gets handles; a multi-selection gets one plain outline. */
  const singleSelected = selectedElements.length === 1 ? selectedElements[0] : undefined;

  const multiBounds = useMemo(() => {
    if (selectedElements.length < 2) return null;
    return unionRect(selectedElements.map((el) => geometryOf(el)));
  }, [selectedElements, geometryOf]);

  if (!slide) return null;

  return (
    <ScaleContext.Provider value={scale}>
      <div
        ref={viewportRef}
        className={className}
        style={{
          position: 'relative',
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          overflow: 'auto',
          display: 'grid',
          placeItems: 'center',
          background: 'var(--pe-canvas-bg, #E9ECF1)',
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          onContextMenu?.({ clientX: e.clientX, clientY: e.clientY });
        }}
      >
        <div
          style={{
            width: slideSize.width * scale,
            height: slideSize.height * scale,
            position: 'relative',
            flex: '0 0 auto',
          }}
        >
          <div
            ref={boardRef}
            data-testid="slide-board"
            onPointerDown={handleBackgroundPointerDown}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: slideSize.width,
              height: slideSize.height,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              background: slide.background,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              boxShadow: '0 12px 40px rgba(15,18,24,.14)',
              touchAction: 'none',
            }}
          >
            {ordered.map((element) => {
              const g = geometryOf(element);
              return (
                <ElementView
                  key={element.id}
                  element={element}
                  x={g.x}
                  y={g.y}
                  width={g.width}
                  height={g.height}
                  rotation={g.rotation}
                  interactive={!element.locked}
                  editing={editingId === element.id}
                  resolveUrl={resolveUrl}
                  onPointerDown={handleElementPointerDown(element)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (element.type === 'text' && !element.locked) {
                      editor.select([element.id]);
                      setEditingId(element.id);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!editor.getState().selectedElementIds.includes(element.id)) {
                      editor.select([element.id]);
                    }
                    onContextMenu?.({ clientX: e.clientX, clientY: e.clientY, elementId: element.id });
                  }}
                  onChangeText={(text) =>
                    editor.updateElement(element.id, { content: { text } }, { label: `text:${element.id}` })
                  }
                  onCommitText={(text) =>
                    editor.updateElement(element.id, { content: { text } }, { label: `text:${element.id}` })
                  }
                  onEndEditing={() => setEditingId(null)}
                />
              );
            })}

            {/* selection chrome */}
            {singleSelected && editingId !== singleSelected.id && (
              <SelectionFrame
                rect={geometryOf(singleSelected)}
                rotation={geometryOf(singleSelected).rotation}
                scale={scale}
                color={accentColor}
                showHandles
                onResizeStart={handleResizeStart(singleSelected)}
                onRotateStart={handleRotateStart(singleSelected)}
              />
            )}

            {multiBounds && (
              <>
                <SelectionFrame
                  rect={multiBounds}
                  rotation={0}
                  scale={scale}
                  color={accentColor}
                  showHandles={false}
                />
                {selectedElements.map((el) => (
                  <SelectionFrame
                    key={el.id}
                    rect={geometryOf(el)}
                    rotation={geometryOf(el).rotation}
                    scale={scale}
                    color={`${accentColor}66`}
                    showHandles={false}
                  />
                ))}
              </>
            )}

            <Guides guides={transient.guides} scale={scale} color={accentColor} />

            {marquee && (marquee.rect.width > 2 || marquee.rect.height > 2) && (
              <div
                style={{
                  position: 'absolute',
                  left: marquee.rect.x,
                  top: marquee.rect.y,
                  width: marquee.rect.width,
                  height: marquee.rect.height,
                  background: `${accentColor}1A`,
                  border: `${1 / scale}px solid ${accentColor}`,
                  pointerEvents: 'none',
                  zIndex: 3_000_000,
                }}
              />
            )}
          </div>
        </div>
      </div>
    </ScaleContext.Provider>
  );
}
