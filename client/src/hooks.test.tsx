import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { Mode } from '../../shared/protocol.ts'
import { beginGame } from './actions.ts'
import { Game } from './components/Game.tsx'
import { TICK_MS, tickMs } from './hooks.ts'
import { createStore } from './store.ts'
import { asGameSocket, fakeSocket } from './testing.ts'

const mount = (type: 'T' | 'O' = 'T', mode: Mode = 'classic') => {
  const socket = fakeSocket()
  const store = createStore(asGameSocket(socket))
  const pieces = [{ type, x: type === 'O' ? 4 : 3, y: 0 }, ...Array.from({ length: 9 }, () => ({ type: 'O' as const, x: 4, y: 0 }))]
  store.dispatch(beginGame(pieces, mode))
  const view = render(
    <Provider store={store}>
      <Game me="tham" />
    </Provider>,
  )
  const piece = () => store.getState().game.state?.piece
  return { socket, store, piece, ...view }
}

const press = (key: string, init: KeyboardEventInit = {}) => act(() => void fireEvent.keyDown(window, { key, ...init }))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('keys', () => {
  test('arrows move, turn and soft drop', () => {
    const { piece } = mount()
    press('ArrowLeft')
    expect(piece()).toMatchObject({ x: 2 })
    press('ArrowRight')
    press('ArrowRight')
    expect(piece()).toMatchObject({ x: 4 })
    press('ArrowDown')
    expect(piece()).toMatchObject({ y: 1 })
    press('ArrowUp')
    expect(piece()).toMatchObject({ rotation: 1 })
  })

  test('space drops the piece all the way and locks it', () => {
    const { socket, piece } = mount('O')
    press(' ')
    expect(socket.sent[0]?.[0]).toBe('locked')
    expect(piece()).toMatchObject({ type: 'O', y: 0 })
  })

  test('holding a key repeats a move but not a turn or a hard drop', () => {
    const { piece } = mount()
    press('ArrowLeft', { repeat: true })
    press('ArrowLeft', { repeat: true })
    expect(piece()).toMatchObject({ x: 1 })
    press('ArrowUp', { repeat: true })
    expect(piece()).toMatchObject({ rotation: 0 })
  })

  test('ignores other keys and shortcuts', () => {
    const { piece, store } = mount()
    const before = store.getState().game.state
    press('a')
    press('ArrowLeft', { ctrlKey: true })
    press('ArrowLeft', { metaKey: true })
    press('ArrowLeft', { altKey: true })
    expect(store.getState().game.state).toBe(before)
    expect(piece()).toMatchObject({ x: 3 })
  })

  test('c holds the piece in zone, not in classic, and not while held down', () => {
    const zone = mount('T', 'zone')
    press('c')
    expect(zone.store.getState().game.state?.held).toBe('T')
    press('C')
    expect(zone.store.getState().game.state?.holdUsed).toBe(true)
    cleanup()
    const classic = mount('T')
    press('c')
    expect(classic.store.getState().game.state?.held).toBeNull()
    cleanup()
    const repeated = mount('T', 'zone')
    press('c', { repeat: true })
    expect(repeated.store.getState().game.state?.held).toBeNull()
  })

  test('stops listening when the game screen closes', () => {
    const { piece, unmount } = mount()
    unmount()
    press('ArrowLeft')
    expect(piece()).toMatchObject({ x: 3 })
  })
})

describe('gravity', () => {
  test('moves the piece down one row every tick, at a constant speed', () => {
    vi.useFakeTimers()
    const { piece } = mount('O')
    act(() => void vi.advanceTimersByTime(TICK_MS - 1))
    expect(piece()).toMatchObject({ y: 0 })
    act(() => void vi.advanceTimersByTime(1))
    expect(piece()).toMatchObject({ y: 1 })
    act(() => void vi.advanceTimersByTime(TICK_MS * 3))
    expect(piece()).toMatchObject({ y: 4 })
  })

  test('locks the piece on the tick after it touches down', () => {
    vi.useFakeTimers()
    const { socket, piece } = mount('O')
    act(() => void vi.advanceTimersByTime(TICK_MS * 18))
    expect(piece()).toMatchObject({ y: 18 })
    expect(socket.sent).toEqual([])
    act(() => void vi.advanceTimersByTime(TICK_MS))
    expect(socket.sent[0]?.[0]).toBe('locked')
    expect(piece()).toMatchObject({ y: 0 })
  })

  test('stops when the game screen closes', () => {
    vi.useFakeTimers()
    const { piece, unmount } = mount('O')
    unmount()
    act(() => void vi.advanceTimersByTime(TICK_MS * 5))
    expect(piece()).toMatchObject({ y: 0 })
  })
})

describe('tickMs', () => {
  test('is the constant speed for the first stage and for unknown stages, faster after', () => {
    expect(tickMs(0)).toBe(TICK_MS)
    expect(tickMs(9)).toBe(TICK_MS)
    expect(tickMs(1)).toBeLessThan(tickMs(0))
    expect(tickMs(2)).toBeLessThan(tickMs(1))
  })
})
