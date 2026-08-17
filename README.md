# react-pptx-editor

A standalone React presentation editor — slides, text, shapes and images on a
fixed-size canvas, with drag/resize/rotate, snapping, undo/redo, JSON
persistence and PPTX import/export.

Extracted from the presentation editor inside the Soffia AI product. It has no
backend, no authentication, no AI, and no dependency on the application it came
from.

```
npm install
npm run dev       # playground at http://localhost:5173
npm test          # 101 tests
npm run build     # typecheck + production build
```

---

## What it does

| Area | Supported |
|---|---|
| Slides | add, delete, duplicate, reorder (drag & drop), background colour |
| Elements | text, shape (rectangle / circle / triangle / star), image |
| Transform | drag, resize from 8 handles, rotate — all rotation-aware |
| Constraints | Shift = axis-lock / aspect-lock / 15° rotation snap, Alt = resize from centre |
| Snapping | element edges and centres, plus slide edges and centres, with live guides |
| Selection | click, Shift-click, marquee, Ctrl+A; multi-element drag |
| Layering | bring to front / forward / backward / send to back |
| Align | left / centre / right / top / middle / bottom, distribute H and V |
| Clipboard | copy, cut, paste (cross-slide), duplicate |
| History | undo / redo, capped, transactional, with burst coalescing |
| Text | inline editing, font, size, colour, weight, style, decoration, alignment |
| View | fit-to-container plus manual zoom (10%–800%) |
| Playback | fullscreen presenter with keyboard and swipe navigation |
| Persistence | `onChange` → your storage; JSON serialize / parse / validate |
| Interchange | PPTX export, PPTX import |

Not supported: grouping, rich text (per-run styling inside one text box),
tables, charts, speaker notes, and real-time collaboration. See
[Known limitations](#known-limitations).

---

## Usage

### The whole editor

```tsx
import { PresentationEditor, type Presentation } from './editor';

function App() {
  const [doc, setDoc] = useState<Presentation>(loadFromSomewhere);

  return (
    <PresentationEditor
      value={doc}
      onChange={setDoc}
      theme={{ accent: '#7C3AED' }}
      assets={{ upload: (file) => uploadToS3(file) }}
      onError={(e) => toast(e.message)}
    />
  );
}
```

`value` is a *synchronising* prop, not a strictly-controlled one: the editor
owns its internal state and reloads only when `value`'s identity changes to
something it did not itself emit. This is how CodeMirror and Lexical handle the
same problem, and it keeps drag commits off the host's render path. For
uncontrolled use, pass `defaultValue` instead.

### Composing your own chrome

Every part is exported separately.

```tsx
import { EditorProvider, SlideCanvas, SlideList, ElementToolbar, useEditor } from './editor';

<EditorProvider defaultValue={doc} onChange={save}>
  <MyOwnToolbar />          {/* useEditor() gives you the full command surface */}
  <SlideList />
  <SlideCanvas />
  <ElementToolbar />
</EditorProvider>
```

### Headless

`createEditor()` has no React dependency, so it runs in Node — useful for
server-side validation, batch edits or generating decks.

```ts
import { createEditor, createTextElement } from './editor';

const editor = createEditor({ initial: json });

editor.addSlide();
editor.addElement(createTextElement({ text: 'Hello' }, { x: 100, y: 100, width: 800, height: 120 }));

editor.transaction('layout', () => {         // one undo step for the whole batch
  editor.align(ids, 'center-x');
  editor.distribute(ids, 'y');
});

editor.undo();
const json2 = editor.serialize(true);
```

---

## The document model

Plain JSON. No classes, no cycles, no framework objects.

```ts
Presentation {
  version: number            // schema version, for migrations
  id: string
  title: string
  width: number              // logical slide size, default 1920x1080
  height: number
  theme: { backgroundColor, textColor, primaryColor, fontFamily }
  slides: Slide[]
}

Slide {
  id: string
  background: string         // any CSS background value
  elements: SlideElement[]
  metadata?: Record<string, unknown>   // yours; preserved, never read
}

SlideElement = TextElement | ImageElement | ShapeElement
// each carries:
//   id, x, y, width, height   — top-left origin, slide units
//   rotation                  — degrees clockwise about the centre
//   zIndex                    — paint order (dense, 0..n-1)
//   locked?                   — rendered but not selectable
//   content                   — type-specific, see below
//   metadata?
```

`SlideElement` is a discriminated union on `type`, so `element.content` narrows
without a cast:

```ts
if (element.type === 'text') element.content.fontSize;   // TextContent
if (element.type === 'shape') element.content.fillColor; // ShapeContent
```

Elements are a **flat array per slide** — there is no grouping or nesting.

### Loading anything

`normalizePresentation(unknown)` never throws. It fills defaults, drops
unknown element types, repairs duplicate IDs, clamps invalid numbers and
guarantees at least one slide.

```ts
const doc = normalizePresentation(whateverCameBack);

const issues = validatePresentation(raw);   // report without loading
// [{ path: 'slides[0].elements[2]', message: 'unknown element type "video"' }]
```

---

## Persistence

The editor never talks to a backend. It hands you the document; where it goes
is your decision.

```tsx
<PresentationEditor
  value={doc}
  onChange={(next) => {
    setDoc(next);            // fires once per committed mutation, not per frame
    debouncedSave(next);     // localStorage, IndexedDB, REST, Supabase, S3…
  }}
/>
```

Helpers: `serializePresentation(doc, pretty?)`, `parsePresentation(json)`,
`clonePresentation(doc)`. The playground in `src/playground/` shows a complete
debounced autosave against `localStorage` in about 20 lines.

---

## Assets

Image upload belongs to the application. Leave `assets` undefined and images
become `data:` URIs (fine for a demo, bad for real documents). Provide a
handler and you get URLs instead.

```ts
const assets: AssetHandler = {
  upload: async (file) => {
    const { url, width, height } = await uploadToCdn(file);
    return { url, width, height };     // width/height set the initial aspect ratio
  },
  resolve: (url) => signUrl(url),      // rewrite at render time
  fetch: (url) => authedFetch(url),    // used by PPTX export; override for CORS
  accept: ['image/png', 'image/jpeg'],
};
```

Without `fetch`, cross-origin images that fail CORS are silently absent from
exported decks. That was a real defect in the source editor; overriding it is
a two-line fix.

---

## PPTX

```ts
import { exportToPptx, importPptx, downloadBlob } from './editor';

const blob = await exportToPptx(doc, { assets, onWarning: console.warn });
downloadBlob(blob, `${doc.title}.pptx`);

const imported = await importPptx(await file.arrayBuffer(), { title: file.name });
editor.load(imported);
```

`pptxgenjs` and `jszip` are dynamically imported, so an app that never touches
PPTX does not download them — the production build puts them in separate
chunks (95 kB and 272 kB) away from the 271 kB editor chunk.

**Import** is a real OOXML parser: it reads slide dimensions, theme colours,
placeholder geometry inherited from the layout and master, text runs with
font/size/weight/colour/alignment, pictures (embedded as data URIs) and simple
autoshapes. It does **not** read groups, tables, charts, SmartArt, gradients,
transitions or animations. The deck's own aspect ratio is preserved.

**Export** writes text, shapes, images and slide backgrounds with position,
size, rotation and opacity. Text formatting is per-element, matching the model.

---

## Keyboard

| | |
|---|---|
| `Ctrl/⌘ Z` · `Ctrl/⌘ Shift Z` · `Ctrl/⌘ Y` | undo · redo · redo |
| `Ctrl/⌘ C` · `X` · `V` · `D` | copy · cut · paste · duplicate |
| `Ctrl/⌘ A` | select all on the current slide |
| `Delete` · `Backspace` | delete selection |
| `Escape` | clear selection (or cancel the gesture in flight) |
| Arrows · `Shift`+arrows | nudge 1 · nudge 10 |
| `Ctrl/⌘ ]` · `[` (+`Shift`) | forward · backward (front · back) |
| `Ctrl/⌘ +` · `-` · `0` | zoom in · out · reset |

During a gesture: `Shift` constrains (axis / aspect / 15°), `Alt` resizes from
the centre, `Escape` cancels.

---

## Architecture

```
src/editor/
  model/         types · defaults · factory · normalize      no dependencies
  core/          createEditor · document · history           no React
  geometry/      bounds · snap · transform                   pure functions
  react/         EditorProvider · hooks · context            React bindings
  renderer/      SlideView · ElementView · SelectionFrame · Guides
  interactions/  usePointerGesture · useKeyboardShortcuts
  ui/            PresentationEditor · SlideCanvas · SlideList · toolbars
  pptx/          import · export                             lazy-loaded
  assets/        AssetHandler
  index.ts       the public surface

src/playground/  the demo host — localStorage, file import/export
```

Rendering is **React DOM**, not canvas: a fixed-size board is CSS-scaled to
fit, and every element is an absolutely-positioned `<div>` with a
`translate3d(...) rotate(...)` transform. That gives real text editing, real
accessibility and no font atlas. Thumbnails and the presenter reuse the same
`SlideView` at a different scale.

State is split three ways and only the first is undoable:

- **document** — `presentation`; the only slice history snapshots
- **editor UI** — selection, current slide, zoom, tool
- **transient** — the in-flight drag/resize/rotate, held in the canvas and
  never written to the store until the gesture ends

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the detail, including what
changed relative to the source editor and why.

---

## Known limitations

- **No grouping.** Elements are flat; multi-selection is a transient ID list.
  Adding it means a `group` element type and recursive transforms.
- **No rich text.** Formatting is per-element. Mixed styling inside one text
  box is not representable, and PPTX import collapses a shape's runs to the
  first styled one.
- **Text boxes do not auto-size** to their content.
- **PPTX round-trip is lossy** in both directions — see the PPTX section.
- **Slide thumbnails render live DOM.** Fine to roughly 50 slides; beyond that
  they want memoising or rasterising.
- **No accessible keyboard path for element manipulation.** Shortcuts work, but
  reaching an element without a pointer is not yet possible.
- **Not published as a package.** `src/editor/` is written to a package
  boundary and `index.ts` is its public surface, but there is no build config,
  no `exports` map and no versioning yet.

---

## Provenance

Extracted from `editor-soffia/`. The audit that preceded this work is at
`docs/PRESENTATION-EDITOR-AUDIT.md` in the parent repository.

Behaviour was preserved except where the original was demonstrably wrong. Fixed
during extraction:

- the canvas scale was recovered by parsing `getComputedStyle` off the wrong
  DOM node and always resolved to `1`, so drag and resize never corrected for
  zoom;
- snap targets used stale `1420`/`790` constants against a 1920×1080 canvas;
- multi-element drag wrote to the store every frame and then snapshotted the
  already-moved state, so undo did nothing;
- resize ignored rotation;
- `Ctrl+Z` / `Ctrl+Y` were never bound — undo was button-only;
- title edits were never recorded in history;
- there was no save path at all: `saveJson()` existed with zero callers while
  the UI displayed a permanent "Saving…" spinner;
- PPTX export dropped text rotation and exported quiz slides blank;
- `zIndex: 0` was discarded by a `||` truthiness check.
