import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// cmd/frontend embeds dist/ with a go:embed directive that resolves next to the
// Go source file, so the build writes there directly and no copy step is left
// for the Taskfile.
export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: '../cmd/frontend/dist',
    emptyOutDir: true,
    // One stylesheet for every page: each prerendered page needs its styles at
    // first paint, and a visitor without script never gets a split chunk.
    cssCodeSplit: false,
  },
  // govue ships TypeScript and Vue sources, so the server bundle has to
  // compile them itself instead of importing them from node_modules.
  ssr: {
    noExternal: ['@ostendorf-cloud/govue'],
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    css: false,
    exclude: ['node_modules', '.prerender-ssr'],
  },
})
