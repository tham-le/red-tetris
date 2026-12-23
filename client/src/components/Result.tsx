import { useAppSelector } from '../store.ts'

export const Result = ({ me }: { me: string }) => {
  const winner = useAppSelector(state => state.room.winner)
  const text = winner === null ? 'Game over' : winner === me ? 'You win' : `${winner} wins`
  return <h3 role="status" className="result">{text}</h3>
}
