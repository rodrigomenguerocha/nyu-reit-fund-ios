import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Relative base: the build works from any folder on a static host
export default defineConfig({
  base: './',
  plugins: [react()],
  test: { include: ['src/**/*.test.ts', 'ingest/**/*.test.ts'] },
})
