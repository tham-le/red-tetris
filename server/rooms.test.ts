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
    expect(state).toEqual({ players: ['tham'], host: 'tham', status: 'lobby' })
  })

  test('every player in the room hears about a new one', async () => {
    const first = await joined('orbit', 'tham')
    const update = next(first.socket, 'room')
    const second = await joined('ORBIT', 'vega')
    expect(second.state).toEqual({ players: ['tham', 'vega'], host: 'tham', status: 'lobby' })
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
    expect(await update).toEqual({ players: ['vega'], host: 'vega', status: 'lobby' })
  })

  test('an empty room is forgotten', async () => {
    const first = await joined('ghost', 'tham')
    first.socket.disconnect()
    await new Promise(done => setTimeout(done, 100))
    const again = await joined('ghost', 'vega')
    expect(again.state).toEqual({ players: ['vega'], host: 'vega', status: 'lobby' })
  })

  test('a connection that never joined can leave quietly', async () => {
    const socket = await client()
    socket.disconnect()
    const { state } = await joined('calm', 'tham')
    expect(state).toMatchObject({ host: 'tham' })
  })
})
