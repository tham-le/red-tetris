import { describe, expect, test } from 'vitest'
import { SHAPES, cellsOf, createPiece } from './engine.ts'

describe('piece table', () => {
  test('has the seven pieces', () => {
    expect(Object.keys(SHAPES).sort().join('')).toBe('IJLOSTZ')
  })

  test.each(Object.entries(SHAPES))('%s has 4 cells in a square box', (_, shape) => {
    expect(shape.flat().filter(Boolean)).toHaveLength(4)
    expect(shape.every(row => row.length === shape.length)).toBe(true)
  })
})

describe('cellsOf', () => {
  test('gives board positions, offset by the piece position', () => {
    expect(cellsOf(createPiece({ type: 'T', x: 3, y: 5 }))).toEqual([[4, 5], [3, 6], [4, 6], [5, 6]])
  })
})
