import { describe, expect, test } from 'vitest'
import { Game, MAX_PLAYERS, START_PIECES } from './game.ts'

const roomOf = (...names: string[]) => {
  const game = new Game('nebula')
  names.forEach((name, i) => game.join(`s${i}`, name))
  return game
}

describe('Game join and leave', () => {
  test('the first player is the host', () => {
    expect(roomOf('tham', 'vega').state()).toEqual({ players: ['tham', 'vega'], host: 'tham', status: 'lobby' })
  })

  test('the next player to have joined becomes host when the host leaves', () => {
    const game = roomOf('tham', 'vega', 'orion')
    game.leave('s0')
    expect(game.state().host).toBe('vega')
    expect(game.hostId).toBe('s1')
    game.leave('s1')
    expect(game.state().host).toBe('orion')
  })

  test('refuses a name that is already taken, whatever its case', () => {
    const game = roomOf('tham')
    expect(game.join('s9', 'THAM')).toEqual({ ok: false, reason: 'This name is already taken in the room' })
    expect(game.state().players).toEqual(['tham'])
  })

  test('refuses a ninth player', () => {
    const game = roomOf(...Array.from({ length: MAX_PLAYERS }, (_, i) => `p${i}`))
    expect(game.join('s9', 'late')).toMatchObject({ ok: false, reason: 'The room is full' })
  })

  test('refuses a join while a game is running', () => {
    const game = roomOf('tham')
    game.status = 'playing'
    expect(game.join('s9', 'late')).toMatchObject({ ok: false })
  })

  test('is empty once everybody left, and a name can be used again', () => {
    const game = roomOf('tham')
    expect(game.isEmpty).toBe(false)
    game.leave('s0')
    expect(game.isEmpty).toBe(true)
    expect(game.hostId).toBeUndefined()
    expect(game.join('s5', 'tham')).toEqual({ ok: true })
  })
})

describe('Game rounds', () => {
  test('only the host starts, and not while a game is running', () => {
    const game = roomOf('tham', 'vega')
    expect(game.start('s1', 'classic')).toEqual({ ok: false, reason: 'Only the host can start the game' })
    expect(game.status).toBe('lobby')
    expect(game.start('s0', 'zone')).toMatchObject({ ok: true })
    expect(game).toMatchObject({ status: 'playing', mode: 'zone', winner: null })
    expect(game.start('s0', 'classic')).toMatchObject({ ok: false, reason: 'A game is already running' })
  })

  test('hands out the first pieces', () => {
    const game = roomOf('tham')
    const first = game.start('s0', 'classic')
    expect(first).toMatchObject({ ok: true })
    expect(first.ok && first.pieces).toHaveLength(START_PIECES)
  })

  test('the last player standing wins', () => {
    const game = roomOf('tham', 'vega', 'orion')
    game.start('s0', 'classic')
    game.lost('s1')
    expect(game.status).toBe('playing')
    game.lost('s2')
    expect(game).toMatchObject({ status: 'over', winner: 'tham' })
  })

  test('a solo game ends when the player is out, with no winner', () => {
    const game = roomOf('tham')
    game.start('s0', 'classic')
    game.lost('s0')
    expect(game).toMatchObject({ status: 'over', winner: null })
  })

  test('a player who leaves a running game is out', () => {
    const game = roomOf('tham', 'vega')
    game.start('s0', 'classic')
    game.leave('s0')
    expect(game).toMatchObject({ status: 'over', winner: 'vega' })
    expect(game.state().host).toBe('vega')
  })

  test('ignores a loss that is not in a running game or comes twice', () => {
    const game = roomOf('tham', 'vega', 'orion')
    game.lost('s1')
    expect(game.status).toBe('lobby')
    game.start('s0', 'classic')
    game.lost('s1')
    game.lost('s1')
    game.lost('nobody')
    expect(game.status).toBe('playing')
  })

  test('can restart after a round, and new players may join again', () => {
    const game = roomOf('tham', 'vega')
    game.start('s0', 'classic')
    game.lost('s1')
    expect(game.join('s5', 'lyra')).toEqual({ ok: true })
    expect(game.start('s0', 'zone')).toMatchObject({ ok: true })
    expect(game).toMatchObject({ status: 'playing', mode: 'zone', winner: null })
    game.lost('s5')
    game.lost('s1')
    expect(game).toMatchObject({ status: 'over', winner: 'tham' })
  })
})
