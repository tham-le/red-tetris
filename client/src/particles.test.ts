import { describe, expect, test } from 'vitest'
import { burstLayers, driftLayers, seeded, shadow, swarm } from './particles.ts'

describe('seeded', () => {
  test('gives the same numbers for the same seed, always in [0, 1)', () => {
    const [a, b] = [seeded(7), seeded(7)]
    const numbers = Array.from({ length: 50 }, () => a())
    expect(numbers).toEqual(Array.from({ length: 50 }, () => b()))
    expect(numbers.every(n => n >= 0 && n < 1)).toBe(true)
    expect(new Set(numbers).size).toBe(50)
  })

  test('gives other numbers for another seed', () => {
    expect(seeded(1)()).not.toBe(seeded(2)())
  })
})

describe('swarm', () => {
  test('makes the asked number of points on the asked side of the screen centre', () => {
    const left = swarm(seeded(1), -1, 100)
    const right = swarm(seeded(1), 1, 100)
    expect(left).toHaveLength(100)
    expect(left.filter(([x]) => x < 0).length).toBeGreaterThan(95)
    expect(right.filter(([x]) => x > 0).length).toBeGreaterThan(95)
  })
})

describe('shadow', () => {
  test('writes one box-shadow entry per point, with an optional spread', () => {
    expect(shadow([[1, 2], [3.456, -1, 2]], 3)).toBe('1.00vmin 2.00vmin 3px 0px,3.46vmin -1.00vmin 3px 2px')
  })
})

describe('driftLayers', () => {
  test('has 4 layers on each side, the same ones every time for a seed', () => {
    const sides = driftLayers(seeded(7))
    expect(sides.map(layers => layers.length)).toEqual([4, 4])
    expect(driftLayers(seeded(7))).toEqual(sides)
    expect(sides[0]?.[0]?.shadow.split('vmin').length).toBeGreaterThan(400)
  })
})

describe('burstLayers', () => {
  test('has 3 layers of growing size, one dot per count, around the centre', () => {
    const layers = burstLayers(seeded(3), 20, 10)
    expect(layers.map(layer => layer.size)).toEqual([2, 3, 4])
    expect(layers.map(layer => layer.shadow.split(',').length)).toEqual([20, 20, 20])
    expect(layers[1]?.color).toBe('#fff')
  })
})
