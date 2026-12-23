import type { RoomState } from '../shared/protocol.ts'
import { Player } from './player.ts'

export const MAX_PLAYERS = 8

export type Refusal = { readonly ok: false; readonly reason: string }

const refuse = (reason: string): Refusal => ({ ok: false, reason })

export class Game {
  readonly room: string
  status: RoomState['status'] = 'lobby'
  private readonly players = new Map<string, Player>()

  constructor(room: string) {
    this.room = room
  }

  get isEmpty(): boolean {
    return this.players.size === 0
  }

  get hostId(): string | undefined {
    return this.players.keys().next().value
  }

  state(): RoomState {
    const names = [...this.players.values()].map(player => player.name)
    return { players: names, host: names[0] ?? '', status: this.status }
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
    this.players.delete(id)
  }
}
