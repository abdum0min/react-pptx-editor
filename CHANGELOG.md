# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project
follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

Nothing yet.

## [0.1.0] — unreleased

First packaged release: the presentation editor extracted from a host product
into a standalone, dependency-light React library. Not yet published to npm.

### Added

- `PresentationEditor` — the all-in-one editor: toolbar, slide list, insert tool
  strip, contextual element toolbar, context menu and fullscreen presenter.
- `createEditor()` — an instance-based editor engine with no React dependency.
  Each instance owns its store, history and clipboard, so several editors can
  share a page and SSR cannot share one document across requests.
- Composable parts: `EditorProvider`, `SlideCanvas`, `SlideList`, `Toolbar`,
  `ToolStrip`, `ElementToolbar`, `ContextMenu`, `Presenter`, `SlideView`, and
  the selector hooks (`useEditor`, `usePresentation`, `useSelectedIds`, …).
- Document model as plain JSON, with `SlideElement` a discriminated union on
  `type`. `normalizePresentation` is the load boundary: it never throws, fills
  defaults, drops unknown element types, repairs duplicate IDs and guarantees at
  least one slide. `validatePresentation` reports the same findings without
  loading.
- Transforms: drag, resize from eight handles and rotate, all rotation-aware,
  with Shift axis/aspect/15° constraints and Alt resize-from-centre.
- Snapping to element and slide edges and centres, with live guides.
- Selection by click, Shift-click, marquee and Ctrl+A; multi-element drag;
  align, distribute and z-order commands.
- Undo/redo: snapshot history, capped, with `transaction()` and same-label
  coalescing for typing and held arrow keys.
- Keyboard shortcuts, exposed separately as `useKeyboardShortcuts`.
- PPTX export via `pptxgenjs` and PPTX import via a client-side OOXML parser.
- Configuration through `theme`, `labels`, `assets`, `toolbarActions` and the
  `show*` flags; one stylesheet, scoped under `.pe-root` with `--pe-*` tokens,
  shipped as the opt-in `react-pptx-editor/styles.css` entry point.

### Fixed

Behavioural defects carried over from the source project, fixed during
extraction:

- Undo after a multi-element drag restored the already-moved position, because
  history was snapshotted after mutating. Gestures now stage locally and commit
  once.
- The canvas scale was recovered by parsing `getComputedStyle().transform` off
  the wrong DOM node, so it was always `1` and drag/resize deltas ignored zoom.
- Resizing a rotated element moved it instead of resizing it: pointer deltas
  were applied without rotating them into the element's local frame.
- Canvas snap targets were hardcoded to a stale slide size, so snapping to the
  canvas never landed where the guide claimed.
- History was uncapped and deep-cloned on every edit, growing without bound on
  decks containing base64 images.
- Title edits were never recorded, so undo silently reverted them.
- `TextContent.lineSpacing` was read by the renderer while every producer wrote
  `lineHeight`; the value is now migrated onto `lineHeight`.
- A `zIndex` of `0` was rejected by a `||` fallback.
- PPTX export dropped text rotation, and fetched no images through the asset
  handler, so cross-origin images vanished silently.
- PPTX import mixed points, EMUs and an EMU→px scale in one font-size
  expression, and stretched every deck to 16:9 regardless of its own ratio.

Release-hardening fixes, after the extraction:

- **The package entry could not be imported in Node.** `pptx/import.ts` built a
  `DOMParser` at module scope and is re-exported statically, so
  `import 'react-pptx-editor'` threw `DOMParser is not defined` and crashed SSR
  hosts. The parser is now created on first use, and `importPptx` throws a named
  error when no DOM is available instead of silently returning an empty deck.
- **Two editors on one page answered each other's input.** Keyboard shortcuts
  and image paste listen on `window`; they are now scoped to the editor the user
  last interacted with. A single editor is unaffected.
- **Pointer gestures leaked their listeners** when the component unmounted
  mid-drag. Teardown now also runs from an unmount effect.
- `ImportPptxOptions.slideSize` documented a derived height that its type made
  unreachable; `height` is now optional, as the implementation always intended.

### Notes

- ESM only — no CommonJS build.
- React 18.2+ or 19 is a peer dependency.
- No grouping, no rich text, no charts, tables or SmartArt; PPTX round-trip is
  lossy in both directions. See the README for the full list.

[unreleased]: https://github.com/abdum0min/react-pptx-editor/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/abdum0min/react-pptx-editor/releases/tag/v0.1.0
