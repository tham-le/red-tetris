import { describe, expect, test } from 'vitest'
import type { Board, Cell, PieceType } from '../../shared/protocol.ts'
import { HEIGHT, SHAPES, WIDTH, cellsOf, collides, createPiece, emptyBoard, move, rotate, type Piece, landing, lock, clearLines, addPenalty } from './engine.ts'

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

const cell = (char: string): Cell =>
  char === '.' ? null : char === '#' ? 'penalty' : char === 'B' ? 'banked' : (char as PieceType)

const bottom = (...rows: string[]): Board => [
  ...emptyBoard().slice(rows.length),
  ...rows.map(row => [...row].map(cell)),
]

describe('lock', () => {
  test('writes the piece type into its cells and keeps the old board', () => {
    const board = withCell(0, 19, 'Z')
    const locked = lock(board, createPiece({ type: 'T', x: 3, y: 17 }))
    expect(locked[17]?.[4]).toBe('T')
    expect(locked.flat().filter(c => c === 'T')).toHaveLength(4)
    expect(locked[19]?.[0]).toBe('Z')
    expect(board.flat().filter(c => c === 'T')).toHaveLength(0)
  })

  test('ignores cells above the board', () => {
    const locked = lock(emptyBoard(), createPiece({ type: 'I', x: 0, y: -1 }))
    expect(locked.flat().filter(c => c === 'I')).toHaveLength(4)
    expect(locked[0]?.slice(0, 4)).toEqual(['I', 'I', 'I', 'I'])
    expect(lock(emptyBoard(), createPiece({ type: 'I', x: 0, y: -2 }))).toEqual(emptyBoard())
  })
})

describe('clearLines', () => {
  test('removes full rows and drops the rows above', () => {
    const result = clearLines(bottom('T.........', 'IIIIIIIIII', 'Z.Z.Z.Z.Z.', 'JJJJJJJJJJ'))
    expect(result.cleared).toBe(2)
    expect(result.board).toEqual(bottom('..........', '..........', 'T.........', 'Z.Z.Z.Z.Z.'))
  })

  test('keeps a row with a gap and reports zero', () => {
    const board = bottom('IIII.IIIII')
    expect(clearLines(board)).toEqual({ board, cleared: 0 })
  })

  test('clears four rows at once', () => {
    expect(clearLines(bottom('IIIIIIIIII', 'IIIIIIIIII', 'IIIIIIIIII', 'IIIIIIIIII')).cleared).toBe(4)
  })

  test('never clears penalty or banked rows', () => {
    const board = bottom('BBBBBBBBBB', 'IIIIIIIIII', '##########')
    expect(clearLines(board).board).toEqual(bottom('BBBBBBBBBB', '##########'))
  })
})

describe('addPenalty', () => {
  test('raises the stack and adds full penalty rows at the bottom', () => {
    const result = addPenalty(bottom('T.........', 'IIII.IIIII'), 2)
    expect(result.board).toEqual(bottom('T.........', 'IIII.IIIII', '##########', '##########'))
    expect(result.overflow).toBe(false)
  })

  test('adds nothing for zero rows', () => {
    const board = bottom('T.........')
    expect(addPenalty(board, 0)).toEqual({ board, overflow: false })
  })

  test('reports overflow when blocks are pushed out of the top', () => {
    const board = emptyBoard().map((row, y) => (y === 1 ? row.map((): Cell => 'I') : row))
    expect(addPenalty(board, 1).overflow).toBe(false)
    expect(addPenalty(board, 2).overflow).toBe(true)
  })

  test('keeps the board height and stops at a full board of penalty rows', () => {
    const result = addPenalty(emptyBoard(), 99)
    expect(result.board).toHaveLength(HEIGHT)
    expect(result.board.every(row => row.every(c => c === 'penalty'))).toBe(true)
  })

  test('penalty rows survive line clearing', () => {
    const { board } = addPenalty(bottom('IIIIIIIIII'), 2)
    expect(clearLines(board)).toMatchObject({ cleared: 1 })
    expect(clearLines(addPenalty(emptyBoard(), 3).board).cleared).toBe(0)
  })
})
