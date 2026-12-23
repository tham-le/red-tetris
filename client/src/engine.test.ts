import { describe, expect, test } from 'vitest'
import { HEIGHT, WIDTH } from '../../shared/board.ts'
import type { Board, Cell, PieceSpawn, PieceType } from '../../shared/protocol.ts'
import {
  SHAPES,
  addPenalty,
  cellsOf,
  clearLines,
  collides,
  createGame,
  createPiece,
  emptyBoard,
  landing,
  lock,
  move,
  rotate,
  step,
  type GameEvent,
  type GameState,
  type Piece,
  clearedRows,
  ZONE_MS,
  ZONE_LINES,
} from './engine.ts'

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

const spawns = (...types: PieceType[]): PieceSpawn[] => types.map(type => ({ type, x: type === 'O' ? 4 : 3, y: 0 }))
const idle = (state: GameState) => ({ state, events: [] as readonly GameEvent[] })
type Simple = 'left' | 'right' | 'rotate' | 'down' | 'hard' | 'tick'
const run = (state: GameState, ...types: Simple[]) => types.reduce((from, type) => step(from.state, { type }), idle(state))
const padded = (...types: PieceType[]): PieceSpawn[] => spawns(...types, ...Array<PieceType>(7).fill('O'))
const typesOf = (events: readonly GameEvent[]) => events.map(event => event.type)

describe('createGame', () => {
  test('starts on an empty board with the first piece', () => {
    const state = createGame(spawns('T', 'O'))
    expect(state).toMatchObject({ board: emptyBoard(), status: 'playing', next: 1 })
    expect(state.piece).toMatchObject({ type: 'T', x: 3, y: 0 })
  })

  test('waits without a piece when the list is empty', () => {
    expect(createGame([]).piece).toBeNull()
  })
})

describe('step', () => {
  test('moves and rotates the piece, with an event for the sound', () => {
    const start = createGame(padded('T'))
    expect(run(start, 'left').state.piece).toMatchObject({ x: 2 })
    expect(run(start, 'right', 'right').state.piece).toMatchObject({ x: 5 })
    expect(run(start, 'down').state.piece).toMatchObject({ y: 1 })
    expect(run(start, 'rotate').state.piece).toMatchObject({ rotation: 1 })
    expect(typesOf(run(start, 'left').events)).toEqual(['move'])
    expect(typesOf(run(start, 'rotate').events)).toEqual(['rotate'])
  })

  test('answers a blocked move with the same state and no event', () => {
    const atWall = run(createGame(spawns('O')), 'left', 'left', 'left', 'left', 'left').state
    expect(atWall.piece).toMatchObject({ x: 0 })
    expect(step(atWall, { type: 'left' })).toEqual({ state: atWall, events: [] })
  })

  test('falls one row a tick and locks on the tick after touching down', () => {
    const start = createGame(spawns('O', 'I'))
    const touching = Array.from({ length: 18 }, () => 'tick' as const)
    const resting = run(start, ...touching).state
    expect(resting.piece).toMatchObject({ type: 'O', y: HEIGHT - 2 })
    expect(resting.board).toEqual(emptyBoard())
    const locked = step(resting, { type: 'tick' })
    expect(typesOf(locked.events)).toEqual(['locked'])
    expect(locked.state.board.flat().filter(c => c === 'O')).toHaveLength(4)
    expect(locked.state.piece).toMatchObject({ type: 'I', y: 0 })
  })

  test('lets the player slide off a ledge before the lock', () => {
    const ledge = { ...createGame(spawns('O')), board: bottom('.....OOOOO') }
    const resting = run(ledge, ...Array.from({ length: 17 }, () => 'tick' as const), 'left', 'left', 'left', 'left').state
    expect(run(resting, 'tick').state.piece).toMatchObject({ y: HEIGHT - 2 })
  })

  test('hard drop locks at once and reports the cleared lines', () => {
    const gap = { ...createGame(spawns('O', 'T')), board: bottom('IIIIIIII..', 'IIIIIIII..') }
    const result = run(gap, 'right', 'right', 'right', 'right', 'hard')
    expect(result.events).toEqual([{ type: 'locked', board: emptyBoard(), cleared: 2 }])
    expect(result.state.piece).toMatchObject({ type: 'T' })
  })

  test('loses when the next piece has no room', () => {
    const start = createGame(spawns('O', 'O'))
    const result = run({ ...start, board: withCell(4, 1, 'I') }, 'left', 'left', 'hard')
    expect(result.state).toMatchObject({ status: 'lost', piece: null })
    expect(typesOf(result.events)).toEqual(['locked', 'lost'])
  })

  test('loses when a piece locks above the board', () => {
    const start = createGame(padded('O'))
    const high = { ...start, board: withCell(4, 1, 'I'), piece: createPiece({ type: 'O', x: 4, y: -1 }) }
    const result = run(high, 'tick')
    expect(result.state.status).toBe('lost')
    expect(typesOf(result.events)).toEqual(['lost'])
  })

  test('ignores every action once lost', () => {
    const over = run({ ...createGame(spawns('O')), board: withCell(4, 1, 'I'), piece: createPiece({ type: 'O', x: 4, y: -1 }) }, 'tick').state
    expect(step(over, { type: 'hard' })).toEqual({ state: over, events: [] })
  })
})

describe('piece queue', () => {
  const eight = spawns(...Array<PieceType>(8).fill('O'))

  test('asks for more pieces once, when fewer than seven are left', () => {
    const first = run(createGame(eight), 'hard')
    expect(first.events).toContainEqual({ type: 'needPieces', from: 8 })
    expect(typesOf(run(first.state, 'hard').events)).toEqual(['locked'])
  })

  test('appends the pieces it asked for and ignores an out of order list', () => {
    const asked = run(createGame(eight), 'hard').state
    const wrong = step(asked, { type: 'pieces', from: 3, list: spawns('T') })
    expect(wrong.state).toBe(asked)
    const right = step(asked, { type: 'pieces', from: 8, list: spawns('T', 'I') })
    expect(right.state.pieces).toHaveLength(10)
    expect(right.events).toEqual([])
  })

  test('waits for pieces when the list runs out, then spawns', () => {
    const waiting = run(createGame(spawns('O')), 'hard')
    expect(waiting.state.piece).toBeNull()
    expect(waiting.events).toContainEqual({ type: 'needPieces', from: 1 })
    const resumed = step(waiting.state, { type: 'pieces', from: 1, list: spawns('T') })
    expect(resumed.state.piece).toMatchObject({ type: 'T' })
  })
})

describe('penalty rows', () => {
  const start = createGame(padded('O', 'O'))

  test('are queued and leave the falling piece alone', () => {
    const queued = step(step(start, { type: 'penalty', rows: 1 }).state, { type: 'penalty', rows: 2 }).state
    expect(queued).toMatchObject({ penalty: 3, board: emptyBoard() })
    expect(queued.piece).toBe(start.piece)
  })

  test('rise from the bottom right after the next lock', () => {
    const queued = step(start, { type: 'penalty', rows: 2 }).state
    const result = run(queued, 'hard')
    expect(result.state.penalty).toBe(0)
    expect(result.state.board).toEqual(bottom('....OO....', '....OO....', '##########', '##########'))
    expect(result.events).toContainEqual({ type: 'locked', board: result.state.board, cleared: 0 })
  })

  test('lose the game when blocks are pushed out of the top', () => {
    const full = { ...start, board: withCell(0, 0, 'I'), penalty: 1 }
    const result = run(full, 'hard')
    expect(result.state.status).toBe('lost')
    expect(typesOf(result.events)).toEqual(['locked', 'lost'])
  })

  test.each([-3, 1.5, Number.NaN, 0])('ignore %s rows', rows => {
    expect(step(start, { type: 'penalty', rows }).state.penalty).toBe(0)
  })
})

describe('clearedRows', () => {
  test('lists the full rows, not the penalty rows, not the almost full ones', () => {
    const board = emptyBoard().map((row, y) => (y === 17 ? row.map(() => 'penalty' as const) : y === 18 ? row.map((_, x) => (x === 0 ? null : ('T' as const))) : y >= 19 ? row.map(() => 'I' as const) : row))
    expect(clearedRows(board)).toEqual([19])
    expect(clearedRows(emptyBoard())).toEqual([])
  })
})

describe('score and stages', () => {
  const twoRows = (mode: 'classic' | 'zone', lines = 0) => {
    const board = emptyBoard().map((row, y) => (y >= 18 ? row.map((_, x) => (x < 8 ? ('I' as const) : null)) : row))
    const game = createGame(padded('O'), mode)
    return { ...game, piece: createPiece({ type: 'O', x: 8, y: 0 }), board, lines }
  }

  test('classic keeps no score, no lines and the first stage', () => {
    const { state } = step(twoRows('classic'), { type: 'hard' })
    expect([state.lines, state.score, state.stage]).toEqual([0, 0, 0])
  })

  test('zone counts the lines and scores 100 times the square of a clear', () => {
    const { state } = step(twoRows('zone'), { type: 'hard' })
    expect([state.lines, state.score, state.stage]).toEqual([2, 400, 0])
  })

  test('a lock that clears nothing changes nothing', () => {
    const { state } = step({ ...twoRows('zone'), board: emptyBoard() }, { type: 'hard' })
    expect([state.lines, state.score]).toEqual([0, 0])
  })

  test('every 10 lines is a new stage, and the last stage stays', () => {
    expect(step(twoRows('zone', 7), { type: 'hard' }).state.stage).toBe(0)
    expect(step(twoRows('zone', 8), { type: 'hard' }).state.stage).toBe(1)
    expect(step(twoRows('zone', 18), { type: 'hard' }).state.stage).toBe(2)
    expect(step(twoRows('zone', 40), { type: 'hard' }).state.stage).toBe(2)
  })
})

describe('hold', () => {
  const zone = (...types: PieceType[]) => createGame(padded(...types), 'zone')

  test('keeps the piece and brings the next one', () => {
    const { state, events } = step(zone('T', 'J'), { type: 'hold' })
    expect(state.held).toBe('T')
    expect(state.piece?.type).toBe('J')
    expect(state.holdUsed).toBe(true)
    expect(typesOf(events)).not.toContain('lost')
  })

  test('only once for each piece', () => {
    const first = step(zone('T', 'J'), { type: 'hold' })
    expect(step(first.state, { type: 'hold' })).toEqual({ state: first.state, events: [] })
  })

  test('after a lock the held piece comes back at the top and the one in hand is kept', () => {
    const held = step(zone('T', 'J', 'S'), { type: 'hold' })
    const locked = step(held.state, { type: 'hard' })
    expect(locked.state.holdUsed).toBe(false)
    const swapped = step(locked.state, { type: 'hold' }).state
    expect(swapped.piece).toMatchObject({ type: 'T', x: 3, y: 0 })
    expect(swapped.held).toBe('S')
  })

  test('puts an O back at its own spawn column', () => {
    const swapped = step(step(zone('O', 'J', 'T'), { type: 'hold' }).state, { type: 'hard' })
    expect(step(swapped.state, { type: 'hold' }).state.piece).toMatchObject({ type: 'O', x: 4 })
  })

  test('does nothing in classic', () => {
    const game = createGame(padded('T', 'J'))
    expect(step(game, { type: 'hold' })).toEqual({ state: game, events: [] })
  })

  test('loses when the held piece has no room', () => {
    const held = step(zone('T', 'J'), { type: 'hold' }).state
    const blocked = { ...held, holdUsed: false, board: emptyBoard().map((row, y) => (y < 2 ? row.map(() => 'I' as const) : row)) }
    const { state, events } = step(blocked, { type: 'hold' })
    expect(state.status).toBe('lost')
    expect(typesOf(events)).toContain('lost')
  })

  test('with no next piece yet, the hand is filled and the piece waits', () => {
    const { state } = step(createGame(spawns('T'), 'zone'), { type: 'hold' })
    expect(state.held).toBe('T')
    expect(state.piece).toBeNull()
  })
})

describe('zone meter, freeze and banked lines', () => {
  const rowsFull = (rows: number) =>
    emptyBoard().map((row, y) => (y >= HEIGHT - rows ? row.map((_, x) => (x < 8 ? ('I' as const) : null)) : row))
  const ready = (overrides: Partial<GameState> = {}): GameState => {
    const game = createGame(padded('O'), 'zone')
    return { ...game, piece: createPiece({ type: 'O', x: 8, y: 0 }), board: rowsFull(2), ...overrides }
  }
  const inZone = (overrides: Partial<GameState> = {}) => ready({ meter: 1, zoneLeft: ZONE_MS, ...overrides })

  test('clears fill the meter, up to full', () => {
    expect(step(ready(), { type: 'hard' }).state.meter).toBe(2 / ZONE_LINES)
    expect(step(ready({ meter: 0.9 }), { type: 'hard' }).state.meter).toBe(1)
  })

  test('the zone starts only with a full meter, once, in zone mode', () => {
    expect(step(ready({ meter: 0.99 }), { type: 'zone' })).toEqual({ state: ready({ meter: 0.99 }), events: [] })
    const started = step(ready({ meter: 1 }), { type: 'zone' })
    expect(started.state.zoneLeft).toBe(ZONE_MS)
    expect(typesOf(started.events)).toEqual(['zoneStart'])
    expect(step(started.state, { type: 'zone' }).events).toEqual([])
    const classic = { ...ready({ meter: 1 }), mode: 'classic' as const }
    expect(step(classic, { type: 'zone' }).state).toBe(classic)
  })

  test('gravity is frozen in the zone', () => {
    const frozen = inZone({ piece: createPiece({ type: 'O', x: 4, y: 5 }) })
    expect(step(frozen, { type: 'tick' })).toEqual({ state: frozen, events: [] })
  })

  test('down moves the piece, and locks it when it cannot move', () => {
    const open = inZone({ piece: createPiece({ type: 'O', x: 4, y: 5 }) })
    expect(step(open, { type: 'down' }).state.piece).toMatchObject({ y: 6 })
    const resting = inZone({ piece: createPiece({ type: 'O', x: 4, y: 18 }), board: emptyBoard() })
    expect(typesOf(step(resting, { type: 'down' }).events)).toContain('locked')
  })

  test('full rows are banked under the stack, not cleared', () => {
    const { state, events } = step(inZone(), { type: 'hard' })
    expect(state.board.slice(-2).every(row => row.every(cell => cell === 'banked'))).toBe(true)
    expect([state.lines, state.score, state.meter]).toEqual([0, 0, 1])
    expect(events[0]).toMatchObject({ type: 'locked', cleared: 0 })
  })

  test('rows that are not full float above the banked rows, penalty rows stay at the bottom', () => {
    const board = rowsFull(2).map((row, y) => (y === 19 ? row.map(() => 'penalty' as const) : row))
    const { state } = step(inZone({ board }), { type: 'hard' })
    expect(state.board[19]?.every(cell => cell === 'penalty')).toBe(true)
    expect(state.board[18]?.every(cell => cell === 'banked')).toBe(true)
    expect(state.board[17]?.some(cell => cell === 'O')).toBe(true)
    expect(state.board).toHaveLength(HEIGHT)
  })

  test('banked rows already there stay together with the new ones', () => {
    const board = emptyBoard().map((row, y) => (y === 19 ? row.map(() => 'banked' as const) : y === 18 ? row.map((_, x) => (x < 8 ? ('I' as const) : null)) : row))
    const { state } = step(inZone({ board }), { type: 'hard' })
    expect(state.board.slice(-2).every(row => row.every(cell => cell === 'banked'))).toBe(true)
  })

  test('queued penalty rows wait for the end of the zone', () => {
    const { state } = step(inZone({ penalty: 2 }), { type: 'hard' })
    expect(state.penalty).toBe(2)
    expect(state.board.some(row => row.includes('penalty'))).toBe(false)
  })
})

describe('the end of the zone', () => {
  const rowsFull = (rows: number) =>
    emptyBoard().map((row, y) => (y >= HEIGHT - rows ? row.map(() => 'banked' as const) : row))
  const banking = (overrides: Partial<GameState> = {}): GameState => ({
    ...createGame(padded('O'), 'zone'),
    board: rowsFull(3),
    meter: 1,
    zoneLeft: 2000,
    ...overrides,
  })

  test('time counts the zone down', () => {
    expect(step(banking(), { type: 'time', dt: 500 })).toEqual({ state: banking({ zoneLeft: 1500 }), events: [] })
  })

  test.each([[0], [-5], [Number.NaN]])('ignores a time step of %s', dt => {
    const state = banking()
    expect(step(state, { type: 'time', dt }).state).toBe(state)
  })

  test('ignores time when the zone is off', () => {
    const state = banking({ zoneLeft: 0 })
    expect(step(state, { type: 'time', dt: 100 }).state).toBe(state)
  })

  test('when the time is up the banked rows clear together', () => {
    const { state, events } = step(banking(), { type: 'time', dt: 2000 })
    expect(state.board.every(row => row.every(cell => cell === null))).toBe(true)
    expect([state.zoneLeft, state.meter, state.lines, state.score]).toEqual([0, 0, 3, 900])
    expect(events).toEqual([{ type: 'zoneEnd', board: state.board, cleared: 3 }])
  })

  test('the stack above the banked rows falls down by their number', () => {
    const board = banking().board.map((row, y) => (y === 10 ? row.map((_, x) => (x === 0 ? ('T' as const) : null)) : row))
    const { state } = step(banking({ board }), { type: 'time', dt: 5000 })
    expect(state.board[13]?.[0]).toBe('T')
    expect(state.board).toHaveLength(HEIGHT)
  })

  test('the zone can end with nothing banked', () => {
    const { state, events } = step(banking({ board: emptyBoard() }), { type: 'time', dt: 3000 })
    expect([state.lines, state.zoneLeft]).toEqual([0, 0])
    expect(events).toEqual([{ type: 'zoneEnd', board: emptyBoard(), cleared: 0 }])
  })

  const stack = (banked: number) =>
    emptyBoard().map((row, y) =>
      y >= HEIGHT - banked ? row.map(() => 'banked' as const) : row.map((_, x) => (x === 4 || x === 5 ? ('I' as const) : null)),
    )
  const dropLeft = { type: 'O' as const, x: 0, y: 0 }

  test('a new piece with no room ends the zone and is then placed, not lost', () => {
    const { state, events } = step(banking({ board: stack(16), piece: createPiece(dropLeft) }), { type: 'hard' })
    expect(typesOf(events).slice(0, 2)).toEqual(['locked', 'zoneEnd'])
    expect(state.status).toBe('playing')
    expect(state.zoneLeft).toBe(0)
    expect(state.piece).not.toBeNull()
  })

  test('a new piece with no room after the release is lost', () => {
    const { state, events } = step(banking({ board: stack(1), piece: createPiece(dropLeft) }), { type: 'hard' })
    expect(state.status).toBe('lost')
    expect(typesOf(events)).toEqual(expect.arrayContaining(['zoneEnd', 'lost']))
  })
})
