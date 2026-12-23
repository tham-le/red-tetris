import { describe, expect, test } from 'vitest'
import { HEIGHT, WIDTH } from '../shared/board.ts'
import type { Board } from '../shared/protocol.ts'
import { Player } from './player.ts'

const board = (height = 0): Board =>
  Array.from({ length: HEIGHT }, (_, y) => Array(WIDTH).fill(y >= HEIGHT - height ? 'I' : null))

describe('Player', () => {
  test('starts alive with a flat spectrum', () => {
    const player = new Player('s1', 'tham')
    expect(player).toMatchObject({ id: 's1', name: 'tham', alive: true, locks: 0 })
    expect(player.heights).toEqual(Array(WIDTH).fill(0))
  })

  test('takes the spectrum from the reported board', () => {
    const player = new Player('s1', 'tham')
    expect(player.accept(board(3), 0, 0)).toBe(true)
    expect(player.heights).toEqual(Array(WIDTH).fill(3))
    expect(player.locks).toBe(1)
  })

  test('refuses more cleared lines than the pieces can make', () => {
    const player = new Player('s1', 'tham')
    expect(player.accept(board(), 4, 0)).toBe(false)
    expect(player.accept(board(), 1, 1)).toBe(false)
    expect(player.accept(board(), 0, 2)).toBe(true)
    expect(player.accept(board(), 0, 3)).toBe(true)
    expect(player.accept(board(), 1, 4)).toBe(true)
    expect(player.lines).toBe(1)
    expect(player.accept(board(), 1, 5)).toBe(false)
  })

  test('refuses locks that arrive faster than a person can play', () => {
    const player = new Player('s1', 'tham')
    const accepted = Array.from({ length: 30 }, (_, i) => player.accept(board(), 0, i)).filter(Boolean)
    expect(accepted).toHaveLength(25)
    expect(player.accept(board(), 0, 1100)).toBe(true)
  })

  test('limits how far ahead pieces are handed out', () => {
    const player = new Player('s1', 'tham')
    player.served = 14
    expect(player.allowance()).toBe(14)
    player.accept(board(), 0, 0)
    expect(player.allowance()).toBe(15)
    player.served = 100
    expect(player.allowance()).toBe(0)
  })

  test('reset brings a new round back to the start', () => {
    const player = new Player('s1', 'tham')
    player.accept(board(2), 0, 0)
    player.alive = false
    player.served = 14
    player.reset()
    expect(player).toMatchObject({ alive: true, locks: 0, lines: 0, served: 0 })
    expect(player.heights).toEqual(Array(WIDTH).fill(0))
  })
})
