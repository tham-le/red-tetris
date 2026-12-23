import { HEIGHT, WIDTH } from '../../shared/board.ts'
import type { Board, Cell, Mode, PieceSpawn, PieceType } from '../../shared/protocol.ts'

export type Shape = readonly (readonly boolean[])[]
export type Rotation = 0 | 1 | 2 | 3
export type Position = readonly [x: number, y: number]

export interface Piece {
  readonly type: PieceType
  readonly shape: Shape
  readonly rotation: Rotation
  readonly x: number
  readonly y: number
}

const shape = (...rows: string[]): Shape => rows.map(row => [...row].map(char => char === '#'))

export const SHAPES: Readonly<Record<PieceType, Shape>> = {
  I: shape('....', '####', '....', '....'),
  O: shape('##', '##'),
  T: shape('.#.', '###', '...'),
  S: shape('.##', '##.', '...'),
  Z: shape('##.', '.##', '...'),
  J: shape('#..', '###', '...'),
  L: shape('..#', '###', '...'),
}

type Kicks = Readonly<Record<Rotation, readonly Position[]>>

const KICKS: Kicks = {
  0: [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  1: [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  2: [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  3: [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
}

const I_KICKS: Kicks = {
  0: [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  1: [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  2: [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  3: [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
}

export const spawnOf = (type: PieceType): PieceSpawn => ({ type, x: type === 'O' ? 4 : 3, y: 0 })

export const createPiece = ({ type, x, y }: PieceSpawn): Piece => ({ type, shape: SHAPES[type], rotation: 0, x, y })

export const cellsOf = (piece: Piece): Position[] =>
  piece.shape.flatMap((row, dy) =>
    row.flatMap((filled, dx): Position[] => (filled ? [[piece.x + dx, piece.y + dy]] : [])),
  )

const emptyRows = (count: number): Board => Array.from({ length: count }, () => Array(WIDTH).fill(null))

export const emptyBoard = (): Board => emptyRows(HEIGHT)

const isFree = (board: Board, [x, y]: Position): boolean =>
  x >= 0 && x < WIDTH && y < HEIGHT && (y < 0 || board[y]?.[x] === null)

export const collides = (board: Board, piece: Piece): boolean => !cellsOf(piece).every(cell => isFree(board, cell))

const shifted = (piece: Piece, dx: number, dy: number): Piece => ({ ...piece, x: piece.x + dx, y: piece.y + dy })

export const move = (board: Board, piece: Piece, dx: number, dy: number): Piece => {
  const next = shifted(piece, dx, dy)
  return collides(board, next) ? piece : next
}

const turned = (piece: Piece): Piece => ({
  ...piece,
  shape: piece.shape.map((_, x) => piece.shape.map(row => row[x] === true).reverse()),
  rotation: ((piece.rotation + 1) % 4) as Rotation,
})

export const rotate = (board: Board, piece: Piece): Piece => {
  if (piece.type === 'O') return piece
  const kicks = (piece.type === 'I' ? I_KICKS : KICKS)[piece.rotation]
  return kicks.map(([dx, dy]) => shifted(turned(piece), dx, dy)).find(next => !collides(board, next)) ?? piece
}

export const landing = (board: Board, piece: Piece): Piece => {
  const next = move(board, piece, 0, 1)
  return next === piece ? piece : landing(board, next)
}

export const lock = (board: Board, piece: Piece): Board => {
  const filled = new Set(cellsOf(piece).map(([x, y]) => y * WIDTH + x))
  return board.map((row, y) => row.map((cell, x) => (filled.has(y * WIDTH + x) ? piece.type : cell)))
}

const isClearable = (row: Board[number]): boolean => row.every(cell => cell !== null && cell !== 'penalty' && cell !== 'banked')

export const clearedRows = (board: Board): number[] => board.flatMap((row, y) => (isClearable(row) ? [y] : []))

export const clearLines = (board: Board): { board: Board; cleared: number } => {
  const kept = board.filter(row => !isClearable(row))
  const cleared = board.length - kept.length
  return { board: [...emptyRows(cleared), ...kept], cleared }
}

export const addPenalty = (board: Board, rows: number): { board: Board; overflow: boolean } => {
  const count = Math.min(rows, HEIGHT)
  const penalty: Board = Array.from({ length: count }, () => Array<Cell>(WIDTH).fill('penalty'))
  return {
    board: [...board.slice(count), ...penalty],
    overflow: board.slice(0, count).some(row => row.some(cell => cell !== null)),
  }
}

export interface GameState {
  readonly board: Board
  readonly piece: Piece | null
  readonly pieces: readonly PieceSpawn[]
  readonly next: number
  readonly requested: number
  readonly penalty: number
  readonly status: 'playing' | 'lost'
  readonly mode: Mode
  readonly lines: number
  readonly score: number
  readonly stage: number
  readonly held: PieceType | null
  readonly holdUsed: boolean
  readonly meter: number
  readonly zoneLeft: number
}

export type Action =
  | { readonly type: 'left' | 'right' | 'rotate' | 'down' | 'hard' | 'tick' | 'hold' | 'zone' }
  | { readonly type: 'time'; readonly dt: number }
  | { readonly type: 'pieces'; readonly from: number; readonly list: readonly PieceSpawn[] }
  | { readonly type: 'penalty'; readonly rows: number }

export type GameEvent =
  | { readonly type: 'move' | 'rotate' | 'lost' | 'zoneStart' }
  | { readonly type: 'locked'; readonly board: Board; readonly cleared: number }
  | { readonly type: 'zoneEnd'; readonly board: Board; readonly cleared: number }
  | { readonly type: 'needPieces'; readonly from: number }

export interface StepResult {
  readonly state: GameState
  readonly events: readonly GameEvent[]
}

const LOW_QUEUE = 7

const idle = (state: GameState): StepResult => ({ state, events: [] })

const lost = (state: GameState): StepResult => ({
  state: { ...state, piece: null, status: 'lost' },
  events: [{ type: 'lost' }],
})

const spawnNext = (state: GameState): StepResult => {
  const spawn = state.pieces[state.next]
  if (spawn === undefined) return idle({ ...state, piece: null })
  const piece = createPiece(spawn)
  const spawned = { ...state, piece, next: state.next + 1 }
  if (!collides(state.board, piece)) return idle(spawned)
  if (state.zoneLeft === 0) return lost(spawned)
  const released = endZone(state)
  const retry = spawnNext(released.state)
  return { state: retry.state, events: [...released.events, ...retry.events] }
}

export const createGame = (pieces: readonly PieceSpawn[], mode: Mode = 'classic'): GameState =>
  spawnNext({
    board: emptyBoard(),
    piece: null,
    pieces,
    next: 0,
    requested: 0,
    penalty: 0,
    status: 'playing',
    mode,
    lines: 0,
    score: 0,
    stage: 0,
    held: null,
    holdUsed: false,
    meter: 0,
    zoneLeft: 0,
  }).state

export const STAGE_LINES = 10
export const LAST_STAGE = 2
export const ZONE_LINES = 8
export const ZONE_MS = 10000

const scored = (state: GameState, cleared: number): GameState => {
  if (state.mode !== 'zone' || cleared === 0) return state
  const lines = state.lines + cleared
  return {
    ...state,
    lines,
    meter: Math.min(1, state.meter + cleared / ZONE_LINES),
    score: state.score + 100 * cleared * cleared,
    stage: Math.min(LAST_STAGE, Math.floor(lines / STAGE_LINES)),
  }
}

const everyCell = (kind: Cell) => (row: Board[number]): boolean => row.every(cell => cell === kind)

const endZone = (state: GameState): StepResult => {
  const banked = everyCell('banked')
  const count = state.board.filter(banked).length
  const board = [...emptyRows(count), ...state.board.filter(row => !banked(row))]
  const released = { ...scored(state, count), board, meter: 0, zoneLeft: 0 }
  return { state: released, events: [{ type: 'zoneEnd', board, cleared: count }] }
}

const countdown = (state: GameState, dt: number): StepResult => {
  if (state.zoneLeft <= 0 || !Number.isFinite(dt) || dt <= 0) return idle(state)
  const left = state.zoneLeft - dt
  return left > 0 ? idle({ ...state, zoneLeft: left }) : endZone(state)
}

const bankRows = (board: Board): Board => {
  const full = new Set(clearedRows(board))
  const rest = board.filter((_, y) => !full.has(y))
  const [banked, penalty] = [rest.filter(everyCell('banked')), rest.filter(everyCell('penalty'))]
  const kept = rest.filter(row => !everyCell('banked')(row) && !everyCell('penalty')(row))
  const added = Array.from({ length: full.size }, () => Array<Cell>(WIDTH).fill('banked'))
  return [...kept, ...banked, ...added, ...penalty]
}

const bank = (state: GameState, piece: Piece): StepResult => {
  const board = bankRows(lock(state.board, piece))
  const result = spawnNext({ ...state, board, piece: null, holdUsed: false })
  return { state: result.state, events: [{ type: 'locked', board, cleared: 0 }, ...result.events] }
}

const settle = (state: GameState, piece: Piece): StepResult => {
  if (state.zoneLeft > 0) return bank(state, piece)
  if (cellsOf(piece).some(([, y]) => y < 0)) return lost(state)
  const { board: cleared, cleared: lines } = clearLines(lock(state.board, piece))
  const { board, overflow } = addPenalty(cleared, state.penalty)
  const settled = { ...scored(state, lines), board, piece: null, penalty: 0, holdUsed: false }
  const result = overflow ? lost(settled) : spawnNext(settled)
  return { state: result.state, events: [{ type: 'locked', board, cleared: lines }, ...result.events] }
}

const moved = (state: GameState, next: Piece, type: 'move' | 'rotate'): StepResult =>
  next === state.piece ? idle(state) : { state: { ...state, piece: next }, events: [{ type }] }

const hold = (state: GameState, piece: Piece): StepResult => {
  if (state.mode !== 'zone' || state.holdUsed) return idle(state)
  const stored = { ...state, held: piece.type, holdUsed: true }
  if (state.held === null) return spawnNext({ ...stored, piece: null })
  const swapped = createPiece(spawnOf(state.held))
  const placed = { ...stored, piece: swapped }
  return collides(state.board, swapped) ? lost(placed) : idle(placed)
}

const receive = (state: GameState, { from, list }: Extract<Action, { type: 'pieces' }>): StepResult => {
  if (from !== state.pieces.length) return idle(state)
  const filled = { ...state, pieces: [...state.pieces, ...list] }
  return state.piece === null ? spawnNext(filled) : idle(filled)
}

const apply = (state: GameState, action: Action): StepResult => {
  if (state.status === 'lost') return idle(state)
  if (action.type === 'pieces') return receive(state, action)
  if (action.type === 'time') return countdown(state, action.dt)
  if (action.type === 'penalty') {
    const rows = Number.isInteger(action.rows) && action.rows > 0 ? action.rows : 0
    return idle({ ...state, penalty: state.penalty + rows })
  }
  const { board, piece } = state
  if (piece === null) return idle(state)
  switch (action.type) {
    case 'left':
      return moved(state, move(board, piece, -1, 0), 'move')
    case 'right':
      return moved(state, move(board, piece, 1, 0), 'move')
    case 'down': {
      const lower = move(board, piece, 0, 1)
      return lower === piece && state.zoneLeft > 0 ? settle(state, piece) : moved(state, lower, 'move')
    }
    case 'rotate':
      return moved(state, rotate(board, piece), 'rotate')
    case 'hard':
      return settle(state, landing(board, piece))
    case 'hold':
      return hold(state, piece)
    case 'zone':
      return state.mode === 'zone' && state.meter >= 1 && state.zoneLeft === 0
        ? { state: { ...state, zoneLeft: ZONE_MS }, events: [{ type: 'zoneStart' }] }
        : idle(state)
    case 'tick': {
      if (state.zoneLeft > 0) return idle(state)
      const lower = move(board, piece, 0, 1)
      return lower === piece ? settle(state, piece) : idle({ ...state, piece: lower })
    }
  }
}

export const step = (state: GameState, action: Action): StepResult => {
  const { state: next, events } = apply(state, action)
  const total = next.pieces.length
  if (total - next.next >= LOW_QUEUE || next.requested === total) return { state: next, events }
  return { state: { ...next, requested: total }, events: [...events, { type: 'needPieces', from: total }] }
}
