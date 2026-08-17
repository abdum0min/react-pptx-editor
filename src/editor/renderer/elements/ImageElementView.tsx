import { memo, useEffect, useState } from 'react';
import type { ImageContent } from '../../model/types';

export interface ImageElementViewProps {
  content: ImageContent;
  /** Optional URL rewrite (signed URLs, CDN prefix, proxy). */
  resolveUrl?: (url: string) => string;
}

/**
 * Ported from the original `ImageElement`, with the Soffia design tokens and
 * the lucide icon replaced by a self-contained placeholder so the renderer has
 * no styling or icon dependency.
 */
function ImageElementViewImpl({ content, resolveUrl }: ImageElementViewProps) {
  const [failed, setFailed] = useState(false);
  const src = resolveUrl ? resolveUrl(content.url) : content.url;

  // A new URL deserves a fresh attempt — otherwise replacing a broken image
  // leaves the placeholder stuck.
  useEffect(() => setFailed(false), [src]);

  if (!src || failed) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          background: 'rgba(127,127,127,0.10)',
          border: '1px dashed rgba(127,127,127,0.45)',
          color: 'rgba(90,90,90,0.85)',
          fontSize: 14,
          fontFamily: 'system-ui, sans-serif',
          pointerEvents: 'none',
        }}
      >
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <path d="m21 15-5-5L5 21" />
        </svg>
        <span>{src ? 'Image unavailable' : 'No image'}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={content.alt}
      // Required for the PPTX exporter to read the pixels back off a canvas.
      crossOrigin="anonymous"
      draggable={false}
      onError={() => setFailed(true)}
      style={{
        width: '100%',
        height: '100%',
        objectFit: content.objectFit,
        display: 'block',
        pointerEvents: 'none',
        userSelect: 'none',
      }}
    />
  );
}

export const ImageElementView = memo(ImageElementViewImpl);
