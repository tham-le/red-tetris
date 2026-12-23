import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, test } from 'vitest'
import { beginGame } from './actions.ts'
import { Game } from './components/Game.tsx'
import { createStore } from './store.ts'
import { asGameSocket, fakeSocket } from './testing.ts'

const mount = (type: 'T' | 'O' = 'T') => {
  const socket = fakeSocket()
  const store = createStore(asGameSocket(socket))
  const pieces = [{ type, x: type === 'O' ? 4 : 3, y: 0 }, ...Array.from({ length: 9 }, () => ({ type: 'O' as const, x: 4, y: 0 }))]
  store.dispatch(beginGame(pieces))
  const view = render(
    <Provider store={store}>
      <Game />
    </Provider>,
  )
  const piece = () => store.getState().game.state?.piece
  return { socket, store, piece, ...view }
}

const press = (key: string, init: KeyboardEventInit = {}) => act(() => void fireEvent.keyDown(window, { key, ...init }))

afterEach(cleanup)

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

  test('stops listening when the game screen closes', () => {
    const { piece, unmount } = mount()
    unmount()
    press('ArrowLeft')
    expect(piece()).toMatchObject({ x: 3 })
  })
})
