import { mkdtemp, rm } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { io as connect, type Socket } from 'socket.io-client'
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { createApp } from './app.ts'

let app: ReturnType<typeof createApp>
let dir: string
let url: string
const open: Socket[] = []

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'red-tetris-'))
  app = createApp(dir)
  await new Promise<void>(done => app.http.listen(0, '127.0.0.1', done))
  url = `http://127.0.0.1:${(app.http.address() as AddressInfo).port}`
})

afterEach(() => {
  open.splice(0).forEach(socket => socket.disconnect())
})

afterAll(async () => {
  await app.io.close()
  await rm(dir, { recursive: true })
})

const client = async (): Promise<Socket> => {
  const socket = connect(url, { forceNew: true, transports: ['websocket'] })
  open.push(socket)
  await new Promise<void>(done => socket.once('connect', done))
  return socket
}

const next = <T = unknown>(socket: Socket, event: string): Promise<T> =>
  new Promise(resolve => socket.once(event, resolve))

const until = <T>(socket: Socket, event: string, match: (payload: T) => boolean): Promise<T> =>
  new Promise(resolve => {
    const listener = (payload: T) => {
      if (!match(payload)) return
      socket.off(event, listener)
      resolve(payload)
    }
    socket.on(event, listener)
  })

const silent = async (socket: Socket, event: string): Promise<boolean> => {
  let heard = false
  socket.once(event, () => (heard = true))
  await new Promise(done => setTimeout(done, 150))
  socket.off(event)
  return !heard
}

const joined = async (room: string, name: string) => {
  const socket = await client()
  const room$ = next(socket, 'room')
  socket.emit('join', { room, name })
  return { socket, state: await room$ }
}

describe('joining a room', () => {
  test('the first player is the host and gets the room state', async () => {
    const { state } = await joined('nebula', 'tham')
    expect(state).toEqual({ players: ['tham'], host: 'tham', out: [], status: 'lobby' })
  })

  test('every player in the room hears about a new one', async () => {
    const first = await joined('orbit', 'tham')
    const update = next(first.socket, 'room')
    const second = await joined('ORBIT', 'vega')
    expect(second.state).toEqual({ players: ['tham', 'vega'], host: 'tham', out: [], status: 'lobby' })
    expect(await update).toEqual(second.state)
  })

  test('refuses a taken name and tells only that player', async () => {
    const first = await joined('comet', 'tham')
    const second = await client()
    const error = next(second, 'join:error')
    const quiet = silent(first.socket, 'room')
    second.emit('join', { room: 'comet', name: 'tham' })
    expect(await error).toEqual({ reason: 'This name is already taken in the room' })
    expect(await quiet).toBe(true)
  })

  test.each([[{ room: '../x', name: 'tham' }], ['nebula'], [null]])('refuses the payload %j', async payload => {
    const socket = await client()
    const error = next<{ reason: string }>(socket, 'join:error')
    socket.emit('join', payload)
    expect((await error).reason).toContain('1 to 20')
  })

  test('refuses a second join from the same connection', async () => {
    const { socket } = await joined('quasar', 'tham')
    const error = next(socket, 'join:error')
    socket.emit('join', { room: 'other', name: 'tham' })
    expect(await error).toEqual({ reason: 'You are already in a room' })
  })

  test('rooms are separate', async () => {
    const first = await joined('alpha', 'tham')
    const quiet = silent(first.socket, 'room')
    const other = await joined('beta', 'vega')
    expect(other.state).toMatchObject({ players: ['vega'] })
    expect(await quiet).toBe(true)
  })
})

describe('leaving a room', () => {
  test('the others are told and the next player becomes host', async () => {
    const first = await joined('pulsar', 'tham')
    const second = await joined('pulsar', 'vega')
    const update = next(second.socket, 'room')
    first.socket.disconnect()
    expect(await update).toEqual({ players: ['vega'], host: 'vega', out: [], status: 'lobby' })
  })

  test('an empty room is forgotten', async () => {
    const first = await joined('ghost', 'tham')
    first.socket.disconnect()
    await new Promise(done => setTimeout(done, 100))
    const again = await joined('ghost', 'vega')
    expect(again.state).toEqual({ players: ['vega'], host: 'vega', out: [], status: 'lobby' })
  })

  test('a connection that never joined can leave quietly', async () => {
    const socket = await client()
    socket.disconnect()
    const { state } = await joined('calm', 'tham')
    expect(state).toMatchObject({ host: 'tham' })
  })
})

const emptyBoard = () => Array.from({ length: 20 }, () => Array(10).fill(null))

const room = async (name: string, ...players: string[]) => {
  const [host, ...rest] = players
  const first = await joined(name, host as string)
  const others = []
  for (const player of rest) others.push(await joined(name, player))
  return [first.socket, ...others.map(other => other.socket)]
}

const startGame = async (sockets: Socket[], mode = 'classic') => {
  const starts = sockets.map(socket => next<{ mode: string; pieces: { type: string }[] }>(socket, 'game:start'))
  sockets[0]?.emit('start', { mode })
  return Promise.all(starts)
}

describe('playing a round', () => {
  test('the host starts and everybody gets the same pieces', async () => {
    const sockets = await room('r1', 'tham', 'vega')
    const [a, b] = await startGame(sockets)
    expect(a?.mode).toBe('classic')
    expect(a?.pieces).toHaveLength(14)
    expect(b?.pieces).toEqual(a?.pieces)
  })

  test('a start from another player is ignored', async () => {
    const sockets = await room('r2', 'tham', 'vega')
    const quiet = silent(sockets[0] as Socket, 'game:start')
    sockets[1]?.emit('start', { mode: 'classic' })
    expect(await quiet).toBe(true)
  })

  test('the others get the spectrum and a penalty of n - 1 rows, the sender gets neither', async () => {
    const [a, b, c] = await room('r3', 'tham', 'vega', 'orion')
    await startGame([a, b, c] as Socket[])
    for (let i = 0; i < 10; i++) a?.emit('locked', { board: emptyBoard(), cleared: 0 })
    const spectrum = until<{ heights: number[] }>(b as Socket, 'spectrum', ({ heights }) => heights[0] === 1)
    const penalty = next(c as Socket, 'penalty')
    const quiet = Promise.all([silent(a as Socket, 'spectrum'), silent(a as Socket, 'penalty')])
    const board = emptyBoard()
    board[19]?.fill('I')
    a?.emit('locked', { board, cleared: 3 })
    expect(await spectrum).toEqual({ player: 'tham', heights: Array(10).fill(1) })
    expect(await penalty).toEqual({ rows: 2 })
    expect(await quiet).toEqual([true, true])
  })

  test('a broken lock is ignored', async () => {
    const [a, b] = await room('r4', 'tham', 'vega')
    await startGame([a, b] as Socket[])
    const quiet = silent(b as Socket, 'spectrum')
    a?.emit('locked', { board: [[]], cleared: 0 })
    a?.emit('locked', { board: emptyBoard(), cleared: 4 })
    expect(await quiet).toBe(true)
  })

  test('more pieces continue the list, only from the right index', async () => {
    const [a, b] = await room('r5', 'tham', 'vega')
    const [start] = await startGame([a, b] as Socket[])
    const quiet = silent(a as Socket, 'pieces')
    a?.emit('pieces:more', { from: 3 })
    expect(await quiet).toBe(true)
    const more = next<{ from: number; list: unknown[] }>(a as Socket, 'pieces')
    a?.emit('pieces:more', { from: 14 })
    const answer = await more
    expect(answer.from).toBe(14)
    expect(answer.list).toHaveLength(14)
    expect(answer.list).not.toEqual(start?.pieces)
  })

  test('the last player standing wins and the room shows who is out', async () => {
    const [a, b] = await room('r6', 'tham', 'vega')
    await startGame([a, b] as Socket[])
    const over = next(a as Socket, 'game:over')
    const state = next(a as Socket, 'room')
    b?.emit('lost')
    expect(await state).toEqual({ players: ['tham', 'vega'], host: 'tham', out: ['vega'], status: 'over' })
    expect(await over).toEqual({ winner: 'tham' })
  })

  test('a player who disconnects during a round is out', async () => {
    const [a, b] = await room('r7', 'tham', 'vega')
    await startGame([a, b] as Socket[])
    const over = next(a as Socket, 'game:over')
    b?.disconnect()
    expect(await over).toEqual({ winner: 'tham' })
  })

  test('the host can start another round', async () => {
    const [a, b] = await room('r8', 'tham', 'vega')
    await startGame([a, b] as Socket[])
    const over = next(a as Socket, 'game:over')
    b?.emit('lost')
    await over
    const [again] = await startGame([a, b] as Socket[], 'zone')
    expect(again?.mode).toBe('zone')
  })

  test('messages from a player who is not in a room are ignored', async () => {
    const socket = await client()
    const quiet = silent(socket, 'game:start')
    socket.emit('start', { mode: 'classic' })
    socket.emit('locked', { board: emptyBoard(), cleared: 0 })
    socket.emit('pieces:more', { from: 0 })
    socket.emit('lost')
    expect(await quiet).toBe(true)
  })
})
