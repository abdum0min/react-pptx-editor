import { memo, useEffect, useRef, type CSSProperties } from 'react';
import type { TextContent } from '../../model/types';

export interface TextElementViewProps {
  content: TextContent;
  editing: boolean;
  onChangeText: (text: string) => void;
  onCommitText: (text: string) => void;
  onEndEditing: () => void;
}

/**
 * Ported from the original `TextEditor`. The display node and the editing
 * textarea share one style object so glyphs do not shift when editing starts.
 *
 * Change from the original: the draft is committed on blur *and* on Escape,
 * and Escape restores the text the element had when editing began, which the
 * original had no way to do.
 */
function TextElementViewImpl({
  content,
  editing,
  onChangeText,
  onCommitText,
  onEndEditing,
}: TextElementViewProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const initialText = useRef(content.text);

  useEffect(() => {
    if (!editing) return;
    initialText.current = content.text;
    const node = ref.current;
    if (!node) return;
    node.focus();
    node.setSelectionRange(node.value.length, node.value.length);
    // Deliberately keyed on `editing` alone: `content.text` is read but not a
    // dependency, because re-running on every keystroke would fight the caret.
  }, [editing]);

  const style: CSSProperties = {
    width: '100%',
    height: '100%',
    margin: 0,
    padding: 0,
    border: 'none',
    outline: 'none',
    background: 'transparent',
    color: content.color,
    fontFamily: content.fontFamily,
    fontSize: `${content.fontSize}px`,
    fontWeight: content.fontWeight,
    fontStyle: content.fontStyle,
    textDecoration: content.textDecoration,
    textAlign: content.textAlign,
    lineHeight: content.lineHeight,
    letterSpacing: `${content.letterSpacing}px`,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    wordBreak: 'break-word',
  };

  if (editing) {
    return (
      <textarea
        ref={ref}
        value={content.text}
        spellCheck={false}
        onChange={(e) => onChangeText(e.target.value)}
        onBlur={(e) => {
          onCommitText(e.target.value);
          onEndEditing();
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') {
            e.preventDefault();
            onChangeText(initialText.current);
            onEndEditing();
          }
        }}
        onPointerDown={(e) => e.stopPropagation()}
        style={{ ...style, resize: 'none', overflow: 'hidden', cursor: 'text', display: 'block' }}
      />
    );
  }

  const justifyContent =
    content.verticalAlign === 'middle'
      ? 'center'
      : content.verticalAlign === 'bottom'
        ? 'flex-end'
        : 'flex-start';

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    >
      <div style={style}>{content.text}</div>
    </div>
  );
}

export const TextElementView = memo(TextElementViewImpl);
