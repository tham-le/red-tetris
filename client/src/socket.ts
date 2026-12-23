import type { Socket } from 'socket.io-client'
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/protocol.ts'
import { connectionChanged, type Store } from './store.ts'

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>

export const bindSocket = (socket: Pick<GameSocket, 'on'>, store: Store): void => {
  socket.on('connect', () => store.dispatch(connectionChanged('online')))
  socket.on('disconnect', () => store.dispatch(connectionChanged('offline')))
  socket.on('connect_error', () => store.dispatch(connectionChanged('offline')))
}
