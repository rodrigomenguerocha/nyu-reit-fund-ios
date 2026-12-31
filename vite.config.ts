import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

/** The React plugin caches its JSX runtime as a dependency. Ours reads the glossary, so a new entry would not show in development. */
const live: Plugin = {
  name: 'terms-live',
  configResolved(c) {
    for (const o of [c.optimizeDeps, ...Object.values(c.environments).map((e) => e.optimizeDeps)]) if (o.include) o.include = o.include.filter((x) => !x.startsWith('@terms/'))
  },
}

// Relative base: the build works from any folder on a static host
export default defineConfig({
  base: './',
  // JSX goes through src/jsx, which explains every acronym on screen
  plugins: [react({ jsxImportSource: '@terms' }), live],
  resolve: { alias: [{ find: /^@terms\/(.*)$/, replacement: fileURLToPath(new URL('./src/jsx/', import.meta.url)) + '$1.ts' }] },
  test: { include: ['src/**/*.test.ts', 'ingest/**/*.test.ts'] },
})
