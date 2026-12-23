import { HEIGHT, WIDTH } from '../shared/board.ts'
import { isName } from '../shared/names.ts'
import type { Board, Mode } from '../shared/protocol.ts'

const CELLS = new Set<unknown>(['I', 'O', 'T', 'S', 'Z', 'J', 'L', 'penalty', 'banked', null])
const MODES = new Set<unknown>(['classic', 'zone'])
const MAX_LINES_PER_LOCK = 4

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isCount = (value: unknown, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max

export const parseName = (value: unknown): string | null => {
  const name = typeof value === 'string' ? value.trim() : ''
  return isName(name) ? name : null
}

const isBoard = (value: unknown): value is Board =>
  Array.isArray(value) &&
  value.length === HEIGHT &&
  value.every(row => Array.isArray(row) && row.length === WIDTH && row.every(cell => CELLS.has(cell)))

export const parseJoin = (payload: unknown): { room: string; name: string } | null => {
  if (!isRecord(payload)) return null
  const room = parseName(payload.room)
  const name = parseName(payload.name)
  return room !== null && name !== null ? { room, name } : null
}

export const parseStart = (payload: unknown): { mode: Mode } | null =>
  isRecord(payload) && MODES.has(payload.mode) ? { mode: payload.mode as Mode } : null

const parseBoardAndCount = (payload: unknown, max: number): { board: Board; cleared: number } | null =>
  isRecord(payload) && isBoard(payload.board) && isCount(payload.cleared, max)
    ? { board: payload.board, cleared: payload.cleared }
    : null

export const parseLocked = (payload: unknown) => parseBoardAndCount(payload, MAX_LINES_PER_LOCK)

export const parseZoneEnd = (payload: unknown) => parseBoardAndCount(payload, HEIGHT)

export const parseMore = (payload: unknown): { from: number } | null =>
  isRecord(payload) && isCount(payload.from, 100_000) ? { from: payload.from } : null
