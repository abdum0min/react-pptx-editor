/// <reference types="vitest/config" />
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // `dist/` belongs to the library build (tsup). The playground is a
    // development artifact and must never end up in the published package.
    outDir: 'dist-playground',
  },
  // pptxgenjs and jszip are dynamically imported by the PPTX module, so Rollup
  // already splits them out of the main chunk — no manual chunking needed.
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
  },
});
