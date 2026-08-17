import {
  memo,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';

import type { SlideElement } from '../model/types';
import { TextElementView } from './elements/TextElementView';
import { ShapeElementView } from './elements/ShapeElementView';
import { ImageElementView } from './elements/ImageElementView';

export interface ElementViewProps {
  element: SlideElement;
  /**
   * Geometry to paint with. During a gesture this is the transient value from
   * the canvas, not `element` — the document is only written on release, so a
   * drag never touches the store or history.
   */
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  interactive: boolean;
  editing: boolean;
  onPointerDown?: (e: ReactPointerEvent) => void;
  onDoubleClick?: (e: ReactMouseEvent) => void;
  onContextMenu?: (e: ReactMouseEvent) => void;
  onChangeText?: (text: string) => void;
  onCommitText?: (text: string) => void;
  onEndEditing?: () => void;
  resolveUrl?: (url: string) => string;
}

const noop = () => {};

function ElementViewImpl({
  element,
  x,
  y,
  width,
  height,
  rotation,
  interactive,
  editing,
  onPointerDown,
  onDoubleClick,
  onContextMenu,
  onChangeText,
  onCommitText,
  onEndEditing,
  resolveUrl,
}: ElementViewProps) {
  const style: CSSProperties = {
    position: 'absolute',
    left: 0,
    top: 0,
    width: `${width}px`,
    height: `${height}px`,
    // translate3d before rotate: the element pivots about its own centre,
    // matching how PPTX and the exporter interpret rotation.
    transform: `translate3d(${x}px, ${y}px, 0) rotate(${rotation}deg)`,
    zIndex: element.zIndex,
    opacity: element.content.opacity,
    userSelect: 'none',
    cursor: !interactive ? 'default' : editing ? 'text' : 'move',
    // Locked elements still paint but never receive pointer events.
    pointerEvents: interactive ? 'auto' : 'none',
    borderRadius:
      element.type === 'image' || element.type === 'shape'
        ? `${element.content.borderRadius}px`
        : undefined,
    overflow: element.type === 'image' ? 'hidden' : 'visible',
  };

  const renderContent = () => {
    switch (element.type) {
      case 'text':
        return (
          <TextElementView
            content={element.content}
            editing={editing}
            onChangeText={onChangeText ?? noop}
            onCommitText={onCommitText ?? noop}
            onEndEditing={onEndEditing ?? noop}
          />
        );
      case 'shape':
        return <ShapeElementView content={element.content} width={width} height={height} />;
      case 'image':
        return <ImageElementView content={element.content} resolveUrl={resolveUrl} />;
    }
  };

  return (
    <div
      data-element-id={element.id}
      data-element-type={element.type}
      style={style}
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
    >
      {renderContent()}
    </div>
  );
}

/**
 * Memoised on primitive geometry props rather than on the element object, so a
 * store write that does not touch this element cannot re-render it. In the
 * original this component was also wrapped in `React.memo`, but it subscribed
 * to the whole store internally, which defeated the memo entirely.
 */
export const ElementView = memo(ElementViewImpl);
