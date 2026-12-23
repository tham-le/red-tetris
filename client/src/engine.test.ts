import { describe, expect, test } from 'vitest'
import type { Board, Cell, PieceType } from '../../shared/protocol.ts'
import { HEIGHT, SHAPES, WIDTH, cellsOf, collides, createPiece, emptyBoard, move, rotate, type Piece, landing } from './engine.ts'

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

describe('rotate', () => {
  const turn = (piece: Piece, times: number): Piece =>
    times === 0 ? piece : turn(rotate(emptyBoard(), piece), times - 1)

  test('turns clockwise inside the box', () => {
    const piece = createPiece({ type: 'T', x: 3, y: 5 })
    expect(cellsOf(turn(piece, 1))).toEqual([[4, 5], [4, 6], [5, 6], [4, 7]])
    expect(cellsOf(turn(piece, 2))).toEqual([[3, 6], [4, 6], [5, 6], [4, 7]])
  })

  test.each(Object.keys(SHAPES) as PieceType[])('%s is back at the start after four turns', type => {
    const piece = createPiece({ type, x: 3, y: 5 })
    expect(turn(piece, 4)).toEqual(piece)
  })

  test('does nothing for the square', () => {
    const piece = square(4, 4)
    expect(rotate(emptyBoard(), piece)).toBe(piece)
  })

  test('kicks away from a wall', () => {
    const upright = turn(createPiece({ type: 'T', x: 3, y: 5 }), 1)
    expect(rotate(emptyBoard(), { ...upright, x: -1 })).toMatchObject({ x: 0, y: 5, rotation: 2 })
  })

  test('kicks up from the floor', () => {
    const flat = createPiece({ type: 'I', x: 3, y: HEIGHT - 2 })
    expect(rotate(emptyBoard(), flat)).toMatchObject({ x: 4, y: HEIGHT - 4, rotation: 1 })
  })

  test('returns the same piece when every kick is blocked', () => {
    const piece = createPiece({ type: 'I', x: 3, y: 5 })
    const tunnel = emptyBoard().map((row, y) => (y === 6 ? row : row.map((): Cell => 'penalty')))
    expect(rotate(tunnel, piece)).toBe(piece)
  })
})

describe('landing', () => {
  test('falls to the floor', () => {
    expect(landing(emptyBoard(), square(4, 0))).toMatchObject({ x: 4, y: HEIGHT - 2 })
  })

  test('stops on the stack', () => {
    expect(landing(withCell(5, 12, 'I'), square(4, 0))).toMatchObject({ y: 10 })
  })

  test('returns the same piece when it already rests', () => {
    const resting = landing(emptyBoard(), square(4, 0))
    expect(landing(emptyBoard(), resting)).toBe(resting)
  })
})
