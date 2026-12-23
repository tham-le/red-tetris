import { WIDTH } from '../../shared/board.ts'
import { cellsOf, landing, type GameState, type Position } from './engine.ts'

const indexOf = ([x, y]: Position): number => y * WIDTH + x

const SIDES: readonly (readonly [string, number, number])[] = [
  ['gt', 0, -1],
  ['gb', 0, 1],
  ['gl', -1, 0],
  ['gr', 1, 0],
]

const ghostClass = ([x, y]: Position, ghost: ReadonlySet<string>): string =>
  ['ghost', ...SIDES.filter(([, dx, dy]) => !ghost.has(`${x + dx},${y + dy}`)).map(([side]) => side)].join(' ')

export const fieldClasses = ({ board, piece }: GameState): string[] => {
  const marks = new Map<number, string>()
  if (piece !== null) {
    const shadow = cellsOf(landing(board, piece))
    const keys = new Set(shadow.map(([x, y]) => `${x},${y}`))
    for (const cell of shadow) marks.set(indexOf(cell), ghostClass(cell, keys))
    for (const cell of cellsOf(piece)) marks.set(indexOf(cell), piece.type)
  }
  return board.flat().map((cell, index) => marks.get(index) ?? cell ?? '')
}
