import { HEIGHT } from '../../../shared/board.ts'
import { useAppSelector } from '../store.ts'

const NONE: number[] = Array<number>(10).fill(0)

export const Opponents = ({ me }: { me: string }) => {
  const room = useAppSelector(state => state.room.state)
  const spectrums = useAppSelector(state => state.game.spectrums)
  const names = room?.players.filter(name => name !== me) ?? []
  if (names.length === 0) return null
  return (
    <ul className="opponents" aria-label="Opponents">
      {names.map(name => (
        <li key={name} className={room?.out.includes(name) ? 'out' : ''}>
          <div>{name}{room?.out.includes(name) && ' (out)'}</div>
          <div className="spectrum" role="img" aria-label={`Spectrum of ${name}`}>
            {(spectrums[name] ?? NONE).map((height, column) => (
              <div key={column} style={{ height: `${(height / HEIGHT) * 100}%` }} />
            ))}
          </div>
        </li>
      ))}
    </ul>
  )
}
