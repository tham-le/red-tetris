import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, test } from 'vitest'
import { App } from './App.tsx'
import { bindSocket } from './socket.ts'
import { createStore, gameChanged } from './store.ts'
import type { GameState } from './engine.ts'
import { asGameSocket, fakeSocket, fakeSound } from './testing.ts'

const show = (url: string, sound = fakeSound()) => {
  const socket = fakeSocket()
  const store = createStore(asGameSocket(socket), sound)
  bindSocket(asGameSocket(socket), store)
  const view = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[url]}>
        <App />
      </MemoryRouter>
    </Provider>,
  )
  return { socket, store, sound, ...view }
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
    expect(store.getState().room).toEqual({ state, error: null, winner: null })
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

  test('the host chooses the mode, classic first, and starts with it', () => {
    const { socket } = show('/nebula/tham')
    act(() => socket.receive('room', lobby(['tham', 'vega'])))
    expect(screen.getByRole('button', { name: 'Classic' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Zone' }))
    expect(screen.getByRole('button', { name: 'Zone' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Classic' }).getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(socket.sent).toContainEqual(['start', { mode: 'zone' }])
  })

  test('the next lobby remembers the mode of the last round', () => {
    const { socket } = show('/nebula/tham')
    act(() => socket.receive('room', { players: ['tham'], host: 'tham', out: [], status: 'playing' }))
    act(() => socket.receive('game:start', { mode: 'zone', pieces: [{ type: 'O', x: 4, y: 0 }] }))
    act(() => socket.receive('room', { players: ['tham'], host: 'tham', out: [], status: 'over' }))
    expect(screen.getByRole('button', { name: 'Zone' }).getAttribute('aria-pressed')).toBe('true')
  })

  test('a player who is not the host has no mode to choose', () => {
    const { socket } = show('/nebula/vega')
    act(() => socket.receive('room', lobby(['tham', 'vega'])))
    expect(screen.queryByRole('group', { name: 'Mode' })).toBeNull()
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

describe('next piece, result and restart', () => {
  const room = (status: string) => ({ players: ['tham', 'vega'], host: 'tham', out: [], status })
  const pieces = [{ type: 'O', x: 4, y: 0 }, { type: 'T', x: 3, y: 0 }]

  test('shows the next piece', () => {
    const { socket } = show('/nebula/tham')
    act(() => socket.receive('room', room('playing')))
    act(() => socket.receive('game:start', { mode: 'classic', pieces }))
    expect(screen.getByRole('img', { name: 'Next piece T' })).toBeTruthy()
  })

  test('says when this player is out while the others play', () => {
    const { socket } = show('/nebula/tham')
    act(() => socket.receive('room', room('playing')))
    act(() => socket.receive('game:start', { mode: 'classic', pieces: [pieces[0]] }))
    for (let i = 0; i < 2; i++) fireEvent.keyDown(window, { key: ' ' })
    act(() => socket.receive('pieces', { from: 1, list: Array.from({ length: 12 }, () => pieces[0]) }))
    for (let i = 0; i < 12; i++) fireEvent.keyDown(window, { key: ' ' })
    expect(screen.getByText(/You are out/)).toBeTruthy()
    expect(socket.sent.some(([name]) => name === 'lost')).toBe(true)
  })

  test.each([
    ['tham', 'You win'],
    ['vega', 'vega wins'],
    [null, 'Game over'],
  ])('shows the result when the winner is %s', (winner, text) => {
    const { socket } = show('/nebula/tham')
    act(() => socket.receive('room', room('playing')))
    act(() => socket.receive('game:start', { mode: 'classic', pieces }))
    act(() => socket.receive('room', room('over')))
    act(() => socket.receive('game:over', { winner }))
    expect(screen.getByRole('status').textContent).toBe(text)
    expect(screen.queryByRole('img', { name: 'Your field' })).toBeNull()
  })

  test('the host can start another round and the result goes away', () => {
    const { socket } = show('/nebula/tham')
    act(() => socket.receive('room', room('over')))
    act(() => socket.receive('game:over', { winner: 'vega' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(socket.sent).toContainEqual(['start', { mode: 'classic' }])
    act(() => socket.receive('room', room('playing')))
    act(() => socket.receive('game:start', { mode: 'classic', pieces }))
    act(() => socket.receive('room', room('over')))
    expect(screen.getByRole('status').textContent).toBe('Game over')
  })
})

describe('opponents', () => {
  const room = (out: string[] = []) => ({ players: ['tham', 'vega', 'orion'], host: 'tham', out, status: 'playing' })
  const start = () => {
    const view = show('/nebula/tham')
    act(() => view.socket.receive('room', room()))
    act(() => view.socket.receive('game:start', { mode: 'classic', pieces: [{ type: 'O', x: 4, y: 0 }] }))
    return view
  }
  const bars = (container: HTMLElement, name: string) =>
    [...container.querySelectorAll(`[aria-label="Spectrum of ${name}"] div`)].map(bar => (bar as HTMLElement).style.height)

  test('lists the other players, not this one', () => {
    start()
    expect(screen.getAllByRole('listitem').map(item => item.textContent)).toEqual(['vega', 'orion'])
  })

  test('draws an empty spectrum until the server sends one', () => {
    const { container } = start()
    expect(bars(container, 'vega')).toEqual(Array(10).fill('0%'))
  })

  test('draws the column heights the server sends, as a share of the field', () => {
    const { socket, container } = start()
    act(() => socket.receive('spectrum', { player: 'vega', heights: [0, 1, 2, 5, 10, 20, 0, 0, 0, 4] }))
    expect(bars(container, 'vega')).toEqual(['0%', '5%', '10%', '25%', '50%', '100%', '0%', '0%', '0%', '20%'])
    expect(bars(container, 'orion')).toEqual(Array(10).fill('0%'))
  })

  test('gives each opponent a colour and a creature made of dots', () => {
    const { container } = start()
    const items = [...container.querySelectorAll<HTMLElement>('.opponents li')]
    expect(items.map(item => item.style.color)).toHaveLength(2)
    expect(items.every(item => item.style.color !== '' && item.querySelectorAll('.creature i').length === 3)).toBe(true)
  })

  test('marks a player who is out', () => {
    const { socket } = start()
    act(() => socket.receive('room', room(['orion'])))
    expect(screen.getAllByRole('listitem').map(item => item.textContent)).toEqual(['vega', 'orion (out)'])
  })

  test('a new round clears the spectrums', () => {
    const { socket, container } = start()
    act(() => socket.receive('spectrum', { player: 'vega', heights: Array(10).fill(3) }))
    act(() => socket.receive('game:start', { mode: 'classic', pieces: [{ type: 'O', x: 4, y: 0 }] }))
    expect(bars(container, 'vega')).toEqual(Array(10).fill('0%'))
  })

  test('shows nothing when playing alone', () => {
    const { socket } = show('/nebula/tham')
    act(() => socket.receive('room', { players: ['tham'], host: 'tham', out: [], status: 'playing' }))
    act(() => socket.receive('game:start', { mode: 'classic', pieces: [{ type: 'O', x: 4, y: 0 }] }))
    expect(screen.queryByRole('list', { name: 'Opponents' })).toBeNull()
  })
})

describe('penalty rows', () => {
  const start = () => {
    const view = show('/nebula/tham')
    act(() => view.socket.receive('room', { players: ['tham', 'vega'], host: 'tham', out: [], status: 'playing' }))
    act(() => view.socket.receive('game:start', { mode: 'classic', pieces: Array.from({ length: 14 }, () => ({ type: 'O', x: 4, y: 0 })) }))
    return view
  }

  test('shows no incoming rows at first', () => {
    start()
    expect(screen.getByRole('img', { name: 'Incoming penalty rows: 0' })).toBeTruthy()
  })

  test('shows the rows the server sends, then puts them under the pile after the next lock', () => {
    const { socket, container } = start()
    act(() => socket.receive('penalty', { rows: 2 }))
    expect(screen.getByRole('img', { name: 'Incoming penalty rows: 2' }).children).toHaveLength(2)
    expect(container.querySelectorAll('.field .cell.penalty')).toHaveLength(0)
    fireEvent.keyDown(window, { key: ' ' })
    expect(screen.getByRole('img', { name: 'Incoming penalty rows: 0' }).children).toHaveLength(0)
    expect(container.querySelectorAll('.field .cell.penalty')).toHaveLength(20)
  })

  test('rows add up while waiting', () => {
    const { socket } = start()
    act(() => socket.receive('penalty', { rows: 1 }))
    act(() => socket.receive('penalty', { rows: 3 }))
    expect(screen.getByRole('img', { name: 'Incoming penalty rows: 4' })).toBeTruthy()
  })
})

describe('sky', () => {
  test('draws drifting particles behind every page, hidden from screen readers', () => {
    const { container } = show('/')
    expect(container.querySelector('.sky')?.getAttribute('aria-hidden')).toBe('true')
    expect(container.querySelectorAll('.sky .drift')).toHaveLength(2)
    expect(container.querySelectorAll('.sky .drift i')).toHaveLength(8)
  })
})

describe('bursts', () => {
  test('a lock throws particles from the well', () => {
    const { socket, container } = show('/nebula/tham')
    act(() => socket.receive('room', { players: ['tham'], host: 'tham', out: [], status: 'playing' }))
    act(() => socket.receive('game:start', { mode: 'classic', pieces: Array.from({ length: 14 }, () => ({ type: 'O', x: 4, y: 0 })) }))
    expect(container.querySelectorAll('.burst')).toHaveLength(0)
    fireEvent.keyDown(window, { key: ' ' })
    expect(container.querySelectorAll('.well .burst')).toHaveLength(1)
    expect(container.querySelectorAll('.well .burst i')).toHaveLength(3)
  })
})

describe('score', () => {
  const start = (mode: string) => {
    const view = show('/nebula/tham')
    act(() => view.socket.receive('room', { players: ['tham'], host: 'tham', out: [], status: 'playing' }))
    act(() => view.socket.receive('game:start', { mode, pieces: Array.from({ length: 14 }, () => ({ type: 'O', x: 4, y: 0 })) }))
    return view
  }

  test('zone shows lines, score and stage, and the keys for hold and zone', () => {
    start('zone')
    expect(screen.getByText(/C holds the piece/)).toBeTruthy()
    expect(screen.getByLabelText('Score').textContent).toBe('LINES0SCORE0STAGE1')
  })

  test('classic shows no score and no zone keys', () => {
    start('classic')
    expect(screen.queryByText(/C holds the piece/)).toBeNull()
    expect(screen.queryByLabelText('Score')).toBeNull()
  })
})

describe('held piece', () => {
  test('shows the held piece in zone mode only after a hold', () => {
    const { socket } = show('/nebula/tham')
    act(() => socket.receive('room', { players: ['tham'], host: 'tham', out: [], status: 'playing' }))
    act(() => socket.receive('game:start', { mode: 'zone', pieces: [{ type: 'T', x: 3, y: 0 }, ...Array.from({ length: 13 }, () => ({ type: 'O', x: 4, y: 0 }))] }))
    expect(screen.queryByRole('img', { name: /Held piece/ })).toBeNull()
    fireEvent.keyDown(window, { key: 'c' })
    expect(screen.getByRole('img', { name: 'Held piece T' })).toBeTruthy()
  })
})

describe('zone ring and count', () => {
  const zone = (change: Partial<GameState> = {}) => {
    const view = show('/nebula/tham')
    act(() => view.socket.receive('room', { players: ['tham'], host: 'tham', out: [], status: 'playing' }))
    act(() => view.socket.receive('game:start', { mode: 'zone', pieces: Array.from({ length: 14 }, () => ({ type: 'O', x: 4, y: 0 })) }))
    act(() => void view.store.dispatch(gameChanged({ ...(view.store.getState().game.state as GameState), ...change })))
    return view
  }
  const ring = () => screen.getByRole('meter', { name: 'Zone meter' })

  test('shows the meter filling, then MAX', () => {
    zone({ meter: 0.25 })
    expect([ring().textContent, ring().getAttribute('aria-valuenow'), ring().className]).toEqual(['ZONE', '25', 'ring'])
    cleanup()
    zone({ meter: 1 })
    expect([ring().textContent, ring().className]).toEqual(['MAX', 'ring max'])
  })

  test('counts the seconds down while the zone runs, rounding up', () => {
    zone({ meter: 1, zoneLeft: 6200 })
    expect([ring().textContent, ring().getAttribute('aria-valuenow')]).toEqual(['7', '62'])
  })

  test('has no ring in classic', () => {
    show('/nebula/tham')
    expect(screen.queryByRole('meter')).toBeNull()
  })

  test('shows how many lines are banked while the zone runs', () => {
    const board = Array.from({ length: 20 }, (_, y) => Array(10).fill(y >= 18 ? 'banked' : null))
    const { container } = zone({ meter: 1, zoneLeft: 5000, board })
    expect(container.querySelector('.count')?.textContent).toBe('2LINES')
    expect(container.querySelector('.game')?.getAttribute('data-zone')).toBe('1')
    expect(container.querySelector('.sky')?.className).toBe('sky frozen')
  })

  test('shows no count and no freeze outside the zone', () => {
    const board = Array.from({ length: 20 }, (_, y) => Array(10).fill(y >= 18 ? 'banked' : null))
    const { container } = zone({ board })
    expect(container.querySelector('.count')).toBeNull()
    expect(container.querySelector('.game')?.getAttribute('data-zone')).toBe('0')
    expect(container.querySelector('.sky')?.className).toBe('sky')
  })
})

describe('stage scenes', () => {
  const start = (lines: number) => {
    const view = show('/nebula/tham')
    act(() => view.socket.receive('room', { players: ['tham'], host: 'tham', out: [], status: 'playing' }))
    act(() => view.socket.receive('game:start', { mode: 'zone', pieces: Array.from({ length: 14 }, () => ({ type: 'O', x: 4, y: 0 })) }))
    const state = view.store.getState().game.state as GameState
    act(() => void view.store.dispatch(gameChanged({ ...state, stage: lines })))
    return view
  }

  test('the sky and the well follow the stage', () => {
    const { container } = start(2)
    expect(container.querySelector('.sky')?.getAttribute('data-stage')).toBe('2')
    expect(container.querySelector('.game')?.getAttribute('data-stage')).toBe('2')
    expect(container.querySelectorAll('.sky .scene')).toHaveLength(3)
  })

  test('start on the first stage, also on the home page', () => {
    const { container } = show('/')
    expect(container.querySelector('.sky')?.getAttribute('data-stage')).toBe('0')
  })
})

describe('mute button', () => {
  test('flips between Sound on and Sound off, on every page', () => {
    const { sound } = show('/')
    fireEvent.click(screen.getByRole('button', { name: 'Sound on' }))
    expect(screen.getByRole('button', { name: 'Sound off' })).toBeTruthy()
    expect(sound.calls).toEqual(['muted true'])
    fireEvent.click(screen.getByRole('button', { name: 'Sound off' }))
    expect(sound.calls).toEqual(['muted true', 'muted false'])
  })

  test('shows the saved choice', () => {
    show('/', fakeSound(true))
    expect(screen.getByRole('button', { name: 'Sound off' })).toBeTruthy()
  })

  test('leaving the room stops the music', () => {
    const { sound, unmount } = show('/nebula/tham')
    unmount()
    expect(sound.calls).toContain('stop')
  })
})
