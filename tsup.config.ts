import { defineConfig } from 'tsup';

/**
 * Library build.
 *
 * Two entry points, matching the two things the package exposes:
 *   src/editor/index.ts     → dist/index.js  + dist/index.d.ts
 *   src/editor/ui/styles.css → dist/styles.css
 *
 * ESM only. Every consumer of a React 18/19 component library is running a
 * bundler that handles ESM, and shipping CJS as well would double the surface
 * for no real benefit.
 */
export default defineConfig({
  entry: {
    index: 'src/editor/index.ts',
    styles: 'src/editor/ui/styles.css',
  },
  format: ['esm'],
  // The root tsconfig is a solution file (`files: []` + references), so the
  // dts worker has to be pointed at a real config or it loses `jsx`.
  tsconfig: 'tsconfig.build.json',
  dts: { entry: 'src/editor/index.ts' },
  outDir: 'dist',
  target: 'es2022',
  platform: 'browser',
  sourcemap: true,
  clean: true,
  treeshake: true,
  splitting: false,
  // React is a peer dependency; zustand, pptxgenjs and jszip are real runtime
  // dependencies and stay external so the consumer's bundler dedupes them.
  external: ['react', 'react-dom', 'react/jsx-runtime', 'zustand', 'pptxgenjs', 'jszip'],
});
