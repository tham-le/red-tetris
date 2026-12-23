import { describe, expect, test } from 'vitest'
import { Piece, PieceSequence } from './piece.ts'

const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

describe('Piece', () => {
  test('spawns in the middle, the square one column further right', () => {
    expect(new Piece('T').toSpawn()).toEqual({ type: 'T', x: 3, y: 0 })
    expect(new Piece('O').toSpawn()).toEqual({ type: 'O', x: 4, y: 0 })
  })
})

describe('PieceSequence', () => {
  test('every group of seven holds each piece once', () => {
    const list = new PieceSequence(seeded(1)).slice(0, 21)
    for (let bag = 0; bag < 3; bag++) {
      expect(list.slice(bag * 7, bag * 7 + 7).map(p => p.type).sort().join('')).toBe('IJLOSTZ')
    }
  })

  test('gives the same pieces for the same range, whenever it is asked', () => {
    const sequence = new PieceSequence(seeded(2))
    const first = sequence.slice(0, 14)
    sequence.slice(14, 40)
    expect(sequence.slice(0, 14)).toEqual(first)
    expect(sequence.slice(5, 9)).toEqual(first.slice(5, 9))
  })

  test('is shuffled and differs between games', () => {
    const a = new PieceSequence(seeded(3)).slice(0, 14).map(p => p.type).join('')
    const b = new PieceSequence(seeded(4)).slice(0, 14).map(p => p.type).join('')
    expect(a).not.toBe(b)
    expect(a).not.toBe('IOTSZJLIOTSZJL')
  })

  test('works with the default random source', () => {
    expect(new PieceSequence().slice(0, 7)).toHaveLength(7)
  })
})
