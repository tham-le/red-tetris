import type { Board, Mode, PieceSpawn, RoomState } from '../shared/protocol.ts'
import { PieceSequence } from './piece.ts'
import { Player } from './player.ts'

export const MAX_PLAYERS = 8
export const START_PIECES = 14

export interface LockResult {
  readonly name: string
  readonly heights: number[]
  readonly rows: number
  readonly victims: string[]
}

export type Refusal = { readonly ok: false; readonly reason: string }

const refuse = (reason: string): Refusal => ({ ok: false, reason })

export class Game {
  readonly room: string
  status: RoomState['status'] = 'lobby'
  mode: Mode = 'classic'
  winner: string | null = null
  private readonly players = new Map<string, Player>()
  private readonly random: () => number
  private sequence: PieceSequence
  private roundSize = 0

  constructor(room: string, random: () => number = Math.random) {
    this.room = room
    this.random = random
    this.sequence = new PieceSequence(random)
  }

  get isEmpty(): boolean {
    return this.players.size === 0
  }

  get hostId(): string | undefined {
    return this.players.keys().next().value
  }

  state(): RoomState {
    const players = [...this.players.values()]
    const names = players.map(player => player.name)
    const out = this.status === 'lobby' ? [] : players.filter(player => !player.alive).map(player => player.name)
    return { players: names, host: names[0] ?? '', out, status: this.status }
  }

  join(id: string, name: string): { readonly ok: true } | Refusal {
    if (this.status === 'playing') return refuse('A game is running in this room')
    if (this.players.size >= MAX_PLAYERS) return refuse('The room is full')
    const taken = [...this.players.values()].some(player => player.name.toLowerCase() === name.toLowerCase())
    if (taken) return refuse('This name is already taken in the room')
    this.players.set(id, new Player(id, name))
    return { ok: true }
  }

  leave(id: string): void {
    this.lost(id)
    this.players.delete(id)
  }

  start(id: string, mode: Mode): { readonly ok: true; readonly pieces: PieceSpawn[] } | Refusal {
    if (id !== this.hostId) return refuse('Only the host can start the game')
    if (this.status === 'playing') return refuse('A game is already running')
    this.sequence = new PieceSequence(this.random)
    for (const player of this.players.values()) {
      player.reset()
      player.served = START_PIECES
    }
    this.mode = mode
    this.winner = null
    this.roundSize = this.players.size
    this.status = 'playing'
    return { ok: true, pieces: this.sequence.slice(0, START_PIECES) }
  }

  locked(id: string, board: Board, cleared: number, now: number): LockResult | null {
    const player = this.players.get(id)
    if (this.status !== 'playing' || !player?.alive || !player.accept(board, cleared, now)) return null
    const rows = Math.max(0, cleared - 1)
    const others = [...this.players.values()].filter(other => other.alive && other.id !== id)
    return { name: player.name, heights: player.heights, rows, victims: rows > 0 ? others.map(other => other.id) : [] }
  }

  zoneEnded(id: string, board: Board, cleared: number, now: number): LockResult | null {
    return this.mode === 'zone' ? this.locked(id, board, cleared, now) : null
  }

  more(id: string, from: number): PieceSpawn[] | null {
    const player = this.players.get(id)
    if (this.status !== 'playing' || !player?.alive || from !== player.served) return null
    const count = Math.min(START_PIECES, player.allowance())
    if (count === 0) return null
    player.served += count
    return this.sequence.slice(from, from + count)
  }

  lost(id: string): void {
    const player = this.players.get(id)
    if (this.status !== 'playing' || !player?.alive) return
    player.alive = false
    const alive = [...this.players.values()].filter(other => other.alive)
    if (alive.length > (this.roundSize > 1 ? 1 : 0)) return
    this.status = 'over'
    this.winner = alive[0]?.name ?? null
  }
}
