import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // RLS tests live in tests/rls per docs/spec/access.md.
    // test/ holds the pre-existing node:test suites for the OAuth backend (npm run test:backend).
    include: ['tests/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
})
