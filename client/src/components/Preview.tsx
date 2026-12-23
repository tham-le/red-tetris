import type { PieceType } from '../../../shared/protocol.ts'
import { SHAPES } from '../engine.ts'

export const Preview = ({ type }: { type: PieceType }) => {
  const rows = SHAPES[type].filter(row => row.some(Boolean))
  return (
    <div className="preview" role="img" aria-label={`Next piece ${type}`} style={{ '--columns': rows[0]?.length } as object}>
      {rows.flatMap((row, y) => row.map((filled, x) => <div key={`${y}-${x}`} className={filled ? `cell ${type}` : ''} />))}
    </div>
  )
}
