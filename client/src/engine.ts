import type { PieceSpawn, PieceType } from '../../shared/protocol.ts'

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
