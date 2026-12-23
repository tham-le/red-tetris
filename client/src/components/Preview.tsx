import type { PieceType } from '../../../shared/protocol.ts'
import { SHAPES } from '../engine.ts'

export const Preview = ({ type, label }: { type: PieceType; label: string }) => {
  const rows = SHAPES[type].filter(row => row.some(Boolean))
  return (
    <div className="preview" role="img" aria-label={`${label} ${type}`} style={{ '--columns': rows[0]?.length } as object}>
      {rows.flatMap((row, y) => row.map((filled, x) => <div key={`${y}-${x}`} className={filled ? `cell ${type}` : ''} />))}
    </div>
  )
}
