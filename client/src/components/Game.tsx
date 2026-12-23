import { useGravity, useKeys, useZoneTimer } from '../hooks.ts'
import { useAppSelector } from '../store.ts'
import { Bursts } from './Bursts.tsx'
import { Field } from './Field.tsx'
import { Incoming } from './Incoming.tsx'
import { Opponents } from './Opponents.tsx'
import { Preview } from './Preview.tsx'
import { Stats } from './Stats.tsx'
import { ZoneCount } from './ZoneCount.tsx'
import { ZoneRing } from './ZoneRing.tsx'

export const Game = ({ me }: { me: string }) => {
  useKeys()
  useGravity()
  useZoneTimer()
  const game = useAppSelector(state => state.game.state)
  const next = game?.pieces[game.next]
  return (
    <section aria-label="Game" className="game" data-zone={game !== null && game.zoneLeft > 0 ? 1 : 0} data-stage={game?.stage ?? 0}>
      <aside className="side left">
        <Stats />
        <ZoneRing />
        {game?.held != null && <Preview type={game.held} label="Held piece" />}
        {game?.status === 'lost' && <p role="status">You are out. The others are still playing.</p>}
        <p>Left and right move, up turns, down drops one row, space drops all the way.</p>
        {game?.mode === 'zone' && <p>C holds the piece. Z starts the Zone once the meter is full.</p>}
      </aside>
      <div className="well">
        <div className="halo" />
        <Field />
        <Incoming />
        <Bursts />
        <ZoneCount />
      </div>
      <aside className="side right">
        {next !== undefined && <Preview type={next.type} label="Next piece" />}
        <Opponents me={me} />
      </aside>
    </section>
  )
}
