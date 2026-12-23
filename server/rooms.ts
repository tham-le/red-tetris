import type { Server } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents } from '../shared/protocol.ts'
import { Game } from './game.ts'
import { parseJoin } from './validate.ts'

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

    socket.on('disconnect', () => {
      if (game === undefined) return
      const was = game.status
      game.leave(socket.id)
      if (game.isEmpty) games.delete(game.room)
      else announce(game, was)
    })
  })
}
