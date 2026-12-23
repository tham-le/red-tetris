import type { Mode } from '../../shared/protocol.ts'
import { connectionChanged, roomLeft, type AppThunk } from './store.ts'

export const joinRoom =
  (room: string, name: string): AppThunk<() => void> =>
  (dispatch, _, { socket }) => {
    const join = () => socket.emit('join', { room, name })
    socket.on('connect', join)
    dispatch(connectionChanged('connecting'))
    socket.connect()
    if (socket.connected) join()
    return () => {
      socket.off('connect', join)
      socket.disconnect()
      dispatch(roomLeft())
    }
  }

export const startGame =
  (mode: Mode): AppThunk =>
  (_, __, { socket }) => {
    socket.emit('start', { mode })
  }
