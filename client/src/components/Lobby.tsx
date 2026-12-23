import { startGame } from '../actions.ts'
import { useAppDispatch, useAppSelector } from '../store.ts'

export const Lobby = ({ me }: { me: string }) => {
  const dispatch = useAppDispatch()
  const state = useAppSelector(store => store.room.state)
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
        <button onClick={() => dispatch(startGame('classic'))}>Start</button>
      ) : (
        <p>Waiting for {state.host} to start</p>
      )}
    </section>
  )
}
