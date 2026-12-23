import { HEIGHT } from '../../../shared/board.ts'
import { traitsOf } from '../creatures.ts'
import { useAppSelector } from '../store.ts'
import { Creature } from './Creature.tsx'

const NONE: number[] = Array<number>(10).fill(0)

export const Opponents = ({ me }: { me: string }) => {
  const room = useAppSelector(state => state.room.state)
  const spectrums = useAppSelector(state => state.game.spectrums)
  const names = room?.players.filter(name => name !== me) ?? []
  if (names.length === 0) return null
  return (
    <ul className="opponents" aria-label="Opponents">
      {names.map(name => {
        const { color, creature } = traitsOf(name)
        const out = room?.out.includes(name) === true
        return (
          <li key={name} className={out ? 'out' : ''} style={{ color }}>
            <Creature kind={creature} />
            <div className="name">
              {name}
              {out && ' (out)'}
            </div>
            <div className="spectrum" role="img" aria-label={`Spectrum of ${name}`}>
              {(spectrums[name] ?? NONE).map((height, column) => (
                <div key={column} style={{ height: `${(height / HEIGHT) * 100}%` }} />
              ))}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
