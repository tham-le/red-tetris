import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'node', environment: 'node', include: ['{client,server,shared}/**/*.test.ts'] } },
      { test: { name: 'browser', environment: 'jsdom', include: ['client/**/*.test.tsx'] } },
    ],
    coverage: {
      include: ['client/src/**/*.{ts,tsx}', 'server/**/*.ts', 'shared/**/*.ts'],
      exclude: ['**/*.test.{ts,tsx}', '**/testing.ts'],
      thresholds: { statements: 70, functions: 70, lines: 70, branches: 50 },
    },
  },
})
