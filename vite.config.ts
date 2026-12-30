import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// base relativa: o build funciona em qualquer pasta de hospedagem estática
export default defineConfig({
  base: './',
  plugins: [react()],
  test: { include: ['src/**/*.test.ts', 'ingest/**/*.test.ts'] },
})
