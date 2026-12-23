import { describe, expect, test } from 'vitest'
import { HEIGHT, WIDTH } from '../shared/board.ts'
import { parseJoin, parseLocked, parseMore, parseName, parseStart, parseZoneEnd } from './validate.ts'

const board = () => Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(null))

describe('parseName', () => {
  test.each(['tham', 'a', 'Ève 2', 'p_1.x-y', 'x'.repeat(20)])('accepts %j', name => {
    expect(parseName(name)).toBe(name)
  })

  test('trims the name', () => {
    expect(parseName('  tham ')).toBe('tham')
  })

  test.each(['', '   ', 'x'.repeat(21), 'a/b', '<b>', '-start', 'a\nb', 1, null, undefined, {}, ['a']])('refuses %j', name => {
    expect(parseName(name)).toBeNull()
  })
})

describe('parseJoin', () => {
  test('needs a good room and a good name', () => {
    expect(parseJoin({ room: 'nebula', name: 'tham' })).toEqual({ room: 'nebula', name: 'tham' })
    expect(parseJoin({ room: 'nebula' })).toBeNull()
    expect(parseJoin({ room: '../x', name: 'tham' })).toBeNull()
    expect(parseJoin('nebula')).toBeNull()
    expect(parseJoin(null)).toBeNull()
    expect(parseJoin([])).toBeNull()
  })
})

describe('parseStart', () => {
  test('accepts the two modes only', () => {
    expect(parseStart({ mode: 'zone' })).toEqual({ mode: 'zone' })
    expect(parseStart({ mode: 'classic' })).toEqual({ mode: 'classic' })
    expect(parseStart({ mode: 'hard' })).toBeNull()
    expect(parseStart(undefined)).toBeNull()
  })
})

describe('parseLocked', () => {
  test('accepts a board of 20 rows and 10 columns', () => {
    const payload = { board: board(), cleared: 2 }
    expect(parseLocked(payload)).toEqual(payload)
  })

  test('accepts every known cell', () => {
    const full = board()
    full[19] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L', 'penalty', 'banked', null]
    expect(parseLocked({ board: full, cleared: 0 })).not.toBeNull()
  })

  test.each([
    ['a missing board', { cleared: 1 }],
    ['a board with 19 rows', { board: board().slice(1), cleared: 0 }],
    ['a row with 9 cells', { board: board().map((row, y) => (y === 3 ? row.slice(1) : row)), cleared: 0 }],
    ['an unknown cell', { board: board().map((row, y) => (y === 3 ? row.fill('X') : row)), cleared: 0 }],
    ['a row that is not a list', { board: board().map((row, y) => (y === 3 ? 'x'.repeat(WIDTH) : row)), cleared: 0 }],
    ['five lines', { board: board(), cleared: 5 }],
    ['a negative count', { board: board(), cleared: -1 }],
    ['a fraction', { board: board(), cleared: 1.5 }],
    ['a text count', { board: board(), cleared: '1' }],
  ])('refuses %s', (_, payload) => {
    expect(parseLocked(payload)).toBeNull()
  })
})

describe('parseMore', () => {
  test('needs a whole index that is not negative', () => {
    expect(parseMore({ from: 14 })).toEqual({ from: 14 })
    expect(parseMore({ from: -1 })).toBeNull()
    expect(parseMore({ from: 2.5 })).toBeNull()
    expect(parseMore({ from: 1e9 })).toBeNull()
    expect(parseMore({})).toBeNull()
  })
})

describe('parseZoneEnd', () => {
  test('accepts up to a whole board of cleared lines', () => {
    expect(parseZoneEnd({ board: board(), cleared: 20 })).toEqual({ board: board(), cleared: 20 })
    expect(parseZoneEnd({ board: board(), cleared: 0 })).not.toBeNull()
  })

  test.each([
    ['21 lines', { board: board(), cleared: 21 }],
    ['a negative count', { board: board(), cleared: -1 }],
    ['a fraction', { board: board(), cleared: 1.5 }],
    ['no board', { cleared: 3 }],
    ['a board with 19 rows', { board: board().slice(1), cleared: 3 }],
    ['nothing', null],
  ])('refuses %s', (_, payload) => {
    expect(parseZoneEnd(payload)).toBeNull()
  })
})
