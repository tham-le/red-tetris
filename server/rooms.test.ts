import type { Socket } from 'socket.io-client'
import { describe, expect, test } from 'vitest'
import { emptyBoard, next, silent, startGame, until, useServer } from './testing.ts'

const { client, joined, room } = useServer()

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

  test('zone:end sends the spectrum and penalty in a zone round, and is ignored in a classic one', async () => {
    const [za, zb, zc] = await room('r3z', 'tham', 'vega', 'orion')
    await startGame([za, zb, zc] as Socket[], 'zone')
    const penalty = next(zc as Socket, 'penalty')
    const spectrum = until<{ heights: number[] }>(zb as Socket, 'spectrum', ({ heights }) => heights[0] === 1)
    for (let i = 0; i < 20; i++) za?.emit('locked', { board: emptyBoard(), cleared: 0 })
    const board = emptyBoard()
    board[19]?.fill('I')
    za?.emit('zone:end', { board, cleared: 6 })
    expect(await penalty).toEqual({ rows: 5 })
    expect((await spectrum).heights).toEqual(Array(10).fill(1))

    const [ca, cb] = await room('r3c', 'tham', 'vega')
    await startGame([ca, cb] as Socket[], 'classic')
    const quiet = silent(cb as Socket, 'penalty')
    for (let i = 0; i < 20; i++) ca?.emit('locked', { board: emptyBoard(), cleared: 0 })
    ca?.emit('zone:end', { board, cleared: 6 })
    expect(await quiet).toBe(true)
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
