export type Mode = 'classic' | 'zone'
export type PieceType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L'
export type Cell = PieceType | 'penalty' | 'banked' | null
export type Board = Cell[][]

export interface PieceSpawn {
  type: PieceType
  x: number
  y: number
}

export interface RoomState {
  players: string[]
  host: string
  out: string[]
  status: 'lobby' | 'playing' | 'over'
}

export interface ClientToServerEvents {
  join: (payload: { room: string; name: string }) => void
  start: (payload: { mode: Mode }) => void
  locked: (payload: { board: Board; cleared: number }) => void
  'zone:end': (payload: { board: Board; cleared: number }) => void
  'pieces:more': (payload: { from: number }) => void
  lost: () => void
}

export interface ServerToClientEvents {
  room: (payload: RoomState) => void
  'join:error': (payload: { reason: string }) => void
  'game:start': (payload: { mode: Mode; pieces: PieceSpawn[] }) => void
  pieces: (payload: { from: number; list: PieceSpawn[] }) => void
  spectrum: (payload: { player: string; heights: number[] }) => void
  penalty: (payload: { rows: number }) => void
  'game:over': (payload: { winner: string | null }) => void
}
