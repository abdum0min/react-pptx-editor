import { useCallback, useEffect, useRef, useState } from 'react';

import {
  PresentationEditor,
  downloadBlob,
  exportToPptx,
  importPptx,
  type Editor,
  type Presentation,
} from '../editor';
import { createSamplePresentation } from './sample';
import { downloadJson, loadLocal, readJsonFile, saveLocal } from './storage';

const AUTOSAVE_MS = 800;

/**
 * Demo host for the editor.
 *
 * Everything backend-shaped lives here rather than in the editor: persistence
 * is `localStorage`, export writes a file, import reads one. Swapping any of
 * them for an API touches nothing under `src/editor`.
 */
export function Playground() {
  const editorRef = useRef<Editor | null>(null);
  const [presentation, setPresentation] = useState<Presentation>(() => loadLocal() ?? createSamplePresentation());
  const [status, setStatus] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const saveTimer = useRef<number | undefined>(undefined);
  const jsonInput = useRef<HTMLInputElement>(null);
  const pptxInput = useRef<HTMLInputElement>(null);

  // Debounced autosave — the behaviour the original editor was missing
  // entirely (it showed a "Saving…" spinner over a `saveJson` that had zero
  // call sites).
  const handleChange = useCallback((next: Presentation) => {
    setPresentation(next);
    setStatus('Saving…');
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      saveLocal(next);
      editorRef.current?.markSaved();
      setStatus('Saved');
    }, AUTOSAVE_MS);
  }, []);

  useEffect(() => () => window.clearTimeout(saveTimer.current), []);

  const withBusy = async (label: string, fn: () => Promise<void>) => {
    setBusy(true);
    setStatus(label);
    try {
      await fn();
      setStatus('Done');
    } catch (error) {
      setStatus((error as Error).message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const handleExportPptx = () =>
    withBusy('Building .pptx…', async () => {
      const doc = editorRef.current?.getPresentation() ?? presentation;
      const blob = await exportToPptx(doc, { onWarning: (m) => console.warn(m) });
      downloadBlob(blob, `${doc.title || 'presentation'}.pptx`);
    });

  const handleImportPptx = (file: File) =>
    withBusy('Reading .pptx…', async () => {
      const buffer = await file.arrayBuffer();
      const imported = await importPptx(buffer, {
        title: file.name.replace(/\.pptx$/i, ''),
        onWarning: (m) => console.warn(m),
      });
      editorRef.current?.load(imported);
      setPresentation(imported);
      saveLocal(imported);
    });

  const handleImportJson = (file: File) =>
    withBusy('Reading .json…', async () => {
      const raw = await readJsonFile(file);
      editorRef.current?.load(raw);
      const loaded = editorRef.current?.getPresentation();
      if (loaded) {
        setPresentation(loaded);
        saveLocal(loaded);
      }
    });

  const actions = (
    <>
      <span className="pe-status">{status}</span>

      <button
        type="button"
        className="pe-btn pe-btn--outline"
        disabled={busy}
        onClick={() => downloadJson(editorRef.current?.getPresentation() ?? presentation)}
      >
        Export .json
      </button>

      <button type="button" className="pe-btn pe-btn--outline" disabled={busy} onClick={() => jsonInput.current?.click()}>
        Import .json
      </button>

      <button type="button" className="pe-btn pe-btn--outline" disabled={busy} onClick={handleExportPptx}>
        Export .pptx
      </button>

      <button type="button" className="pe-btn pe-btn--outline" disabled={busy} onClick={() => pptxInput.current?.click()}>
        Import .pptx
      </button>

      <button
        type="button"
        className="pe-btn pe-btn--outline"
        disabled={busy}
        onClick={() => {
          const fresh = createSamplePresentation();
          editorRef.current?.load(fresh);
          setPresentation(fresh);
          saveLocal(fresh);
        }}
      >
        Reset
      </button>

      <input
        ref={jsonInput}
        className="pe-hidden-input"
        type="file"
        accept="application/json,.json"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void handleImportJson(file);
        }}
      />
      <input
        ref={pptxInput}
        className="pe-hidden-input"
        type="file"
        accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void handleImportPptx(file);
        }}
      />
    </>
  );

  return (
    <div style={{ height: '100vh', width: '100vw', overflow: 'hidden' }}>
      <PresentationEditor
        defaultValue={presentation}
        editorRef={editorRef}
        onChange={handleChange}
        toolbarActions={actions}
        onError={(error) => setStatus(error.message)}
      />
    </div>
  );
}
