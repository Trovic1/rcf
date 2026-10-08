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
    // placeholders keep the Supabase client importable where no .env exists (CI); unit tests mock all calls
    env: { VITE_SUPABASE_URL: 'http://localhost:54321', VITE_SUPABASE_ANON_KEY: 'test-anon-key', ...loadEnv(mode, process.cwd(), '') },
    testTimeout: 20000,
    // this PC is slow to boot workers (forked processes time out under load); threads start faster
    pool: 'threads',
    maxWorkers: 2,
    projects: [
      { extends: true, test: { name: 'unit', include: ['src/**/*.test.{ts,tsx}'], exclude: ['src/**/*.int.test.ts'], environment: 'jsdom' } },
      // real WebSocket round-trips against tools/mock-obs
      { extends: true, test: { name: 'integration', include: ['src/**/*.int.test.ts'], environment: 'node' } },
      { extends: true, test: { name: 'functions', include: ['supabase/functions/**/*.test.ts'], environment: 'node' } },
      // DB tests share one dev database (e.g. "last admin" checks), so their files run one at a time
      { extends: true, test: { name: 'db', include: ['tests/db/**/*.test.ts'], environment: 'node', fileParallelism: false } },
    ],
  },
}))
