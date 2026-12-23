import { useAppSelector } from '../store.ts'

export const ZoneCount = () => {
  const rows = useAppSelector(state => {
    const game = state.game.state
    return game === null || game.zoneLeft <= 0 ? 0 : game.board.filter(row => row.every(cell => cell === 'banked')).length
  })
  if (rows === 0) return null
  return (
    <p className="count" role="status">
      <b>{rows}</b>
      {rows > 1 ? 'LINES' : 'LINE'}
    </p>
  )
}
