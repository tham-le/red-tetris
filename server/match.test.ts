import { describe, expect, test } from 'vitest'
import { emptyBoard, next, startGame, until, useServer } from './testing.ts'

const { client, room } = useServer()

describe('a full game between two players', () => {
  test('from the lobby to the winner, a restart and a change of host', async () => {
    const [a, b] = await room('match', 'tham', 'vega')
    if (a === undefined || b === undefined) throw new Error('no sockets')

    const [first, same] = await startGame([a, b])
    expect(first?.pieces).toHaveLength(14)
    expect(first?.pieces).toEqual(same?.pieces)

    const late = await client()
    const refused = next(late, 'join:error')
    late.emit('join', { room: 'match', name: 'orion' })
    expect(await refused).toEqual({ reason: 'A game is running in this room' })

    const spectrum = until<{ heights: number[] }>(b, 'spectrum', ({ heights }) => heights[0] === 1)
    const penalty = next(b, 'penalty')
    for (let i = 0; i < 4; i++) a.emit('locked', { board: emptyBoard(), cleared: 0 })
    const board = emptyBoard()
    board[19]?.fill('I')
    a.emit('locked', { board, cleared: 2 })
    expect(await spectrum).toEqual({ player: 'tham', heights: Array(10).fill(1) })
    expect(await penalty).toEqual({ rows: 1 })

    const forTham = next<{ list: unknown[] }>(a, 'pieces')
    const forVega = next<{ list: unknown[] }>(b, 'pieces')
    a.emit('pieces:more', { from: 14 })
    b.emit('pieces:more', { from: 14 })
    expect((await forTham).list).toEqual((await forVega).list)

    const over = next(a, 'game:over')
    const state = until<{ out: string[]; status: string }>(a, 'room', ({ status }) => status === 'over')
    b.emit('lost')
    expect(await over).toEqual({ winner: 'tham' })
    expect(await state).toMatchObject({ out: ['vega'], status: 'over' })

    await startGame([a, b])
    const hostChange = until<{ players: string[]; host: string }>(b, 'room', ({ host }) => host === 'vega')
    const lastOver = next(b, 'game:over')
    a.disconnect()
    expect(await hostChange).toMatchObject({ players: ['vega'], host: 'vega' })
    expect(await lastOver).toEqual({ winner: 'vega' })

    const [solo] = await startGame([b])
    expect(solo?.pieces).toHaveLength(14)
  })
})
