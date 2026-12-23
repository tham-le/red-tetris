import { expect, test } from 'vitest'
import { HEIGHT, WIDTH, columnHeights } from './board.ts'

const empty = () => Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(null))

test('an empty board has no height', () => {
  expect(columnHeights(empty())).toEqual(Array(WIDTH).fill(0))
})

test('the height of a column is its highest block, holes included', () => {
  const board = empty()
  board[19]![0] = 'I'
  board[16]![3] = 'T'
  board[0]![9] = 'penalty'
  expect(columnHeights(board)).toEqual([1, 0, 0, 4, 0, 0, 0, 0, 0, 20])
})
