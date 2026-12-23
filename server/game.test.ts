import { describe, expect, test } from 'vitest'
import { HEIGHT, WIDTH } from '../shared/board.ts'
import type { Board } from '../shared/protocol.ts'
import { Game, MAX_PLAYERS, START_PIECES } from './game.ts'

const roomOf = (...names: string[]) => {
  const game = new Game('nebula')
  names.forEach((name, i) => game.join(`s${i}`, name))
  return game
}

describe('Game join and leave', () => {
  test('the first player is the host', () => {
    expect(roomOf('tham', 'vega').state()).toEqual({ players: ['tham', 'vega'], host: 'tham', out: [], status: 'lobby' })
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

const stack = (height: number): Board =>
  Array.from({ length: HEIGHT }, (_, y) => Array(WIDTH).fill(y >= HEIGHT - height ? 'I' : null))

const playing = (...names: string[]) => {
  const game = roomOf(...names)
  game.start('s0', 'classic')
  return game
}

const inZone = (...names: string[]) => {
  const game = roomOf(...names)
  game.start('s0', 'zone')
  return game
}

const warm = (game: Game, id: string, count: number) => {
  for (let i = 0; i < count; i++) game.locked(id, stack(1), 0, i * 100)
}

describe('Game locks', () => {
  test('sends the spectrum and n - 1 penalty rows to every other player still in', () => {
    const game = playing('tham', 'vega', 'orion', 'lyra')
    game.lost('s3')
    warm(game, 's0', 10)
    const result = game.locked('s0', stack(2), 3, 5000)
    expect(result).toEqual({ name: 'tham', heights: Array(WIDTH).fill(2), rows: 2, victims: ['s1', 's2'] })
  })

  test.each([0, 1])('%s cleared lines send nothing', cleared => {
    const game = playing('tham', 'vega')
    warm(game, 's0', 3)
    expect(game.locked('s0', stack(1), cleared, 5000)).toMatchObject({ rows: 0, victims: [] })
  })

  test('refuses a lock from a player who is out, outside a game, or unknown', () => {
    const lobby = roomOf('tham', 'vega')
    expect(lobby.locked('s0', stack(1), 0, 0)).toBeNull()
    const game = playing('tham', 'vega', 'orion')
    game.lost('s1')
    expect(game.locked('s1', stack(1), 0, 0)).toBeNull()
    expect(game.locked('nobody', stack(1), 0, 0)).toBeNull()
  })

  test('refuses a lock that claims impossible lines', () => {
    expect(playing('tham', 'vega').locked('s0', stack(0), 4, 0)).toBeNull()
  })
})

describe('Game zone end', () => {
  test('in a zone round it sends the spectrum and n - 1 penalty rows like a lock', () => {
    const game = inZone('tham', 'vega', 'orion')
    warm(game, 's0', 22)
    expect(game.zoneEnded('s0', stack(2), 9, 5000)).toEqual({
      name: 'tham',
      heights: Array(WIDTH).fill(2),
      rows: 8,
      victims: ['s1', 's2'],
    })
  })

  test('in a classic round it is refused', () => {
    const game = playing('tham', 'vega')
    warm(game, 's0', 20)
    expect(game.zoneEnded('s0', stack(2), 3, 5000)).toBeNull()
  })

  test('the lines must still be paid for with locks', () => {
    const game = inZone('tham', 'vega')
    warm(game, 's0', 4)
    expect(game.zoneEnded('s0', stack(2), 20, 5000)).toBeNull()
  })

  test('is refused for a player who is out or outside a round', () => {
    const game = inZone('tham', 'vega', 'orion')
    game.lost('s1')
    expect(game.zoneEnded('s1', stack(1), 0, 0)).toBeNull()
    expect(roomOf('tham').zoneEnded('s0', stack(1), 0, 0)).toBeNull()
  })
})

describe('Game pieces on request', () => {
  test('continues the shared sequence from where the player is', () => {
    let seed = 1
    const game = new Game('nebula', () => (seed = (seed * 16807) % 2147483647) / 2147483647)
    game.join('s0', 'tham')
    game.join('s1', 'vega')
    const start = game.start('s0', 'classic')
    const more = game.more('s1', START_PIECES)
    expect(more).toHaveLength(START_PIECES)
    expect(game.more('s0', START_PIECES)).toEqual(more)
    expect(start.ok && start.pieces.map(p => p.type)).not.toEqual(more?.map(p => p.type))
  })

  test('refuses a wrong start index, and a player who is out or unknown', () => {
    const game = playing('tham', 'vega', 'orion')
    expect(game.more('s0', 3)).toBeNull()
    game.lost('s1')
    expect(game.more('s1', START_PIECES)).toBeNull()
    expect(game.more('nobody', START_PIECES)).toBeNull()
    expect(roomOf('tham').more('s0', 0)).toBeNull()
  })

  test('stops handing out pieces to a player who does not lock any', () => {
    const game = playing('tham')
    expect(game.more('s0', 14)).toHaveLength(14)
    expect(game.more('s0', 28)).toBeNull()
    game.locked('s0', stack(1), 0, 0)
    expect(game.more('s0', 28)).toHaveLength(1)
  })
})
