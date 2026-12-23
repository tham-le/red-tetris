import type { Mode, PieceSpawn } from '../../shared/protocol.ts'
import { burstsFor } from './effects.ts'
import { createGame, step, type Action } from './engine.ts'
import { burstsAdded, burstsEnded, type Burst, connectionChanged, gameChanged, gameStarted, roomLeft, type AppThunk } from './store.ts'

export const BURST_MS = 1700
const RELEASE_BURST = { row: 16, count: 220, wide: 60 }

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
  (pieces: readonly PieceSpawn[], mode: Mode = 'classic'): AppThunk =>
  dispatch => {
    dispatch(gameStarted(createGame(pieces, mode)))
  }

const showBursts =
  (bursts: Omit<Burst, 'id'>[]): AppThunk =>
  (dispatch, getState) => {
    const first = getState().effects.nextId
    dispatch(burstsAdded(bursts))
    const ids = bursts.map((_, index) => first + index)
    setTimeout(() => dispatch(burstsEnded(ids)), BURST_MS)
  }

export const play =
  (action: Action): AppThunk =>
  (dispatch, getState, { socket }) => {
    const current = getState().game.state
    if (current === null) return
    const { state, events } = step(current, action)
    if (state !== current) dispatch(gameChanged(state))
    for (const event of events) {
      if (event.type === 'locked') {
        socket.emit('locked', { board: event.board, cleared: event.cleared })
        dispatch(showBursts(burstsFor(current, action)))
      } else if (event.type === 'zoneEnd') {
        socket.emit('zone:end', { board: event.board, cleared: event.cleared })
        dispatch(showBursts([RELEASE_BURST]))
      } else if (event.type === 'needPieces') socket.emit('pieces:more', { from: event.from })
      else if (event.type === 'lost') socket.emit('lost')
    }
  }
