import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { useSlideSize, useSlides } from '../react/hooks';
import { SlideView } from '../renderer/SlideView';
import { IconChevronLeft, IconChevronRight, IconX } from './icons';
import { mergeLabels, type EditorLabels } from './labels';

export interface PresenterProps {
  open: boolean;
  onClose: () => void;
  startIndex?: number;
  labels?: Partial<EditorLabels>;
  resolveUrl?: (url: string) => string;
}

/**
 * Fullscreen playback.
 *
 * Ported from the original `PresentationMode` minus the quiz-session scoring,
 * which belonged to the Soffia interactive-slides product. Keyboard, swipe,
 * fullscreen and letterboxing behave as before.
 */
export function Presenter({ open, onClose, startIndex = 0, labels: labelOverrides, resolveUrl }: PresenterProps) {
  const slides = useSlides();
  const size = useSlideSize();
  const labels = mergeLabels(labelOverrides);

  const [index, setIndex] = useState(startIndex);
  const [scale, setScale] = useState(1);
  const touchStartX = useRef<number | null>(null);

  const next = useCallback(() => setIndex((i) => Math.min(i + 1, slides.length - 1)), [slides.length]);
  const prev = useCallback(() => setIndex((i) => Math.max(i - 1, 0)), []);

  useEffect(() => {
    if (open) setIndex(Math.min(startIndex, slides.length - 1));
  }, [open, startIndex, slides.length]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowRight':
        case 'PageDown':
        case ' ':
          e.preventDefault();
          next();
          break;
        case 'ArrowLeft':
        case 'PageUp':
          e.preventDefault();
          prev();
          break;
        case 'Home':
          setIndex(0);
          break;
        case 'End':
          setIndex(slides.length - 1);
          break;
        case 'Escape':
          onClose();
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, next, prev, onClose, slides.length]);

  useEffect(() => {
    if (!open) return;

    const measure = () => setScale(Math.min(window.innerWidth / size.width, window.innerHeight / size.height));
    measure();
    window.addEventListener('resize', measure);

    // Fullscreen is best-effort: browsers reject it without a user gesture and
    // that should not stop playback.
    void document.documentElement.requestFullscreen?.().catch(() => {});

    return () => {
      window.removeEventListener('resize', measure);
      if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
    };
  }, [open, size.width, size.height]);

  if (!open || typeof document === 'undefined') return null;

  const slide = slides[index];
  if (!slide) return null;

  return createPortal(
    <div
      className="pe-presenter pe-root"
      role="dialog"
      aria-modal="true"
      aria-label={labels.present}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const start = touchStartX.current;
        touchStartX.current = null;
        if (start === null) return;
        const delta = start - (e.changedTouches[0]?.clientX ?? start);
        if (Math.abs(delta) > 50) (delta > 0 ? next : prev)();
      }}
      onClick={(e) => {
        // Click anywhere on the backdrop advances, like every other deck tool.
        if (e.target === e.currentTarget) next();
      }}
    >
      <div
        className="pe-presenter__stage"
        style={{ width: size.width, height: size.height, transform: `scale(${scale})` }}
      >
        <SlideView slide={slide} size={size} resolveUrl={resolveUrl} />
      </div>

      <div className="pe-presenter__bar">
        <button
          type="button"
          className="pe-btn"
          onClick={prev}
          disabled={index === 0}
          aria-label="Previous slide"
        >
          <IconChevronLeft size={18} />
        </button>
        <span className="pe-presenter__count">
          {index + 1} / {slides.length}
        </span>
        <button
          type="button"
          className="pe-btn"
          onClick={next}
          disabled={index === slides.length - 1}
          aria-label="Next slide"
        >
          <IconChevronRight size={18} />
        </button>
        <button type="button" className="pe-btn" onClick={onClose} aria-label={labels.exitPresent}>
          <IconX size={18} />
        </button>
      </div>
    </div>,
    document.body,
  );
}
