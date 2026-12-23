export type Point = readonly [x: number, y: number, spread?: number]
export type Random = () => number

export const seeded = (seed: number): Random => {
  let state = seed | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const spreadOf = (random: Random, scale: number): number =>
  scale * (random() + random() + random() + random() - 2) * 1.2

export const swarm = (random: Random, side: -1 | 1, count: number): Point[] =>
  Array.from({ length: count }, () => {
    const t = random()
    return [
      side * (38 + 42 * t + 9 * Math.sin(t * 7)) + spreadOf(random, 7 + 6 * t),
      34 - 76 * t + 10 * Math.sin(t * 5 + side) + spreadOf(random, 7),
    ]
  })

export const shadow = (points: readonly Point[], glow: number, unit: 'vmin' | 'px' = 'vmin'): string =>
  points.map(([x, y, spread = 0]) => `${x.toFixed(2)}${unit} ${y.toFixed(2)}${unit} ${glow}px ${spread}px`).join()

export interface Layer {
  readonly size: number
  readonly color: string
  readonly shadow: string
}

const COLORS = ['#ffd98a', '#ff9d3a', '#fff3cf']
const SIDES = [-1, 1] as const

export const driftLayers = (random: Random): Layer[] => [
  ...SIDES.flatMap(side =>
    COLORS.map(color => ({ size: 2, color, shadow: shadow(swarm(random, side, 210), 1) })),
  ),
  ...SIDES.map(side => ({
    size: 4,
    color: '#ffc65c',
    shadow: shadow(
      swarm(random, side, 34).map(([x, y]): Point => [x, y, random() * 2]),
      9,
    ),
  })),
]

export const burstLayers = (random: Random, count: number, wide: number): Layer[] =>
  [0, 1, 2].map(k => ({
    size: 2 + k,
    color: k === 1 ? '#fff' : 'currentColor',
    shadow: shadow(
      Array.from({ length: count }, (): Point => {
        const angle = random() * Math.PI * 2
        const radius = (0.3 + random() * 0.7) * wide * (1 + k * 0.35)
        return [radius * Math.cos(angle) * 1.5, radius * Math.sin(angle) - wide * 0.2]
      }),
      k * 4,
    ),
  }))

export type Polygon = readonly (readonly [number, number])[]

export const inside = (polygon: Polygon, [x, y]: Point): boolean =>
  polygon.reduce((on, [ax, ay], index) => {
    const [bx, by] = polygon[(index + 1) % polygon.length] ?? [ax, ay]
    return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !on : on
  }, false)

const outline = (random: Random, polygon: Polygon, gap: number): Point[] =>
  polygon.flatMap(([ax, ay], index) => {
    const [bx, by] = polygon[(index + 1) % polygon.length] ?? [ax, ay]
    const steps = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / gap))
    return Array.from({ length: steps }, (_, step): Point => [
      ax + ((bx - ax) * step) / steps + spreadOf(random, 0.5),
      ay + ((by - ay) * step) / steps + spreadOf(random, 0.5),
    ])
  })

const interior = (random: Random, polygon: Polygon, tries: number): Point[] =>
  Array.from({ length: tries }, (): Point => [random() * 100, random() * 100]).filter(point => inside(polygon, point))

export const creatureLayers = (random: Random, polygon: Polygon): Layer[] => {
  const points = [...outline(random, polygon, 3), ...interior(random, polygon, 900)].map(
    ([x, y]): Point => [(x - 50) * 0.56, (y - 50) * 0.56],
  )
  return [
    { size: 2, color: 'currentColor', shadow: shadow(points, 1, 'px') },
    { size: 3, color: 'currentColor', shadow: shadow(points.filter((_, index) => index % 4 === 0), 6, 'px') },
    { size: 2, color: '#fff', shadow: shadow(points.filter((_, index) => index % 3 === 0), 0, 'px') },
  ]
}
