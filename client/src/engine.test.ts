import { describe, expect, test } from 'vitest'
import type { Board, Cell } from '../../shared/protocol.ts'
import { HEIGHT, SHAPES, WIDTH, cellsOf, collides, createPiece, emptyBoard, move } from './engine.ts'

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

const withCell = (x: number, y: number, cell: Cell): Board =>
  emptyBoard().map((row, rowY) => row.map((old, colX) => (colX === x && rowY === y ? cell : old)))

const square = (x: number, y: number) => createPiece({ type: 'O', x, y })

test('the empty board is 10 wide and 20 high, with rows that are not shared', () => {
  const board = emptyBoard()
  expect(board).toHaveLength(20)
  expect(board.every(row => row.length === 10 && row.every(cell => cell === null))).toBe(true)
  expect(new Set(board).size).toBe(20)
})

describe('collides', () => {
  test.each([
    ['left wall', -1, 5],
    ['right wall', WIDTH - 1, 5],
    ['floor', 4, HEIGHT - 1],
    ['wall above the board', -1, -2],
  ])('hits the %s', (_, x, y) => {
    expect(collides(emptyBoard(), square(x, y))).toBe(true)
  })

  test.each([
    ['top left corner', 0, 0],
    ['bottom right corner', WIDTH - 2, HEIGHT - 2],
    ['space above the board', 4, -2],
  ])('fits in the %s', (_, x, y) => {
    expect(collides(emptyBoard(), square(x, y))).toBe(false)
  })

  test.each<Cell>(['T', 'penalty', 'banked'])('hits a %s cell', cell => {
    expect(collides(withCell(5, 11, cell), square(4, 10))).toBe(true)
  })

  test('ignores the empty corners of the piece box', () => {
    const piece = createPiece({ type: 'T', x: 3, y: 10 })
    expect(collides(withCell(3, 10, 'I'), piece)).toBe(false)
    expect(collides(withCell(4, 10, 'I'), piece)).toBe(true)
  })

  test('lets an empty column of the box go past the wall', () => {
    const vertical = { ...createPiece({ type: 'I', x: -2, y: 5 }), shape: SHAPES.I.map(() => [false, false, true, false]) }
    expect(collides(emptyBoard(), vertical)).toBe(false)
    expect(collides(emptyBoard(), { ...vertical, x: -3 })).toBe(true)
  })
})

describe('move', () => {
  test('shifts the piece and leaves the first one unchanged', () => {
    const piece = square(4, 4)
    expect(move(emptyBoard(), piece, -1, 0)).toMatchObject({ x: 3, y: 4 })
    expect(move(emptyBoard(), piece, 0, 1)).toMatchObject({ x: 4, y: 5 })
    expect(piece).toMatchObject({ x: 4, y: 4 })
  })

  test('returns the same piece when the way is blocked', () => {
    const piece = square(0, 4)
    expect(move(emptyBoard(), piece, -1, 0)).toBe(piece)
    expect(move(withCell(2, 4, 'I'), piece, 1, 0)).toBe(piece)
  })
})
