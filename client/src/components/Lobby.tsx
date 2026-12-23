import { useState } from 'react'
import type { Mode } from '../../../shared/protocol.ts'
import { startGame } from '../actions.ts'
import { useAppDispatch, useAppSelector } from '../store.ts'

const MODES: readonly { mode: Mode; label: string }[] = [
  { mode: 'classic', label: 'Classic' },
  { mode: 'zone', label: 'Zone' },
]

export const Lobby = ({ me }: { me: string }) => {
  const dispatch = useAppDispatch()
  const state = useAppSelector(store => store.room.state)
  const lastMode = useAppSelector(store => store.game.state?.mode ?? 'classic')
  const [mode, setMode] = useState<Mode>(lastMode)
  if (state === null) return null
  return (
    <section aria-label="Lobby" className="lobby">
      <h3>Players</h3>
      <ul>
        {state.players.map(name => (
          <li key={name}>
            {name}
            {name === state.host && <small> host</small>}
            {name === me && <small> you</small>}
          </li>
        ))}
      </ul>
      {state.host === me ? (
        <>
          <div role="group" aria-label="Mode" className="modes">
            {MODES.map(choice => (
              <button key={choice.mode} aria-pressed={mode === choice.mode} onClick={() => setMode(choice.mode)}>
                {choice.label}
              </button>
            ))}
          </div>
          <button onClick={() => dispatch(startGame(mode))}>Start</button>
        </>
      ) : (
        <p>Waiting for {state.host} to start</p>
      )}
    </section>
  )
}
