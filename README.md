# react-pptx-editor

A standalone React presentation editor: slides, text, shapes and images on a
scalable canvas, with drag/resize/rotate, snapping, undo/redo, JSON persistence
and PPTX import/export.

No backend, no authentication, no AI. You give it a presentation object and it
gives you edits back.

```bash
npm install react-pptx-editor
```

React 18.2+ or 19 is a peer dependency.

---

## Usage

```tsx
import { useState } from 'react';
import { PresentationEditor, createEmptyPresentation, type Presentation } from 'react-pptx-editor';
import 'react-pptx-editor/styles.css';

export function App() {
  const [doc, setDoc] = useState<Presentation>(() => createEmptyPresentation());

  return <PresentationEditor value={doc} onChange={setDoc} />;
}
```

The stylesheet is a separate entry point and is never injected automatically —
import it once, wherever you import your other CSS.

`value` is a *synchronising* prop rather than a strictly-controlled one: the
editor owns its internal state and reloads only when `value`'s identity changes
to something it did not itself emit. That keeps drag commits off your render
path. For uncontrolled use, pass `defaultValue` instead.

### Props

```tsx
<PresentationEditor
  value={doc}                          // or defaultValue
  onChange={setDoc}                    // fires per committed mutation, not per frame
  editorRef={ref}                      // imperative handle, see below
  theme={{ accent: '#7C3AED' }}
  labels={{ addSlide: 'Neue Folie' }}
  assets={{ upload: uploadToS3 }}
  onError={(e) => toast(e.message)}
  toolbarActions={<MySaveButton />}    // extra controls on the right of the toolbar
  showSlideList={false}                // also showToolbar, showToolStrip, showElementToolbar
/>
```

### Imperative access

```tsx
const editorRef = useRef<Editor | null>(null);

<PresentationEditor defaultValue={doc} editorRef={editorRef} />;

editorRef.current?.addSlide();
editorRef.current?.undo();
const json = editorRef.current?.serialize(true);
```

### Composing your own chrome

Every part is exported separately.

```tsx
import { EditorProvider, SlideCanvas, SlideList, ElementToolbar, useEditor } from 'react-pptx-editor';

<EditorProvider defaultValue={doc} onChange={save}>
  <MyToolbar />          {/* useEditor() gives the full command surface */}
  <SlideList />
  <SlideCanvas />
  <ElementToolbar />
</EditorProvider>
```

Hooks: `useEditor`, `useEditorState`, `usePresentation`, `useSlides`,
`useSlide`, `useCurrentSlide`, `useCurrentSlideId`, `useSlideSize`,
`useSelectedIds`, `useSelectedElements`, `useSingleSelection`, `useHistory`,
`useZoom`, `useTool`, `useIsDirty`.

### Headless

`createEditor()` has no React dependency and runs in Node — useful for
server-side validation, batch edits or generating decks.

```ts
import { createEditor, createTextElement } from 'react-pptx-editor';

const editor = createEditor({ initial: json });

editor.addSlide();
editor.addElement(createTextElement({ text: 'Hello' }, { x: 100, y: 100, width: 800, height: 120 }));

editor.transaction('layout', () => {          // one undo step for the whole batch
  editor.align(ids, 'center-x');
  editor.distribute(ids, 'y');
});

editor.undo();
const out = editor.serialize(true);
```

---

## Capabilities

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
| Interchange | JSON, PPTX export, PPTX import |

### Keyboard

| | |
|---|---|
| `Ctrl/⌘ Z` · `Ctrl/⌘ Shift Z` · `Ctrl/⌘ Y` | undo · redo · redo |
| `Ctrl/⌘ C` · `X` · `V` · `D` | copy · cut · paste · duplicate |
| `Ctrl/⌘ A` | select all on the current slide |
| `Delete` · `Backspace` | delete selection |
| `Escape` | clear selection, or cancel the gesture in flight |
| Arrows · `Shift`+arrows | nudge 1 · nudge 10 |
| `Ctrl/⌘ ]` · `[` (+`Shift`) | forward · backward (front · back) |
| `Ctrl/⌘ +` · `-` · `0` | zoom in · out · reset |

---

## The document model

Plain JSON — no classes, no cycles, no framework objects.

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
// id, x, y, width, height   — top-left origin, slide units
// rotation                  — degrees clockwise about the centre
// zIndex                    — paint order (dense, 0..n-1)
// locked?                   — rendered but not selectable
// content                   — type-specific
// metadata?
```

`SlideElement` is a discriminated union on `type`, so `content` narrows without
a cast:

```ts
if (element.type === 'text') element.content.fontSize;
if (element.type === 'shape') element.content.fillColor;
```

Elements are a flat array per slide — there is no grouping or nesting.

---

## JSON persistence

The editor never talks to a backend. It hands you the document; where it goes
is your decision.

```tsx
<PresentationEditor
  value={doc}
  onChange={(next) => {
    setDoc(next);
    debouncedSave(next);        // localStorage, IndexedDB, REST, Supabase, S3…
  }}
/>
```

Helpers:

```ts
serializePresentation(doc, pretty?)   // → string
parsePresentation(json)               // → Presentation
normalizePresentation(unknown)        // never throws; repairs and fills defaults
validatePresentation(unknown)         // → ValidationIssue[]  (report without loading)
clonePresentation(doc)
```

`normalizePresentation` is the load-time boundary: it fills defaults, drops
unknown element types, repairs duplicate IDs, clamps invalid numbers and
guarantees at least one slide. Anything can be handed to it safely.

---

## Assets

Image upload belongs to your application. Leave `assets` undefined and images
become `data:` URIs — fine for a demo, bad for real documents. Provide a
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
exported decks.

---

## PPTX

```ts
import { exportToPptx, importPptx, downloadBlob } from 'react-pptx-editor';

const blob = await exportToPptx(doc, { assets, onWarning: console.warn });
downloadBlob(blob, `${doc.title}.pptx`);

const imported = await importPptx(await file.arrayBuffer(), { title: file.name });
editorRef.current?.load(imported);
```

`pptxgenjs` and `jszip` are dynamically imported, so an app that never touches
PPTX does not download them — your bundler puts them in separate lazy chunks.

**Import** reads slide dimensions, theme colours, placeholder geometry
inherited from the layout and master, text runs with font/size/weight/colour/
alignment, pictures (embedded as data URIs) and simple autoshapes. It does
**not** read groups, tables, charts, SmartArt, gradients, transitions or
animations. The deck's own aspect ratio is preserved.

**Export** writes text, shapes, images and slide backgrounds with position,
size, rotation and opacity. Text formatting is per-element, matching the model.

---

## Limitations

- **No grouping.** Elements are flat; multi-selection is a transient ID list.
- **No rich text.** Formatting is per-element; mixed styling inside one text box
  is not representable, and PPTX import collapses a shape's runs to the first
  styled one.
- **Text boxes do not auto-size** to their content.
- **PPTX round-trip is lossy** in both directions.
- **Slide thumbnails render live DOM.** Fine to roughly 50 slides; beyond that
  they want memoising or rasterising.
- **No accessible keyboard path** for reaching an element without a pointer.
  Shortcuts work; discovery does not.
- **No PNG or PDF export.**
- **Browser only.** `createEditor()` and the model helpers run in Node, but the
  components, PPTX import and PPTX export all require DOM APIs.

### Known advisory

`npm audit` reports a high-severity DoS advisory in `image-size`, a transitive
dependency of `pptxgenjs`. It does not affect browser consumers: `pptxgenjs`
maps `image-size` to `false` in its `browser` field, so the code is stubbed out
and never reaches a browser bundle (verified against the built output). There is
no upstream fix available yet — `pptxgenjs@4.0.1` is the latest release, and the
advisory covers all published `image-size` versions.

---

## Development

```bash
npm install
npm run dev          # playground at http://localhost:5173
npm test             # 101 tests
npm run typecheck
npm run build        # playground bundle → dist-playground/
npm run build:lib    # library bundle    → dist/
```

The playground under `src/playground/` consumes the editor source directly and
is the primary manual test environment. The library lives under `src/editor/`,
with `src/editor/index.ts` as its intentional public boundary — anything not
exported there (gesture internals, the selection frame, geometry helpers, the
store instance) is implementation and may change without a major version.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the internals.

---

## License

MIT
