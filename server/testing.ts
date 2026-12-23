import { mkdtemp, rm } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { io as connect, type Socket } from 'socket.io-client'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { createApp } from './app.ts'

export const next = <T = unknown>(socket: Socket, event: string): Promise<T> =>
  new Promise(resolve => socket.once(event, resolve))

export const until = <T>(socket: Socket, event: string, match: (payload: T) => boolean): Promise<T> =>
  new Promise(resolve => {
    const listener = (payload: T) => {
      if (!match(payload)) return
      socket.off(event, listener)
      resolve(payload)
    }
    socket.on(event, listener)
  })

export const silent = async (socket: Socket, event: string): Promise<boolean> => {
  let heard = false
  socket.once(event, () => (heard = true))
  await new Promise(done => setTimeout(done, 150))
  socket.off(event)
  return !heard
}

export const emptyBoard = () => Array.from({ length: 20 }, () => Array(10).fill(null))

export const startGame = async (sockets: Socket[], mode = 'classic') => {
  const starts = sockets.map(socket => next<{ mode: string; pieces: { type: string }[] }>(socket, 'game:start'))
  sockets[0]?.emit('start', { mode })
  return Promise.all(starts)
}

export const useServer = () => {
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

  const joined = async (room: string, name: string) => {
    const socket = await client()
    const state$ = next(socket, 'room')
    socket.emit('join', { room, name })
    return { socket, state: await state$ }
  }

  const room = async (name: string, ...players: string[]) => {
    const sockets: Socket[] = []
    for (const player of players) sockets.push((await joined(name, player)).socket)
    return sockets
  }

  return { client, joined, room }
}
