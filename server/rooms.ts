import type { Server } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents } from '../shared/protocol.ts'
import { Game, type LockResult } from './game.ts'
import { parseJoin, parseLocked, parseMore, parseStart, parseZoneEnd } from './validate.ts'

export type GameServer = Server<ClientToServerEvents, ServerToClientEvents>

export const attachRooms = (io: GameServer): void => {
  const games = new Map<string, Game>()

  const announce = (game: Game, was: Game['status']): void => {
    io.to(game.room).emit('room', game.state())
    if (was === 'playing' && game.status === 'over') io.to(game.room).emit('game:over', { winner: game.winner })
  }

  io.on('connection', socket => {
    let game: Game | undefined

    socket.on('join', payload => {
      const parsed = parseJoin(payload)
      if (game !== undefined) return void socket.emit('join:error', { reason: 'You are already in a room' })
      if (parsed === null) return void socket.emit('join:error', { reason: 'Room and player names need 1 to 20 letters or digits' })
      const key = parsed.room.toLowerCase()
      const target = games.get(key) ?? new Game(key)
      const result = target.join(socket.id, parsed.name)
      if (!result.ok) return void socket.emit('join:error', { reason: result.reason })
      games.set(key, target)
      game = target
      void socket.join(key)
      announce(target, target.status)
    })

    socket.on('start', payload => {
      const parsed = parseStart(payload)
      if (game === undefined || parsed === null) return
      const result = game.start(socket.id, parsed.mode)
      if (!result.ok) return
      announce(game, 'lobby')
      io.to(game.room).emit('game:start', { mode: parsed.mode, pieces: result.pieces })
    })

    const relay = (result: LockResult | null, room: string) => {
      if (result === null) return
      socket.to(room).emit('spectrum', { player: result.name, heights: result.heights })
      for (const id of result.victims) io.to(id).emit('penalty', { rows: result.rows })
    }

    socket.on('locked', payload => {
      const parsed = parseLocked(payload)
      if (game === undefined || parsed === null) return
      relay(game.locked(socket.id, parsed.board, parsed.cleared, Date.now()), game.room)
    })

    socket.on('zone:end', payload => {
      const parsed = parseZoneEnd(payload)
      if (game === undefined || parsed === null) return
      relay(game.zoneEnded(socket.id, parsed.board, parsed.cleared, Date.now()), game.room)
    })

    socket.on('pieces:more', payload => {
      const parsed = parseMore(payload)
      if (game === undefined || parsed === null) return
      const list = game.more(socket.id, parsed.from)
      if (list !== null) socket.emit('pieces', { from: parsed.from, list })
    })

    socket.on('lost', () => {
      if (game === undefined) return
      const was = game.status
      game.lost(socket.id)
      announce(game, was)
    })

    socket.on('disconnect', () => {
      if (game === undefined) return
      const was = game.status
      game.leave(socket.id)
      if (game.isEmpty) games.delete(game.room)
      else announce(game, was)
    })
  })
}
