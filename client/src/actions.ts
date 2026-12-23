import type { Mode, PieceSpawn } from '../../shared/protocol.ts'
import { createGame, step, type Action } from './engine.ts'
import { connectionChanged, gameChanged, gameStarted, roomLeft, type AppThunk } from './store.ts'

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

export const beginGame =
  (pieces: readonly PieceSpawn[]): AppThunk =>
  dispatch => {
    dispatch(gameStarted(createGame(pieces)))
  }

export const play =
  (action: Action): AppThunk =>
  (dispatch, getState, { socket }) => {
    const current = getState().game.state
    if (current === null) return
    const { state, events } = step(current, action)
    if (state !== current) dispatch(gameChanged(state))
    for (const event of events) {
      if (event.type === 'locked') socket.emit('locked', { board: event.board, cleared: event.cleared })
      else if (event.type === 'needPieces') socket.emit('pieces:more', { from: event.from })
      else if (event.type === 'lost') socket.emit('lost')
    }
  }
