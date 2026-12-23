import type { Polygon } from './particles.ts'

export const COLORS = ['#35e8de', '#ffd76a', '#ff7f9f', '#8cf3ff', '#b69cff', '#8affb0']

export const CREATURES: readonly Polygon[] = [
  [[52, 13], [60, 15], [68, 21], [99, 37], [97, 40], [86, 46], [74, 46], [64, 37], [58, 30], [58, 40], [63, 52], [64, 64], [55, 77], [40, 82], [20, 81], [2, 86], [8, 74], [18, 62], [32, 54], [43, 47], [47, 38], [43, 26], [45, 17]],
  [[3, 50], [22, 30], [52, 20], [80, 38], [97, 22], [97, 78], [80, 62], [52, 80], [22, 70]],
  [[50, 50], [22, 12], [4, 28], [8, 60], [30, 72], [50, 56], [70, 72], [92, 60], [96, 28], [78, 12]],
]

export const traitsOf = (name: string): { color: string; creature: number } => {
  const hash = [...name].reduce((sum, char) => (sum * 31 + (char.codePointAt(0) ?? 0)) >>> 0, 7)
  return { color: COLORS[hash % COLORS.length] ?? '#fff', creature: (hash >>> 3) % CREATURES.length }
}
