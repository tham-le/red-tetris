import { columnHeights } from '../../shared/board.ts'
import type { Mode, PieceSpawn } from '../../shared/protocol.ts'
import { burstsFor } from './effects.ts'
import { createGame, step, type Action } from './engine.ts'
import {
  burstsAdded,
  burstsEnded,
  connectionChanged,
  gameChanged,
  gameStarted,
  muteChanged,
  roomLeft,
  type AppThunk,
  type Burst,
} from './store.ts'

export const BURST_MS = 1700
const RELEASE_BURST = { row: 16, count: 220, wide: 60 }

export const joinRoom =
  (room: string, name: string): AppThunk<() => void> =>
  (dispatch, _, { socket, sound }) => {
    const join = () => socket.emit('join', { room, name })
    socket.on('connect', join)
    dispatch(connectionChanged('connecting'))
    socket.connect()
    if (socket.connected) join()
    return () => {
      socket.off('connect', join)
      socket.disconnect()
      sound.stop()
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
  (dispatch, _, { sound }) => {
    dispatch(gameStarted(createGame(pieces, mode)))
    sound.height(0)
    sound.zone(false)
    sound.stage(0)
    sound.start()
  }

export const endRound =
  (): AppThunk =>
  (_, __, { sound }) => {
    sound.stop()
  }

export const toggleMute =
  (): AppThunk =>
  (dispatch, getState, { sound }) => {
    const muted = !getState().sound.muted
    sound.setMuted(muted)
    dispatch(muteChanged(muted))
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
  (dispatch, getState, { socket, sound }) => {
    const current = getState().game.state
    if (current === null) return
    const { state, events } = step(current, action)
    if (state !== current) {
      dispatch(gameChanged(state))
      sound.height(Math.max(...columnHeights(state.board)))
      sound.zone(state.zoneLeft > 0)
      sound.stage(state.stage)
    }
    for (const event of events) {
      switch (event.type) {
        case 'move':
        case 'rotate':
          sound.effect(event.type)
          break
        case 'locked':
          socket.emit('locked', { board: event.board, cleared: event.cleared })
          sound.effect(event.cleared > 0 ? 'clear' : 'lock', event.cleared)
          dispatch(showBursts(burstsFor(current, action)))
          break
        case 'zoneEnd':
          sound.effect('zoneEnd')
          socket.emit('zone:end', { board: event.board, cleared: event.cleared })
          dispatch(showBursts([RELEASE_BURST]))
          break
        case 'needPieces':
          socket.emit('pieces:more', { from: event.from })
          break
        case 'lost':
          sound.effect('lost')
          socket.emit('lost')
          break
        case 'zoneStart':
          sound.effect('zoneStart')
          break
      }
    }
  }
