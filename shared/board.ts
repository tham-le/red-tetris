export const WIDTH = 10
export const HEIGHT = 20

export const columnHeights = (board: readonly (readonly unknown[])[]): number[] =>
  Array.from({ length: WIDTH }, (_, x) => {
    const top = board.findIndex(row => row[x] !== null)
    return top === -1 ? 0 : HEIGHT - top
  })
