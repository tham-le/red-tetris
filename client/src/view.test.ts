import { describe, expect, test } from 'vitest'
import { createGame, createPiece } from './engine.ts'
import { fieldClasses } from './view.ts'

const game = createGame([{ type: 'O', x: 4, y: 0 }])
const at = (classes: string[], x: number, y: number) => classes[y * 10 + x]

describe('fieldClasses', () => {
  test('has one entry per cell of the 10 by 20 field', () => {
    expect(fieldClasses(game)).toHaveLength(200)
  })

  test('marks the falling piece and its landing place', () => {
    const classes = fieldClasses(game)
    expect([at(classes, 4, 0), at(classes, 5, 0), at(classes, 4, 1), at(classes, 5, 1)]).toEqual(['O', 'O', 'O', 'O'])
    expect([at(classes, 4, 18), at(classes, 5, 18), at(classes, 4, 19), at(classes, 5, 19)]).toEqual([
      'ghost gt gl',
      'ghost gt gr',
      'ghost gb gl',
      'ghost gb gr',
    ])
    expect(classes.filter(cls => cls === '')).toHaveLength(192)
  })

  test('draws the piece over its ghost when they touch', () => {
    const resting = { ...game, piece: { ...game.piece!, y: 18 } }
    const classes = fieldClasses(resting)
    expect(classes.filter(cls => cls === 'O')).toHaveLength(4)
    expect(classes.filter(cls => cls.startsWith('ghost'))).toHaveLength(0)
  })

  test('shows locked cells, penalty rows and nothing falling without a piece', () => {
    const board = game.board.map((row, y) => (y === 19 ? row.map(() => 'penalty' as const) : y === 18 ? row.map((_, x) => (x === 0 ? ('T' as const) : null)) : row))
    const classes = fieldClasses({ ...game, board, piece: null })
    expect(at(classes, 0, 18)).toBe('T')
    expect(at(classes, 3, 19)).toBe('penalty')
    expect(classes.filter(cls => cls.startsWith('ghost'))).toHaveLength(0)
  })

  test('outlines a ghost only where it has no ghost neighbour', () => {
    const flat = { ...game, piece: createPiece({ type: 'I', x: 3, y: 0 }) }
    const classes = fieldClasses(flat).filter(cls => cls.startsWith('ghost'))
    expect(classes).toEqual(['ghost gt gb gl', 'ghost gt gb', 'ghost gt gb', 'ghost gt gb gr'])
  })

  test('ignores the part of a piece that is above the field', () => {
    const high = { ...game, piece: { ...game.piece!, y: -1 } }
    expect(fieldClasses(high).filter(cls => cls === 'O')).toHaveLength(2)
  })
})
