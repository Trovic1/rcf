/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  // Inline (empty) PostCSS config stops Vite picking up stray configs from parent folders.
  css: { postcss: {} },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    env: loadEnv(mode, process.cwd(), ''),
    testTimeout: 20000,
    // this PC is slow to boot jsdom workers; fewer workers avoids start-up timeouts
    maxWorkers: 2,
  },
}))
