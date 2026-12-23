import { WIDTH, columnHeights } from '../shared/board.ts'
import type { Board } from '../shared/protocol.ts'

const MAX_LOCKS_PER_SECOND = 25
const PIECES_AHEAD = 28

export class Player {
  readonly id: string
  readonly name: string
  alive = true
  heights: number[] = Array(WIDTH).fill(0)
  locks = 0
  lines = 0
  served = 0
  private stamps: number[] = []

  constructor(id: string, name: string) {
    this.id = id
    this.name = name
  }

  reset(): void {
    this.alive = true
    this.heights = Array(WIDTH).fill(0)
    this.locks = 0
    this.lines = 0
    this.served = 0
    this.stamps = []
  }

  accept(board: Board, cleared: number, now: number): boolean {
    this.stamps = this.stamps.filter(stamp => now - stamp < 1000)
    const withinBudget = 10 * (this.lines + cleared) <= 4 * (this.locks + 1)
    if (this.stamps.length >= MAX_LOCKS_PER_SECOND || !withinBudget) return false
    this.stamps.push(now)
    this.locks += 1
    this.lines += cleared
    this.heights = columnHeights(board)
    return true
  }

  allowance(): number {
    return Math.max(0, this.locks + PIECES_AHEAD - this.served)
  }
}
