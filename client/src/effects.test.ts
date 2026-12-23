import { describe, expect, test } from 'vitest'
import { burstsFor } from './effects.ts'
import { createGame, createPiece, emptyBoard } from './engine.ts'

const nearlyFull = () => {
  const board = emptyBoard().map((row, y) => (y >= 18 ? row.map((_, x) => (x < 8 ? ('I' as const) : null)) : row))
  return { ...createGame([{ type: 'O', x: 8, y: 0 }]), board }
}

describe('burstsFor', () => {
  test('a lock that clears nothing gives one small burst at the bottom of the piece', () => {
    const game = createGame([{ type: 'O', x: 4, y: 0 }])
    const resting = { ...game, piece: createPiece({ type: 'O', x: 4, y: 18 }) }
    expect(burstsFor(resting, { type: 'tick' })).toEqual([{ row: 19, count: 14, wide: 9 }])
  })

  test('a hard drop bursts where the piece lands, not where it was', () => {
    const game = createGame([{ type: 'O', x: 4, y: 0 }])
    expect(burstsFor(game, { type: 'hard' })).toEqual([{ row: 19, count: 14, wide: 9 }])
  })

  test('every cleared row gets a big burst', () => {
    expect(burstsFor(nearlyFull(), { type: 'hard' })).toEqual([
      { row: 18, count: 60, wide: 28 },
      { row: 19, count: 60, wide: 28 },
    ])
  })

  test('has no burst without a falling piece', () => {
    expect(burstsFor({ ...nearlyFull(), piece: null }, { type: 'tick' })).toEqual([])
  })
})
