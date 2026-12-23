import type { Socket } from 'socket.io-client'
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/protocol.ts'
import { beginGame, endRound, play } from './actions.ts'
import { connectionChanged, gameOver, joinFailed, roomUpdated, spectrumChanged, type Store } from './store.ts'

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>

export const bindSocket = (socket: Pick<GameSocket, 'on'>, store: Store): void => {
  socket.on('connect', () => store.dispatch(connectionChanged('online')))
  socket.on('disconnect', () => store.dispatch(connectionChanged('offline')))
  socket.on('connect_error', () => store.dispatch(connectionChanged('offline')))
  socket.on('room', state => store.dispatch(roomUpdated(state)))
  socket.on('join:error', ({ reason }) => store.dispatch(joinFailed(reason)))
  socket.on('game:over', ({ winner }) => {
    store.dispatch(gameOver(winner))
    store.dispatch(endRound())
  })
  socket.on('spectrum', spectrum => store.dispatch(spectrumChanged(spectrum)))
  socket.on('game:start', ({ mode, pieces }) => store.dispatch(beginGame(pieces, mode)))
  socket.on('pieces', ({ from, list }) => store.dispatch(play({ type: 'pieces', from, list })))
  socket.on('penalty', ({ rows }) => store.dispatch(play({ type: 'penalty', rows })))
}
