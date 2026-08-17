/**
 * Asset handling.
 *
 * The original had no upload path at all: file picker, clipboard paste,
 * right-click paste and PPTX import every one produced a base64 `data:` URI
 * stored inside the document, so decks ballooned and every history snapshot
 * deep-cloned megabytes of image bytes. Export then silently dropped any image
 * whose `fetch` failed CORS.
 *
 * Uploading belongs to the application, never to the editor — so it is a
 * callback. Leaving it undefined keeps the zero-config behaviour (data URIs),
 * which is what makes the playground work with no backend.
 */

export interface UploadedAsset {
  url: string;
  width?: number;
  height?: number;
}

export interface AssetHandler {
  /** Store the file somewhere durable and return its URL. */
  upload?(file: File, ctx: { kind: 'image' }): Promise<UploadedAsset>;
  /** Rewrite a stored URL at render time: signed URLs, CDN prefixes, proxies. */
  resolve?(url: string): string;
  /**
   * Fetch bytes for export. Defaults to `fetch(url)`. Override this to route
   * around CORS or to attach credentials — without it, cross-origin images are
   * silently missing from exported decks.
   */
  fetch?(url: string): Promise<Blob>;
  maxBytes?: number;
  accept?: string[];
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export async function defaultFetchAsset(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not fetch asset (HTTP ${response.status})`);
  return response.blob();
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read blob'));
    reader.readAsDataURL(blob);
  });
}
