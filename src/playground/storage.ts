import type { Presentation } from '../editor';
import { normalizePresentation } from '../editor';

/**
 * Playground persistence.
 *
 * Lives in the demo app, NOT in the editor — that is the whole point of the
 * `onChange` / `onSave` callback design. Swapping this for a REST call,
 * IndexedDB or Supabase touches no editor code.
 */

const KEY = 'react-pptx-editor:document';

export function loadLocal(): Presentation | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return normalizePresentation(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function saveLocal(presentation: Presentation): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(presentation));
  } catch {
    // Quota exceeded — most likely a deck full of base64 images. The editor
    // itself is unaffected; only this demo's persistence gives up.
  }
}

export function clearLocal(): void {
  localStorage.removeItem(KEY);
}

export function downloadJson(presentation: Presentation): void {
  const blob = new Blob([JSON.stringify(presentation, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${presentation.title || 'presentation'}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function readJsonFile(file: File): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        resolve(JSON.parse(String(reader.result)));
      } catch (error) {
        reject(error instanceof Error ? error : new Error('Invalid JSON'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'));
    reader.readAsText(file);
  });
}
