# Extraction Report

Extraction of the presentation editor from `editor-soffia/` into the standalone
project `react-pptx-editor/`.

**Status:** extraction complete and verified; the package is built and
release-hardened but **not published**. TypeScript builds clean, 128 tests pass,
both builds succeed, `dist/index.js` imports in Node, and the app runs with no
Soffia dependency of any kind.

This report describes the extraction. Where the project has moved on since —
the library build, the publish metadata, the SSR fix — the later sections say
so; §12 and §13 are the current state, not the state at extraction time.

| | |
|---|---|
| Source audited | `editor-soffia/src` — 172 files, 20,666 LOC |
| New project | `react-pptx-editor/` — 73 files, 9,327 LOC in `src/` + `tests/` |
| Editor proper | 6,918 LOC in `src/editor/` |
| Playground host | 297 LOC in `src/playground/` |
| Tests | 2,075 LOC, 128 tests, 8 files |
| Runtime dependencies | 5 (`react`, `react-dom`, `zustand`, `pptxgenjs`, `jszip`) |
| Playground bundle | 272 kB editor (85 kB gzip); PPTX split into 96 kB + 273 kB lazy chunks |
| Published package | 135 kB tarball, 8 files, ESM only |

---

## 1. What Was Extracted

### Document model — rewritten types, identical JSON

`src/editor/model/` (674 LOC). `Presentation → Slide[] → SlideElement[]` with
the same field names and the same wire format as the original, so existing
documents load unchanged.

- `SlideElement` became a **discriminated union** on `type`. Same runtime data,
  but `element.content` now narrows — which removed every `as any` cast the
  original needed in its renderer, toolbar and exporter.
- Added `version` (for migrations), `width`/`height` (slide size was hardcoded
  in seven separate files) and `locked` (replacing the product-specific
  `metadata.generated` flag).
- Dropped `Slide.kind`, `Slide.interactive`, `Slide.layoutType` — quiz-product
  fields.
- `normalize.ts` is new: `normalizePresentation(unknown)` never throws, fills
  defaults, drops unknown element types, repairs duplicate IDs, clamps invalid
  numbers and guarantees at least one slide. `validatePresentation` reports
  issues with paths. The original's `loadFromBackend(data: any)` accepted
  literally anything and surfaced malformed input as a render crash.

### Editor engine — instance-based

`src/editor/core/` (1,068 LOC).

- `createEditor()` builds a per-instance Zustand vanilla store, its own
  `History` and its own clipboard. The original exported a module-scope store.
- `document.ts` holds the mutations as pure `(Presentation, args) => Presentation`
  functions — testable without mounting anything, and they return the same
  reference when nothing changed, which is what powers the no-op guard.
- `history.ts` is a generic `History<T>`: snapshot-based, capped, with
  `transaction()` and same-label coalescing.

### Geometry — lifted out of event-handler closures

`src/editor/geometry/` (314 LOC). Snapping and guides, rotation-aware resize,
rotation-aware hit-testing and bounds, align/distribute maths. All pure, all
directly unit-tested.

### Rendering

`src/editor/renderer/` (587 LOC). React DOM, exactly as the original: a
fixed-size board CSS-scaled to fit, elements as absolutely-positioned divs with
`translate3d(...) rotate(...)`. Text is a div that swaps to a `<textarea>`,
shapes are inline SVG on a `0..100` viewBox, images are `<img>` with a
fallback tile. `SlideView` is shared by thumbnails, the presenter and previews
— one rendering path, not two.

### Interactions

`src/editor/interactions/` (458 LOC). `usePointerGesture` replaces three
hand-rolled `window.addEventListener('mousemove'|'mouseup')` blocks with one
pointer-event loop using `setPointerCapture`, rAF coalescing and modifier-key
replay — which also gives touch and pen support the original never had.

### UI

`src/editor/ui/` (2,486 LOC). Toolbar, slide list with drag-reorder, insert
tool strip, contextual element toolbar, context menu, fullscreen presenter, the
canvas, plus `labels.ts`, `theme.ts`, `icons.tsx` and one scoped stylesheet.

### PPTX

`src/editor/pptx/` (913 LOC). Both directions ported and de-coupled. The
importer is a genuine OOXML parser — theme colours, placeholder geometry
inherited from layout and master, EMU scaling, text runs, embedded pictures,
simple autoshapes.

---

## 2. What Was Removed

Roughly **13,400 LOC** of the source project was product, not editor.

| Removed | LOC | Why |
|---|---|---|
| `utils/TemplateEngine/` (107 files) | ~8,000 | 6 themes × 17 layouts encoding one AI backend's slide schema |
| `components/Interactive/` (18 files) | ~2,100 | quiz/game slide product |
| `components/AI/` | 1,056 | AI generation, payment modal, card capture |
| `services/` (all 6) | ~570 | axios client, premium API, payments, billing, host bridge, query client |
| `components/Header.tsx` | 463 | balance chip, Telegram delivery, branding, Uzbek copy |
| `types/backend.ts`, `ai.ts`, `payment.ts` | 416 | backend contracts |
| `components/Sidebar/`, `BottomActionMenu` | ~795 | rebuilt neutral |
| `Auth/AuthWrapper.tsx`, `useAuthStore` | 99 | iframe auth handshake |
| `hooks/`, `lib/clickErrors.ts` | ~150 | server state, payment-provider error codes |
| `UI/ThemePicker`, `MobileSlideNavigation`, `Loader` | ~200 | already dead code |

Also gone: every `window.location.search` read, all `postMessage` host-bridge
traffic, the `sonner` toast dependency, the `lucide-react` icon dependency, the
Google Fonts `@import`, the global CSS reset, and all hardcoded Uzbek strings.

**Verified:** a grep for `soffia|premium|billing|payment|telegram|hostbridge|postMessage|window.parent|iframe|csrf|axios|react-query|lucide|quiz` across `src/` returns only provenance comments — no code.

---

## 3. New Architecture

```
react-pptx-editor/
├── src/
│   ├── editor/                     ← the extracted editor (6,918 LOC)
│   │   ├── model/                  types · defaults · factory · normalize
│   │   ├── core/                   createEditor · document · history
│   │   ├── geometry/               bounds · snap · transform
│   │   ├── react/                  EditorProvider · context · hooks
│   │   ├── renderer/               SlideView · ElementView · SelectionFrame
│   │   │   └── elements/           Text · Shape · Image
│   │   ├── interactions/           usePointerGesture · useKeyboardShortcuts
│   │   │                           scope
│   │   ├── ui/                     PresentationEditor · SlideCanvas · SlideList
│   │   │                           Toolbar · ToolStrip · ElementToolbar
│   │   │                           ContextMenu · Presenter · labels · theme
│   │   │                           icons · styles.css
│   │   ├── pptx/                   import · export · color
│   │   ├── assets/                 AssetHandler
│   │   └── index.ts                the public surface
│   ├── playground/                 demo host — localStorage, file I/O
│   ├── App.tsx · main.tsx · index.css
├── tests/                          8 files, 128 tests
├── .github/workflows/ci.yml
├── docs/ARCHITECTURE.md
└── README.md
```

Dependencies point downward only. `model/` imports nothing. `core/` and
`geometry/` import no React. `pptx/` is re-exported statically, with its two
heavy dependencies (`pptxgenjs`, `jszip`) behind `await import(...)`; nothing in
it touches the DOM at module scope, so the entry stays importable in Node.

**No monorepo, no package split, no plugin system, no DI container, no event
bus.** The directory layout draws the core / react / pptx line so the option
stays open, but nothing was split speculatively.

---

## 4. State Architecture

Three tiers, only the first undoable:

| Tier | Contents | Location |
|---|---|---|
| **Document** | `presentation` | store — the only slice history snapshots |
| **Editor UI** | `currentSlideId`, `selectedElementIds`, `zoom`, `tool`, `canUndo`, `canRedo`, `hasClipboard`, `dirty` | store |
| **Transient** | drag / resize / rotate in flight, marquee, `editingId` | component local state — never reaches the store |

`createEditor()` returns an independent instance. Every document mutation goes
through one internal `commit`, which snapshots for undo, writes, prunes stale
selection IDs, mirrors the history flags and fires `onChange` — and skips all
of that when the mutation was a no-op.

Selector hooks (`useSelectedIds`, `useCurrentSlide`, …) select the narrowest
slice they can. The original destructured the whole store in almost every
component, so typing one character re-rendered every element and every
thumbnail.

---

## 5. Document Model

```ts
Presentation { version, id, title, width, height, theme, slides }
Slide        { id, background, elements, metadata? }
SlideElement = TextElement | ImageElement | ShapeElement
             { id, x, y, width, height, rotation, zIndex, locked?, content, metadata? }
```

Top-left origin, slide units, rotation in degrees about the centre, dense
`zIndex`. Elements are a flat array per slide — no grouping. Plain JSON
throughout: no classes, no cycles, no framework objects.

---

## 6. Rendering

React DOM, preserved from the original — it is the right call for a slide
editor (real text editing, real accessibility, no font atlas) and there was no
reason to change it.

The board is scaled by `fitScale × zoom`; elements carry
`translate3d(x, y, 0) rotate(r deg)` and `z-index`. `ElementView` is memoised
on primitive geometry props, so an unrelated store write cannot re-render it —
the original's `React.memo` was defeated by an internal whole-store
subscription.

Selection chrome moved out of the element renderer into a standalone
`SelectionFrame`, drawn once for the selection, with handle sizes divided by
scale so they stay constant on screen at any zoom.

---

## 7. Persistence

The editor never talks to a backend.

```
onChange(presentation)     fires once per committed mutation, not per frame
serializePresentation()    parsePresentation()    validatePresentation()
editor.load(unknown)       editor.toJSON()        editor.markSaved()
```

The playground implements debounced autosave against `localStorage` in about
20 lines, entirely outside `src/editor/`. Swapping it for REST, IndexedDB,
Supabase or S3 touches no editor code.

---

## 8. PPTX

Both directions work and are isolated in `src/editor/pptx/`, dynamically
imported so an app that never touches PPTX does not download the 368 kB of
`pptxgenjs` + `jszip`.

**Export** — writes text, shapes, images and backgrounds with position, size,
rotation and opacity; returns a `Blob`. Changed during extraction: returns a
Blob instead of posting base64 to a parent iframe; takes slide size from the
document; **exports text rotation** (the original silently dropped it); fetches
images through the asset handler so cross-origin images stop vanishing; and
processes each unique image once, in parallel, instead of awaiting each one
inside nested loops.

**Import** — parses slide dimensions, theme colours, placeholder geometry from
layout and master, text runs, pictures and simple autoshapes. Changed: canvas
size is a parameter and the deck's own aspect ratio is preserved rather than
stretched to 16:9; and the font-size conversion is fixed — the original
computed `(sz / 100) * EMU_PER_PT * scaleX`, mixing points, EMUs and an EMU→px
scale in one expression, which only looked right because the factors nearly
cancelled.

Not imported: groups, tables, charts, SmartArt, gradients, transitions,
animations. This is unchanged from the original and stated honestly in the
README.

---

## 9. Dependencies

| Package | Why it stays |
|---|---|
| `react`, `react-dom` | the rendering target |
| `zustand` | the store; already in the source and well-suited to an instance factory |
| `pptxgenjs` | PPTX writing — replacing it means writing an OOXML serialiser |
| `jszip` | PPTX reading (a `.pptx` is a ZIP of OOXML) |

Dropped: `axios`, `@tanstack/react-query`, `sonner`, `lucide-react`, `uuid`.

- `uuid` → `crypto.randomUUID()` with a fallback.
- `lucide-react` → ~35 inline SVG icons in `ui/icons.tsx`, so consumers do not
  inherit an icon set.
- The rest were backend, toast and server-state concerns that left with the
  product code.

Note: the source project had `axios` in `devDependencies` while importing it
from runtime code — it only worked because Vite bundled it.

---

## 10. Known Limitations

- **No grouping.** Elements are flat; multi-select is a transient ID list.
- **No rich text.** Formatting is per-element; PPTX import collapses a shape's
  runs to the first styled one.
- **Text boxes do not auto-size** to content.
- **PPTX round-trip is lossy** both ways.
- **Thumbnails render live DOM** — fine to ~50 slides, then they want memoising
  or rasterising.
- **No accessible keyboard path** for reaching and manipulating an element
  without a pointer. Shortcuts work; discovery does not.
- **No image export** (PNG/PDF).
- **jsdom has no layout engine**, so component tests stub `ResizeObserver` and
  cannot assert real pixel geometry. The rotation-aware resize and snapping
  maths are unit-tested directly instead; a browser-driven test would be
  stronger. jsdom also cannot decode images, so the PPTX export tests cover
  text, shapes, backgrounds and geometry, and assert image handling only
  through the `onWarning` path.
- **The editing surface is browser-only.** `createEditor()`, the model helpers
  and the package entry itself run in Node; rendering and both PPTX directions
  need DOM APIs.

---

## 11. Technical Debt

Carried in knowingly, none of it blocking:

1. **`ui/` is 2,486 LOC of the 6,918** — the widest surface and the most likely
   to be rewritten by a consumer. It is also the least tested (component tests
   cover wiring, not appearance).
2. **`SlideCanvas.tsx` is ~530 LOC.** It holds four gesture wirings plus the
   viewport. It is coherent, but it is the file that will grow next; the
   gesture logic could move into `useDrag`/`useResize`/`useRotate` hooks.
3. **`updateElements` casts once** where it merges a partial `content` into a
   discriminated union. It is contained to one function with a comment, but a
   per-type overload would remove it.
4. **`ContextMenu` recomputes `allLocked`** with a `flatMap` over every slide on
   each render. Negligible at real deck sizes, wasteful in principle.
5. **No error boundary.** One throwing element still blanks the editor — same
   as the original.
6. **Theme tokens are duplicated** between `theme.ts` and the `:root` block in
   `styles.css`; they must be kept in sync by hand.
7. **`npm audit` reports a high-severity advisory** in `image-size`, a
   transitive dependency of `pptxgenjs`. It does not reach a browser bundle —
   `pptxgenjs` maps it to `false` in its `browser` field — and there is no
   upstream fix. Detail in the README.
8. **No lint step.** The project runs on `tsc --strict` alone; the two stale
   `eslint-disable` comments left over from the source project have been
   removed rather than left pointing at a linter that is not installed.
9. **`version` is written but never read.** There is still no migration chain,
   so the first breaking schema change has no upgrade path.

---

## 12. NPM Readiness

Current as of `0.1.0`, unpublished.

**Done since the extraction:**

- Library build — `tsup`, ESM, an `exports` map, `dist/index.d.ts`, sourcemaps.
- `react` / `react-dom` moved to `peerDependencies` (`^18.2.0 || ^19.0.0`).
- `sideEffects: ["**/*.css"]`, and the stylesheet is an opt-in
  `react-pptx-editor/styles.css` entry rather than an import side effect.
- Package metadata: `repository`, `homepage`, `bugs`, `author`, `license`,
  `engines`, `files`.
- **SSR safety.** The entry no longer touches the DOM at module scope, and
  `npm run smoke` imports the built `dist/index.js` in Node to keep it so.
- **Input scoping.** Two editors on a page no longer answer each other's
  keyboard and paste events.
- CI on Node 20 and 22: typecheck, tests, both builds, the Node import smoke
  test and `npm pack --dry-run`.
- PPTX has tests in both directions plus a round-trip.
- A `CHANGELOG.md`.

**Still open before publishing:**

- The package name is unclaimed on npm — nothing is reserved.
- No document migration chain; `version` is written but never consumed.
- No browser-driven test, so real pixel geometry and image export are unproven
  outside manual use in the playground.
- No release automation — publishing is a manual `npm publish`, gated by
  `prepublishOnly` (typecheck, tests, library build, smoke test).

---

## 13. Recommended Next Step

**Run the extracted editor against real Soffia decks and diff the output.**

Concretely: take 20 production presentations, load each into both editors,
export both to PPTX and compare slide count, element count, text content and
element geometry within a tolerance. That is the one test that proves the
extraction preserved behaviour, and it is worth doing before any further
refactoring — it validates the model, the renderer and both PPTX paths in a
single pass.

Two things it will likely surface, both worth knowing early:

- documents carrying `Slide.kind === 'interactive'` now normalise to an empty
  canvas slide, since the quiz product did not come across. Soffia will need a
  slide-kind extension point, or those slides need converting.
- `metadata.generated` no longer drives anything, so Soffia's theme-reskin
  merge (`setTemplate`) has no equivalent here yet.

The library build and `peerDependencies` step from the original ordering is
done. What remains, in order: (1) the real-deck diff above, (2) grouping, since
it is the largest model change still outstanding and is easier before external
consumers pin the schema, (3) publish `0.1.0`.

---

## Verification

```
npm run typecheck   → clean
npm test            → 8 files, 128 tests, all passing
npm run build       → 272 kB editor / 96 kB jszip / 273 kB pptxgen (separate chunks)
npm run build:lib   → dist/index.js 139 kB, dist/index.d.ts 28 kB, dist/styles.css 8 kB
npm run smoke       → dist/index.js imports in Node
npm pack --dry-run  → 8 files, 135 kB tarball
```

Definition-of-done checklist from the brief: standalone project ✓, runs
independently ✓, no Soffia runtime/API/AI/auth/iframe dependency ✓, model ✓,
slides ✓, elements ✓, selection ✓, drag ✓, resize ✓, rotate ✓, undo/redo ✓,
JSON save/load ✓, PPTX ✓, TypeScript builds ✓, tests pass ✓, README ✓,
architecture documented ✓, no unnecessary monorepo ✓.

The project is now a git repository with its history committed, and CI runs the
verification above on every push and pull request. Nothing has been published to
npm.
