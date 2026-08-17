# Architecture

How the extracted editor is put together, and what changed relative to the
Soffia original.

---

## Layers

```
                     ┌─────────────────────────────────────┐
  your application   │  value / onChange · assets · theme  │
                     └──────────────────┬──────────────────┘
                                        │
  ui/                 PresentationEditor · Toolbar · SlideList · ToolStrip
                      ElementToolbar · ContextMenu · Presenter · SlideCanvas
                                        │
  interactions/       usePointerGesture · useKeyboardShortcuts
                                        │
  renderer/           SlideView → ElementView → Text / Shape / Image
                      SelectionFrame · Guides
                                        │
  react/              EditorProvider · useEditor · selector hooks
                                        │
  core/               createEditor  ──  history  ──  document (pure)
                                        │
  geometry/           bounds · snap · transform     (pure functions)
                                        │
  model/              types · defaults · factory · normalize
```

Dependencies point downward only. `model/` imports nothing;
`core/` and `geometry/` import no React.

`pptx/` sits to the side. It is re-exported *statically* from `index.ts` — the
lazy part is its two heavy dependencies, `pptxgenjs` and `jszip`, which are
reached through `await import(...)` so a bundler splits them into chunks an app
that never touches PPTX will not download.

That distinction matters, because a static re-export means anything at the
module scope of `pptx/` runs on plain `import 'react-pptx-editor'`. It held a
module-scope `new DOMParser()`, which made the package throw
`DOMParser is not defined` in Node and crash every SSR host. The parser is now
built on first use, and `tests/node.test.ts` runs the whole entry in a DOM-free
environment to keep it that way.

---

## Editor instances

`createEditor()` builds a Zustand **vanilla** store, its own `History`, and its
own clipboard, then returns a command surface. `EditorProvider` creates one and
publishes it through context.

```
createEditor()
  ├─ store        StoreApi<EditorState>   presentation + UI state
  ├─ history      History<Presentation>   snapshot stack, capped
  ├─ clipboard    SlideElement[]          per instance
  └─ commands     addSlide, updateElements, undo, …
```

The original exported `useEditorStore = create(...)` at module scope. Two
editors on one page shared a document, and SSR shared it across requests.
`tests/editor.test.ts` and `tests/component.test.tsx` both carry a regression
test for this.

### Command shape

Every document mutation funnels through one internal `commit`:

```ts
commit(label, mutate, opts) {
  const before = state.presentation;
  const after  = mutate(before);
  if (after === before) return false;        // no-op: no history, no onChange
  if (!opts.silent) history.push(before, label);
  setState({ presentation: after, dirty: true });
  pruneSelection();                          // drop ids that no longer exist
  syncHistoryFlags();                        // mirror canUndo/canRedo
  onChange(after);
}
```

The pure functions in `core/document.ts` return the same object reference when
nothing changed, which is what makes the no-op guard work. That is why
`editor.translateElements(ids, 0, 0)` produces no history entry and no
`onChange`.

---

## State split

| Slice | Where | Undoable | Notes |
|---|---|---|---|
| `presentation` | store | **yes** | the only thing history snapshots |
| `currentSlideId`, `selectedElementIds`, `zoom`, `tool` | store | no | editor UI |
| `canUndo`, `canRedo`, `hasClipboard`, `dirty` | store | no | mirrored so React re-renders |
| drag / resize / rotate in flight | `SlideCanvas` local state | no | never reaches the store |
| `editingId`, marquee rect, context menu | component local state | no | |

### Why transient state is separate

A gesture in flight is not part of the document. The original wrote every
animation frame of a multi-element drag straight into the store and then called
`saveHistory()` at drag end — which snapshotted the **already-moved** state, so
undo restored the position the elements were already in.

Here `SlideCanvas` holds a `TransientState`, applies it as a geometry override
at paint time, and commits **once** on release:

```
pointerdown  → capture ids, primary element, snap targets (built once)
pointermove  → rAF → setTransient({ drag: { ids, dx, dy }, guides })
                     ElementView paints element.x + dx
pointerup    → editor.translateElements(ids, dx, dy)   ← one history entry
```

---

## Rendering

React DOM, not canvas. A `1920×1080` board (or whatever `presentation.width/height`
says) is CSS-scaled by `fitScale × zoom`, and each element is an
absolutely-positioned `div`:

```
transform: translate3d(x, y, 0) rotate(r deg)
z-index:   element.zIndex
```

`ElementView` is memoised on **primitive geometry props** rather than on the
element object, so a store write that does not touch an element cannot
re-render it. The original also wrapped its renderer in `React.memo`, but the
component subscribed to the whole store internally, which defeated it entirely.

`SlideView` (read-only) is shared by thumbnails, the presenter and any preview
— there is no second rendering path to keep in sync.

### The scale bug

The original recovered the canvas zoom from inside the element renderer:

```ts
const board = elementRef.current?.closest('main')?.querySelector('div');
const matrix = window.getComputedStyle(board).transform;   // → 'none'
```

`querySelector('div')` returns the first div in document order — the wrapper,
which carries no transform — so the function always returned `1` and drag/resize
deltas were never divided by the real scale. It also forced a style recalc on
every frame.

`ScaleContext` publishes the number the viewport already has. The gesture hook
takes it as an argument.

### Gesture teardown

`usePointerGesture` attaches five `window` listeners and a rAF for the duration
of a drag. Detaching them lived only in `finish()`, on pointerup — so unmounting
mid-gesture (deleting the slide, changing route) leaked all five. The teardown
is now also held in a ref and run from an unmount effect, which detaches without
calling `onEnd`: that callback belongs to a component that no longer exists.

---

## Input scoping

Shortcuts and image paste listen on `window`, not on the root element, because
the canvas, the slide list and the chrome around them are not focusable and a
key press over any of them has to reach the editor.

Listening globally without scoping was the one place instance isolation still
leaked: `createEditor()` gave every editor its own store, but with two on a page
`Ctrl+Z` undid in both and a pasted image landed in both — the state was
per-instance, the *input* was not.

`interactions/scope.ts` keeps a refcounted registry of mounted editor roots and
tracks which one last saw a `pointerdown` or `focusin`:

| Mounted editors | Who responds |
|---|---|
| one | always that one — unchanged behaviour, no click required |
| two or more | the last one interacted with; none, after a click outside all |

Registration is deliberately independent of the `enabled` flag. An editor that
is presenting has its shortcuts off but is still a scope — otherwise the other
editor would see itself as the only one mounted and claim every key.

`useKeyboardShortcuts` takes the root as an optional `scope` ref, so a host
composing its own chrome opts in; omitted, the handler stays global.

---

## History

`core/history.ts` is a generic `History<T>`: snapshot-based, capped (default
100), with `transaction()` and same-label coalescing.

Snapshot rather than command-based is deliberate. The document is small,
snapshots are trivially correct, and inverse-operation bugs are the usual source
of undo defects. What the original lacked:

- **a cap** — `past` grew without bound, and every entry was a deep clone of a
  deck that could contain megabytes of base64 images;
- **`transaction()`** — so a batch is one entry rather than none;
- **coalescing** — typing a title produced either one entry per keystroke or,
  as shipped, none at all.

```ts
editor.transaction('layout', () => {
  editor.align(ids, 'center-x');
  editor.distribute(ids, 'y');
});   // → exactly one undo step
```

Inner `commit` calls skip their own push while a transaction is open, because
the transaction already captured the pre-state.

---

## The document model

The JSON shape is byte-identical to the original's, so existing documents load
unchanged. Three additions, all optional on input and filled in by
`normalizePresentation`:

| Field | Why |
|---|---|
| `version` | there was no way to tell documents apart across schema changes |
| `width` / `height` | `1920×1080` was hardcoded in seven separate files |
| `locked` | replaces the product-specific `metadata.generated` flag |

The one *type-level* change: `SlideElement` is a discriminated union rather
than `{ type: ElementType; content: A \| B \| C }`. Same runtime data, but the
`content` narrows, which removed every `as any` the original needed in the
renderer, the toolbar and the exporter.

Dropped, because they were product features: `Slide.kind`,
`Slide.interactive`, `Slide.layoutType`.

`TextContent.lineSpacing` is migrated onto `lineHeight`. The original carried
both; the renderer read `lineSpacing` while every producer wrote `lineHeight`,
so the value every generator set was silently ignored.

---

## Geometry

Three pure modules, extracted from closures that lived inside event handlers.

**`snap.ts`** — `buildSnapTargets(others, slideSize)` is called once per
gesture (the original rebuilt it every animation frame); `snapRect` returns the
snapped position plus the guides to draw. Canvas targets derive from the actual
slide size — the original hardcoded `1420` and `790` against a 1920×1080
canvas, leftovers from an earlier size, so snapping to the canvas never landed
where the guide claimed.

**`transform.ts`** — `resizeRect` rotates the pointer delta into the element's
local frame before applying it, then corrects the centre so the opposite edge
stays anchored. The original applied raw deltas, so dragging the east handle of
a rotated element moved it instead of widening it. Supports aspect-lock and
resize-from-centre.

**`bounds.ts`** — union rects, AABB intersection for the marquee, and
rotation-aware hit-testing and bounds for align/distribute.

---

## Extension points

The editor is configured, not subclassed:

| Prop | Replaces |
|---|---|
| `theme` | Soffia's global CSS custom properties |
| `labels` | hardcoded Uzbek strings |
| `assets` | the absent upload path |
| `onChange` / `onError` | the API client and `sonner` toasts |
| `toolbarActions` | product buttons welded into the header |
| `show*` flags | — |

For anything beyond that, compose the parts under `EditorProvider` and build
your own chrome against `useEditor()`.

Everything below `SlideCanvas` — gesture hooks, `SelectionFrame`, the snap
internals, the store instance — is deliberately **not** exported. Those are
implementation and should stay free to change.

---

## Styling

One stylesheet, every selector scoped under `.pe-root`, every token namespaced
`--pe-*`. Nothing targets `body`, `*` or bare elements.

The original shipped an `index.css` that reset `*`, set `overflow: hidden` on
`body`, restyled every `<button>` on the page and `@import`-ed Inter from
Google Fonts — none of which a library may do to its host.

---

## Testing

128 tests, no mocking of the editor itself.

| File | Covers |
|---|---|
| `model.test.ts` | normalisation, malformed input, legacy migration, round-trip identity |
| `history.test.ts` | undo/redo, cap eviction, transactions, coalescing, defensive cloning |
| `editor.test.ts` | slides, elements, z-order, align/distribute, selection, clipboard, undo, instance isolation |
| `geometry.test.ts` | snapping, rotation-aware resize and hit-testing, angle helpers |
| `component.test.tsx` | mounting, toolbar wiring, shortcuts, two editors side by side |
| `interactions.test.tsx` | keyboard and paste scoping across instances, gesture teardown on unmount |
| `pptx.test.ts` | import against a real package, export, export → import round-trip |
| `node.test.ts` | the entry and `createEditor()` in a DOM-free environment |

Because `core/` and `geometry/` have no React dependency, most of this runs
without mounting anything.

`tests/fixtures/minimal-pptx.ts` assembles a valid `.pptx` part by part with
JSZip rather than committing a binary, so the OOXML under test is readable in
the diff. It carries the constructs the importer actually reads: slide size,
theme colour scheme, placeholder geometry inherited from the layout, a styled
run, a rotated text box, a themed autoshape and an embedded picture.

Two environment limits are worth knowing. jsdom has no layout engine, so
component tests stub `ResizeObserver` and cannot assert real pixel geometry —
the rotation-aware resize and snapping maths are unit-tested directly instead.
And jsdom cannot decode images, so the export tests cover text, shapes,
backgrounds and geometry, with image handling asserted only through the
`onWarning` path.

---

## What was deliberately not built

Extraction is not the moment for speculative architecture. There is no plugin
system, no dependency injection, no event bus, no command-object framework, no
monorepo and no package split. Whether the core / react / pptx boundary should
become three packages is a decision for after this editor has proven itself —
the directory layout already draws that line, so the option stays open.
