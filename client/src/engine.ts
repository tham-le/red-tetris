import type { Board, Cell, PieceSpawn, PieceType } from '../../shared/protocol.ts'

export const WIDTH = 10
export const HEIGHT = 20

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
