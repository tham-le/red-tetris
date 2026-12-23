import { WIDTH } from '../../shared/board.ts'
import { cellsOf, landing, type GameState, type Position } from './engine.ts'

const indexOf = ([x, y]: Position): number => y * WIDTH + x

export const fieldClasses = ({ board, piece }: GameState): string[] => {
  const marks = new Map<number, string>()
  if (piece !== null) {
    for (const cell of cellsOf(landing(board, piece))) marks.set(indexOf(cell), 'ghost')
    for (const cell of cellsOf(piece)) marks.set(indexOf(cell), piece.type)
  }
  return board.flat().map((cell, index) => marks.get(index) ?? cell ?? '')
}
