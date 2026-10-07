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
    setupFiles: ['./tests/setup.ts'],
    env: loadEnv(mode, process.cwd(), ''),
    testTimeout: 20000,
    // this PC is slow to boot jsdom workers; fewer workers avoids start-up timeouts
    maxWorkers: 2,
    projects: [
      { extends: true, test: { name: 'unit', include: ['src/**/*.test.{ts,tsx}'], environment: 'jsdom' } },
      // DB tests share one dev database (e.g. "last admin" checks), so their files run one at a time
      { extends: true, test: { name: 'db', include: ['tests/db/**/*.test.ts'], environment: 'node', fileParallelism: false } },
    ],
  },
}))
