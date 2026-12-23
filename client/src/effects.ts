import { cellsOf, clearedRows, landing, lock, type Action, type GameState } from './engine.ts'
import type { Burst } from './store.ts'

export const burstsFor = ({ board, piece }: GameState, action: Action): Omit<Burst, 'id'>[] => {
  if (piece === null) return []
  const resting = action.type === 'hard' ? landing(board, piece) : piece
  const rows = clearedRows(lock(board, resting))
  if (rows.length > 0) return rows.map(row => ({ row, count: 60, wide: 28 }))
  return [{ row: Math.max(...cellsOf(resting).map(([, y]) => y)), count: 14, wide: 9 }]
}
