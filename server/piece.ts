import type { PieceSpawn, PieceType } from '../shared/protocol.ts'

const TYPES: readonly PieceType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L']

export class Piece {
  readonly type: PieceType

  constructor(type: PieceType) {
    this.type = type
  }

  toSpawn(): PieceSpawn {
    return { type: this.type, x: this.type === 'O' ? 4 : 3, y: 0 }
  }
}

export class PieceSequence {
  private readonly pieces: Piece[] = []
  private readonly random: () => number

  constructor(random: () => number = Math.random) {
    this.random = random
  }

  slice(from: number, to: number): PieceSpawn[] {
    while (this.pieces.length < to) this.pieces.push(...this.shuffledBag())
    return this.pieces.slice(from, to).map(piece => piece.toSpawn())
  }

  private shuffledBag(): Piece[] {
    const types = [...TYPES]
    for (let i = types.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1))
      ;[types[i], types[j]] = [types[j] as PieceType, types[i] as PieceType]
    }
    return types.map(type => new Piece(type))
  }
}
