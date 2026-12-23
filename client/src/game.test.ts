import { describe, expect, test, vi } from 'vitest'
import type { PieceSpawn, PieceType } from '../../shared/protocol.ts'
import { BURST_MS, beginGame, play, toggleMute } from './actions.ts'
import { bindSocket } from './socket.ts'
import { createPiece, type GameState } from './engine.ts'
import { createStore, gameChanged, roomLeft } from './store.ts'
import { asGameSocket, fakeSocket, fakeSound } from './testing.ts'

const spawns = (...types: PieceType[]): PieceSpawn[] => types.map(type => ({ type, x: type === 'O' ? 4 : 3, y: 0 }))
const plenty = (...types: PieceType[]) => spawns(...types, ...Array<PieceType>(8).fill('O'))

const setup = () => {
  const socket = fakeSocket()
  const store = createStore(asGameSocket(socket))
  bindSocket(asGameSocket(socket), store)
  return { socket, store }
}

describe('play', () => {
  test('does nothing before a game has started', () => {
    const { store, socket } = setup()
    store.dispatch(play({ type: 'left' }))
    expect(store.getState().game.state).toBeNull()
    expect(socket.sent).toEqual([])
  })

  test('runs the engine and keeps the new state in the store', () => {
    const { store } = setup()
    store.dispatch(beginGame(plenty('T')))
    expect(store.getState().game.state?.piece).toMatchObject({ type: 'T', x: 3 })
    store.dispatch(play({ type: 'left' }))
    expect(store.getState().game.state?.piece).toMatchObject({ x: 2 })
  })

  test('keeps the same state for a move that does nothing', () => {
    const { store } = setup()
    store.dispatch(beginGame(plenty('O')))
    for (let i = 0; i < 6; i++) store.dispatch(play({ type: 'left' }))
    const atWall = store.getState().game.state
    store.dispatch(play({ type: 'left' }))
    expect(store.getState().game.state).toBe(atWall)
  })

  test('tells the server about a lock', () => {
    const { store, socket } = setup()
    store.dispatch(beginGame(plenty('O')))
    store.dispatch(play({ type: 'hard' }))
    const [name, payload] = socket.sent[0] as [string, { board: unknown[][]; cleared: number }]
    expect(name).toBe('locked')
    expect(payload.cleared).toBe(0)
    expect(payload.board[19]?.[4]).toBe('O')
  })

  test('asks for more pieces and reports a loss', () => {
    const { store, socket } = setup()
    store.dispatch(beginGame(spawns('O')))
    store.dispatch(play({ type: 'hard' }))
    expect(socket.sent.map(([name]) => name)).toEqual(['locked', 'pieces:more'])
    expect(socket.sent[1]).toEqual(['pieces:more', { from: 1 }])
    store.dispatch(beginGame(plenty(...Array<PieceType>(6).fill('O'))))
    for (let i = 0; i < 11; i++) store.dispatch(play({ type: 'hard' }))
    expect(socket.sent.at(-1)).toEqual(['lost', undefined])
  })
})

describe('messages from the server', () => {
  test('game:start begins a game with the pieces', () => {
    const { store, socket } = setup()
    socket.receive('game:start', { mode: 'classic', pieces: plenty('J') })
    expect(store.getState().game.state?.piece).toMatchObject({ type: 'J' })
  })

  test('pieces extend the list and penalty queues rows', () => {
    const { store, socket } = setup()
    socket.receive('game:start', { mode: 'classic', pieces: spawns('O') })
    socket.receive('penalty', { rows: 2 })
    expect(store.getState().game.state?.penalty).toBe(2)
    store.dispatch(play({ type: 'hard' }))
    socket.receive('pieces', { from: 1, list: spawns('T') })
    expect(store.getState().game.state?.piece).toMatchObject({ type: 'T' })
  })

  test('leaving the room drops the game', () => {
    const { store, socket } = setup()
    socket.receive('game:start', { mode: 'classic', pieces: plenty('J') })
    store.dispatch(roomLeft())
    expect(store.getState().game.state).toBeNull()
  })
})

describe('bursts', () => {
  test('a lock adds a burst that goes away after a while', () => {
    vi.useFakeTimers()
    const { store } = setup()
    store.dispatch(beginGame(plenty('O')))
    store.dispatch(play({ type: 'hard' }))
    expect(store.getState().effects.bursts).toEqual([{ id: 0, row: 19, count: 14, wide: 9 }])
    vi.advanceTimersByTime(BURST_MS)
    expect(store.getState().effects.bursts).toEqual([])
    vi.useRealTimers()
  })

  test('ids keep counting and only the burst that is over goes away', () => {
    vi.useFakeTimers()
    const { store } = setup()
    store.dispatch(beginGame(plenty('O', 'O')))
    store.dispatch(play({ type: 'hard' }))
    vi.advanceTimersByTime(BURST_MS - 100)
    store.dispatch(play({ type: 'hard' }))
    vi.advanceTimersByTime(100)
    expect(store.getState().effects.bursts.map(burst => burst.id)).toEqual([1])
    vi.useRealTimers()
  })

  test('leaving the room clears the bursts', () => {
    vi.useFakeTimers()
    const { store } = setup()
    store.dispatch(beginGame(plenty('O')))
    store.dispatch(play({ type: 'hard' }))
    store.dispatch(roomLeft())
    expect(store.getState().effects.bursts).toEqual([])
    vi.useRealTimers()
  })
})

describe('sound', () => {
  const withSound = (muted = false) => {
    const socket = fakeSocket()
    const sound = fakeSound(muted)
    const store = createStore(asGameSocket(socket), sound)
    bindSocket(asGameSocket(socket), store)
    return { socket, sound, store }
  }

  test('the music starts with the round and stops when it is over', () => {
    const { socket, sound } = withSound()
    socket.receive('game:start', { mode: 'classic', pieces: plenty('J') })
    expect(sound.calls).toEqual(['height 0', 'zone false', 'stage 0', 'start'])
    socket.receive('game:over', { winner: null })
    expect(sound.calls.at(-1)).toBe('stop')
  })

  test('the filter follows the tallest column after every change', () => {
    const { store, sound } = withSound()
    store.dispatch(beginGame(plenty('O', 'O')))
    store.dispatch(play({ type: 'hard' }))
    store.dispatch(play({ type: 'left' }))
    expect(sound.calls.filter(call => call.startsWith('height'))).toEqual(['height 0', 'height 2', 'height 2'])
  })

  test('keys and locks make their sounds', () => {
    const { store, sound } = withSound()
    store.dispatch(beginGame(plenty('T', 'O')))
    store.dispatch(play({ type: 'left' }))
    store.dispatch(play({ type: 'rotate' }))
    store.dispatch(play({ type: 'hard' }))
    expect(sound.calls.filter(call => call.startsWith('effect'))).toEqual(['effect move', 'effect rotate', 'effect lock'])
  })

  test('a clear is told how many lines', () => {
    const { store, sound } = withSound()
    store.dispatch(beginGame(plenty('O', 'O')))
    const state = store.getState().game.state as GameState
    const board = state.board.map((row, y) => (y >= 18 ? row.map((_, x) => (x < 8 ? ('I' as const) : null)) : row))
    store.dispatch(gameChanged({ ...state, board, piece: createPiece({ type: 'O', x: 8, y: 0 }) }))
    store.dispatch(play({ type: 'hard' }))
    expect(sound.calls.filter(call => call.startsWith('effect'))).toEqual(['effect clear 2'])
  })

  test('a lost game makes its sound', () => {
    const { store, sound } = withSound()
    store.dispatch(beginGame(plenty(...Array<PieceType>(6).fill('O'))))
    for (let i = 0; i < 11; i++) store.dispatch(play({ type: 'hard' }))
    expect(sound.calls).toContain('effect lost')
  })

  const zoneGame = () => {
    const made = withSound()
    made.store.dispatch(beginGame(plenty('O', 'O'), 'zone'))
    const state = made.store.getState().game.state as GameState
    return { ...made, state }
  }

  test('the Zone muffles the music and ends with its release sound', () => {
    const { store, sound, state } = zoneGame()
    store.dispatch(gameChanged({ ...state, meter: 1 }))
    store.dispatch(play({ type: 'zone' }))
    store.dispatch(play({ type: 'time', dt: 10000 }))
    expect(sound.calls.filter(call => call.startsWith('zone') || call.startsWith('effect'))).toEqual([
      'zone false',
      'zone true',
      'effect zoneStart',
      'zone false',
      'effect zoneEnd',
    ])
  })

  test('the stage follows the lines cleared in Zone mode', () => {
    const { store, sound, state } = zoneGame()
    const board = state.board.map((row, y) => (y >= 18 ? row.map((_, x) => (x < 8 ? ('I' as const) : null)) : row))
    store.dispatch(gameChanged({ ...state, lines: 9, board, piece: createPiece({ type: 'O', x: 8, y: 0 }) }))
    store.dispatch(play({ type: 'hard' }))
    expect(sound.calls.filter(call => call.startsWith('stage'))).toEqual(['stage 0', 'stage 1'])
  })

  test('toggleMute flips the sound and the store', () => {
    const { sound, store } = withSound()
    store.dispatch(toggleMute())
    expect([store.getState().sound.muted, sound.isMuted()]).toEqual([true, true])
    store.dispatch(toggleMute())
    expect([store.getState().sound.muted, sound.isMuted()]).toEqual([false, false])
  })

  test('the store starts with the saved choice', () => {
    expect(withSound(true).store.getState().sound.muted).toBe(true)
  })
})
