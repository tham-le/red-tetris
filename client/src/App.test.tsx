import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, test } from 'vitest'
import { App } from './App.tsx'
import { bindSocket } from './socket.ts'
import { createStore } from './store.ts'
import { asGameSocket, fakeSocket } from './testing.ts'

const show = (url: string) => {
  const socket = fakeSocket()
  const store = createStore(asGameSocket(socket))
  bindSocket(asGameSocket(socket), store)
  const view = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[url]}>
        <App />
      </MemoryRouter>
    </Provider>,
  )
  return { socket, store, ...view }
}

afterEach(cleanup)

describe('join form', () => {
  test('opens the room url', () => {
    const { socket } = show('/')
    fireEvent.change(screen.getByLabelText('Room'), { target: { value: 'a b' } })
    fireEvent.change(screen.getByLabelText('Player name'), { target: { value: 'tham' } })
    fireEvent.click(screen.getByRole('button', { name: 'Join' }))
    expect(screen.getByRole('heading', { name: 'a b' })).toBeTruthy()
    expect(screen.getByText('tham')).toBeTruthy()
    expect(socket.sent).toEqual([])
  })

  test.each([['  ', 'tham'], ['a/b', 'tham'], ['nebula', '<x>']])('stays on the form for %j and %j', (room, name) => {
    show('/')
    fireEvent.change(screen.getByLabelText('Room'), { target: { value: room } })
    fireEvent.change(screen.getByLabelText('Player name'), { target: { value: name } })
    fireEvent.submit(screen.getByRole('button', { name: 'Join' }).closest('form')!)
    expect(screen.getByLabelText('Room')).toBeTruthy()
  })
})

describe('room page', () => {
  test('joins once connected, and again after a reconnect', () => {
    const { socket } = show('/nebula/tham')
    expect(screen.getByRole('status').textContent).toBe('connecting')
    expect(socket.sent).toEqual([])
    act(() => socket.receive('connect'))
    expect(screen.getByRole('status').textContent).toBe('online')
    act(() => socket.receive('disconnect'))
    expect(screen.getByRole('status').textContent).toBe('offline')
    act(() => socket.receive('connect'))
    expect(socket.sent).toEqual([
      ['join', { room: 'nebula', name: 'tham' }],
      ['join', { room: 'nebula', name: 'tham' }],
    ])
    act(() => socket.receive('connect_error'))
    expect(screen.getByRole('status').textContent).toBe('offline')
  })

  test('joins at once when the connection is already open', () => {
    const socket = fakeSocket()
    socket.connected = true
    const store = createStore(asGameSocket(socket))
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/nebula/tham']}>
          <App />
        </MemoryRouter>
      </Provider>,
    )
    expect(socket.sent).toEqual([['join', { room: 'nebula', name: 'tham' }]])
  })

  test('shows the reason when the server refuses the join', () => {
    const { socket } = show('/nebula/tham')
    act(() => socket.receive('join:error', { reason: 'This name is already taken in the room' }))
    expect(screen.getByRole('alert').textContent).toContain('already taken')
    expect(screen.getByRole('link', { name: 'Back' })).toBeTruthy()
  })

  test('stores the room state sent by the server', () => {
    const { socket, store } = show('/nebula/tham')
    const state = { players: ['tham'], host: 'tham', out: [], status: 'lobby' }
    act(() => socket.receive('room', state))
    expect(store.getState().room).toEqual({ state, error: null })
  })

  test('leaving the page disconnects and forgets the room', () => {
    const { socket, store, unmount } = show('/nebula/tham')
    act(() => socket.receive('room', { players: ['tham'], host: 'tham', out: [], status: 'lobby' }))
    unmount()
    expect(store.getState().room.state).toBeNull()
    expect(socket.sent).toEqual([])
  })
})

describe('lobby', () => {
  const lobby = (players: string[], host = 'tham') => ({ players, host, out: [], status: 'lobby' })

  test('lists the players and marks the host and the player', () => {
    const { socket } = show('/nebula/vega')
    act(() => socket.receive('room', lobby(['tham', 'vega'])))
    expect(screen.getAllByRole('listitem').map(item => item.textContent)).toEqual(['tham host', 'vega you'])
    expect(screen.queryByRole('status')).toBeNull()
  })

  test('only the host gets the start button', () => {
    const { socket } = show('/nebula/vega')
    act(() => socket.receive('room', lobby(['tham', 'vega'])))
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull()
    expect(screen.getByText('Waiting for tham to start')).toBeTruthy()
  })

  test('the host starts the game', () => {
    const { socket } = show('/nebula/tham')
    act(() => socket.receive('room', lobby(['tham', 'vega'])))
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(socket.sent).toContainEqual(['start', { mode: 'classic' }])
  })

  test('a host change moves the button to the next player', () => {
    const { socket } = show('/nebula/vega')
    act(() => socket.receive('room', lobby(['tham', 'vega'])))
    act(() => socket.receive('room', lobby(['vega'], 'vega')))
    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy()
  })
})

describe('game screen', () => {
  const playing = { players: ['tham'], host: 'tham', out: [], status: 'playing' }

  test('shows the field once the game starts', () => {
    const { socket, container } = show('/nebula/tham')
    act(() => socket.receive('room', playing))
    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy()
    act(() => socket.receive('game:start', { mode: 'classic', pieces: [{ type: 'T', x: 3, y: 0 }] }))
    expect(screen.getByRole('img', { name: 'Your field' })).toBeTruthy()
    expect(container.querySelectorAll('.cell')).toHaveLength(200)
    expect(container.querySelectorAll('.cell.T')).toHaveLength(4)
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull()
  })
})
