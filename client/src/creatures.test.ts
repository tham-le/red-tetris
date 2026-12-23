import { describe, expect, test } from 'vitest'
import { COLORS, CREATURES, traitsOf } from './creatures.ts'
import { creatureLayers, inside, seeded } from './particles.ts'

describe('traitsOf', () => {
  test('always gives the same colour and creature to a name', () => {
    expect(traitsOf('vega')).toEqual(traitsOf('vega'))
  })

  test('picks a known colour and creature, and not the same for everybody', () => {
    const names = ['tham', 'vega', 'orion', 'nova', 'lyra', 'atlas', 'rigel', 'deneb']
    const traits = names.map(traitsOf)
    expect(traits.every(({ color, creature }) => COLORS.includes(color) && creature >= 0 && creature < CREATURES.length)).toBe(true)
    expect(new Set(traits.map(trait => trait.color)).size).toBeGreaterThan(2)
    expect(new Set(traits.map(trait => trait.creature)).size).toBeGreaterThan(1)
  })
})

describe('inside', () => {
  const square = [[10, 10], [90, 10], [90, 90], [10, 90]] as const

  test('tells points in the polygon from points outside', () => {
    expect(inside(square, [50, 50])).toBe(true)
    expect(inside(square, [5, 50])).toBe(false)
    expect(inside(square, [50, 95])).toBe(false)
  })
})

describe('creatureLayers', () => {
  test.each(CREATURES.map((polygon, kind) => [kind, polygon] as const))('creature %i is made of hundreds of dots', (kind, polygon) => {
    const layers = creatureLayers(seeded(kind + 1), polygon)
    expect(layers).toHaveLength(3)
    expect(layers[0]?.shadow.split('px,').length).toBeGreaterThan(200)
    expect(layers[0]?.shadow).toContain('px ')
  })
})
