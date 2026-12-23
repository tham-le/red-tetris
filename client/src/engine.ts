import type { Board, PieceSpawn, PieceType } from '../../shared/protocol.ts'

export const WIDTH = 10
export const HEIGHT = 20

export type Shape = readonly (readonly boolean[])[]
export type Position = readonly [x: number, y: number]

export interface Piece {
  readonly type: PieceType
  readonly shape: Shape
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

export const createPiece = ({ type, x, y }: PieceSpawn): Piece => ({ type, shape: SHAPES[type], x, y })

export const cellsOf = (piece: Piece): Position[] =>
  piece.shape.flatMap((row, dy) =>
    row.flatMap((filled, dx): Position[] => (filled ? [[piece.x + dx, piece.y + dy]] : [])),
  )

export const emptyBoard = (): Board => Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(null))

const isFree = (board: Board, [x, y]: Position): boolean =>
  x >= 0 && x < WIDTH && y < HEIGHT && (y < 0 || board[y]?.[x] === null)

export const collides = (board: Board, piece: Piece): boolean => !cellsOf(piece).every(cell => isFree(board, cell))

const shifted = (piece: Piece, dx: number, dy: number): Piece => ({ ...piece, x: piece.x + dx, y: piece.y + dy })

export const move = (board: Board, piece: Piece, dx: number, dy: number): Piece => {
  const next = shifted(piece, dx, dy)
  return collides(board, next) ? piece : next
}
