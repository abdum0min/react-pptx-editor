import { useEditor, useSelectedElements } from '../react/hooks';
import type { ShapeContent, TextContent } from '../model/types';
import {
  IconAlignCenter,
  IconAlignJustify,
  IconAlignLeft,
  IconAlignRight,
  IconArrowDown,
  IconArrowUp,
  IconBold,
  IconBringFront,
  IconItalic,
  IconSendBack,
  IconTrash,
  IconUnderline,
} from './icons';
import { mergeLabels, type EditorLabels } from './labels';

export interface ElementToolbarProps {
  labels?: Partial<EditorLabels>;
  fontFamilies?: string[];
}

const DEFAULT_FONTS = [
  'Inter, system-ui, sans-serif',
  'Georgia, serif',
  'Arial, Helvetica, sans-serif',
  '"Times New Roman", serif',
  '"Courier New", monospace',
];

function Swatch({ value, onChange, title }: { value: string; onChange: (v: string) => void; title: string }) {
  // A colour input cannot render `transparent`; fall back to a neutral so the
  // native picker still opens on a shape with no fill.
  const safe = /^#[0-9a-f]{6}$/i.test(value) ? value : '#000000';
  return (
    <label className="pe-swatch" title={title} style={{ background: value || 'transparent' }}>
      <input type="color" value={safe} onChange={(e) => onChange(e.target.value)} aria-label={title} />
    </label>
  );
}

/**
 * Contextual formatting bar.
 *
 * The original positioned itself in canvas coordinates with a hand-written
 * clamp against a `CANVAS_HEIGHT` constant imported from the template engine,
 * which meant it could overlap the element it was editing and broke at any
 * canvas size. Docking it to the viewport is simpler and always reachable.
 */
export function ElementToolbar({ labels: labelOverrides, fontFamilies = DEFAULT_FONTS }: ElementToolbarProps) {
  const editor = useEditor();
  const selected = useSelectedElements();
  const labels = mergeLabels(labelOverrides);

  if (selected.length === 0) return null;

  const ids = selected.map((el) => el.id);
  const first = selected[0];
  if (!first) return null;

  // Narrow off `first` itself: `every` cannot prove anything about the
  // individual element TypeScript is holding.
  const allText = selected.every((el) => el.type === 'text');
  const allShape = selected.every((el) => el.type === 'shape');

  const patchContent = (content: Record<string, unknown>) => editor.updateElements(ids, { content });

  const textContent: TextContent | null = allText && first.type === 'text' ? first.content : null;
  const shapeContent: ShapeContent | null = allShape && first.type === 'shape' ? first.content : null;
  const isBold = textContent
    ? textContent.fontWeight === 700 || textContent.fontWeight === 'bold' || Number(textContent.fontWeight) >= 600
    : false;

  return (
    <div className="pe-panel pe-element-toolbar" onPointerDown={(e) => e.stopPropagation()}>
      {textContent && (
        <>
          <select
            className="pe-select"
            value={textContent.fontFamily}
            aria-label={labels.fontFamily}
            onChange={(e) => patchContent({ fontFamily: e.target.value })}
          >
            {fontFamilies.map((font) => (
              <option key={font} value={font}>
                {font.split(',')[0]?.replace(/["']/g, '')}
              </option>
            ))}
          </select>

          <input
            className="pe-input"
            style={{ width: 52 }}
            type="number"
            min={4}
            max={800}
            value={textContent.fontSize}
            aria-label={labels.fontSize}
            title={labels.fontSize}
            onChange={(e) => patchContent({ fontSize: Number(e.target.value) || 12 })}
          />

          <Swatch
            value={textContent.color}
            title={labels.textColor}
            onChange={(color) => patchContent({ color })}
          />

          <span className="pe-divider" />

          <button
            type="button"
            className={`pe-btn${isBold ? ' pe-btn--active' : ''}`}
            title={labels.bold}
            aria-label={labels.bold}
            aria-pressed={isBold}
            onClick={() => patchContent({ fontWeight: isBold ? 400 : 700 })}
          >
            <IconBold size={15} />
          </button>
          <button
            type="button"
            className={`pe-btn${textContent.fontStyle === 'italic' ? ' pe-btn--active' : ''}`}
            title={labels.italic}
            aria-label={labels.italic}
            aria-pressed={textContent.fontStyle === 'italic'}
            onClick={() =>
              patchContent({ fontStyle: textContent.fontStyle === 'italic' ? 'normal' : 'italic' })
            }
          >
            <IconItalic size={15} />
          </button>
          <button
            type="button"
            className={`pe-btn${textContent.textDecoration === 'underline' ? ' pe-btn--active' : ''}`}
            title={labels.underline}
            aria-label={labels.underline}
            aria-pressed={textContent.textDecoration === 'underline'}
            onClick={() =>
              patchContent({
                textDecoration: textContent.textDecoration === 'underline' ? 'none' : 'underline',
              })
            }
          >
            <IconUnderline size={15} />
          </button>

          <span className="pe-divider" />

          {([
            ['left', IconAlignLeft, labels.alignLeft],
            ['center', IconAlignCenter, labels.alignCenterX],
            ['right', IconAlignRight, labels.alignRight],
            ['justify', IconAlignJustify, labels.distributeH],
          ] as const).map(([align, IconComponent, title]) => (
            <button
              key={align}
              type="button"
              className={`pe-btn${textContent.textAlign === align ? ' pe-btn--active' : ''}`}
              title={title}
              aria-label={title}
              aria-pressed={textContent.textAlign === align}
              onClick={() => patchContent({ textAlign: align })}
            >
              <IconComponent size={15} />
            </button>
          ))}

          <span className="pe-divider" />
        </>
      )}

      {shapeContent && (
        <>
          <span className="pe-field">{labels.fill}</span>
          <Swatch
            value={shapeContent.fillColor}
            title={labels.fill}
            onChange={(fillColor) => patchContent({ fillColor })}
          />

          <span className="pe-field">{labels.stroke}</span>
          <Swatch
            value={shapeContent.strokeColor}
            title={labels.stroke}
            onChange={(strokeColor) => patchContent({ strokeColor })}
          />
          <input
            className="pe-input"
            style={{ width: 44 }}
            type="number"
            min={0}
            max={80}
            value={shapeContent.strokeWidth}
            aria-label={labels.stroke}
            onChange={(e) => patchContent({ strokeWidth: Math.max(0, Number(e.target.value) || 0) })}
          />

          <span className="pe-field">{labels.radius}</span>
          <input
            className="pe-input"
            style={{ width: 48 }}
            type="number"
            min={0}
            value={shapeContent.borderRadius}
            aria-label={labels.radius}
            onChange={(e) => patchContent({ borderRadius: Math.max(0, Number(e.target.value) || 0) })}
          />

          <span className="pe-divider" />
        </>
      )}

      <span className="pe-field">{labels.opacity}</span>
      <input
        className="pe-input"
        style={{ width: 52 }}
        type="number"
        min={0}
        max={100}
        value={Math.round(first.content.opacity * 100)}
        aria-label={labels.opacity}
        onChange={(e) => {
          const pct = Math.min(100, Math.max(0, Number(e.target.value) || 0));
          patchContent({ opacity: pct / 100 });
        }}
      />

      <span className="pe-divider" />

      <button type="button" className="pe-btn" title={labels.bringToFront} aria-label={labels.bringToFront} onClick={() => editor.reorder(ids, 'front')}>
        <IconBringFront size={15} />
      </button>
      <button type="button" className="pe-btn" title={labels.bringForward} aria-label={labels.bringForward} onClick={() => editor.reorder(ids, 'forward')}>
        <IconArrowUp size={15} />
      </button>
      <button type="button" className="pe-btn" title={labels.sendBackward} aria-label={labels.sendBackward} onClick={() => editor.reorder(ids, 'backward')}>
        <IconArrowDown size={15} />
      </button>
      <button type="button" className="pe-btn" title={labels.sendToBack} aria-label={labels.sendToBack} onClick={() => editor.reorder(ids, 'back')}>
        <IconSendBack size={15} />
      </button>

      <span className="pe-divider" />

      <button
        type="button"
        className="pe-btn pe-btn--danger"
        title={labels.delete}
        aria-label={labels.delete}
        onClick={() => editor.deleteElements(ids)}
      >
        <IconTrash size={15} />
      </button>
    </div>
  );
}
