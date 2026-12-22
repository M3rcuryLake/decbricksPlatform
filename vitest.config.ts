import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'

export default defineConfig({
  test: {
    // RLS tests live in tests/rls per docs/spec/access.md.
    // test/ holds the pre-existing node:test suites for the OAuth backend (npm run test:backend).
    include: ['tests/**/*.test.{ts,tsx}'],
    environment: 'node',
    // Personas share one local database, so files must not run in parallel.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
    // Local Supabase keys for the RLS harness (gitignored .env.test).
    env: loadEnv('test', process.cwd(), ''),
  },
})
