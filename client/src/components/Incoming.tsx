import { HEIGHT } from '../../../shared/board.ts'
import { useAppSelector } from '../store.ts'

export const Incoming = () => {
  const rows = useAppSelector(state => state.game.state?.penalty ?? 0)
  return (
    <div className="incoming" role="img" aria-label={`Incoming penalty rows: ${rows}`}>
      {Array.from({ length: Math.min(rows, HEIGHT) }, (_, row) => (
        <div key={row} className="cell penalty" />
      ))}
    </div>
  )
}
