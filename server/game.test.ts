import { describe, expect, test } from 'vitest'
import { Game, MAX_PLAYERS } from './game.ts'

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
