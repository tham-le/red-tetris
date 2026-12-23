import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

const FORBIDDEN = /\bthis\b|<(table|canvas|svg)\b|\.svg\b|jquery|innerHTML|createElement\(/i
const files = globSync(['src/**/*.{ts,tsx,css}', 'index.html'], { cwd: import.meta.dirname })
  .filter(file => !file.includes('.test.'))

test('the client source is found', () => {
  expect(files).toContain(join('src', 'App.tsx'))
})

test.each(files)('%s follows the subject rules', file => {
  expect(readFileSync(join(import.meta.dirname, file), 'utf8')).not.toMatch(FORBIDDEN)
})
