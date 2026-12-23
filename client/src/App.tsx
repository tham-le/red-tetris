import { useEffect, type SubmitEvent } from 'react'
import { Link, Route, Routes, useNavigate, useParams } from 'react-router'
import { isName, NAME_PATTERN } from '../../shared/names.ts'
import { joinRoom, toggleMute } from './actions.ts'
import { Game } from './components/Game.tsx'
import { Lobby } from './components/Lobby.tsx'
import { Result } from './components/Result.tsx'
import { Sky } from './components/Sky.tsx'
import { useAppDispatch, useAppSelector } from './store.ts'

const Home = () => {
  const navigate = useNavigate()
  const join = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const [room, player] = ['room', 'player'].map(key => String(form.get(key)).trim())
    if (room && player && isName(room) && isName(player)) {
      navigate(`/${encodeURIComponent(room)}/${encodeURIComponent(player)}`)
    }
  }
  return (
    <form className="home" onSubmit={join}>
      <label>
        Room
        <input name="room" required pattern={NAME_PATTERN} maxLength={20} autoComplete="off" />
      </label>
      <label>
        Player name
        <input name="player" required pattern={NAME_PATTERN} maxLength={20} autoComplete="nickname" />
      </label>
      <button>Join</button>
    </form>
  )
}

const MuteButton = () => {
  const dispatch = useAppDispatch()
  const muted = useAppSelector(state => state.sound.muted)
  return (
    <button className="mute" onClick={() => dispatch(toggleMute())}>
      {muted ? 'Sound off' : 'Sound on'}
    </button>
  )
}

const Room = () => {
  const { room = '', player = '' } = useParams()
  const dispatch = useAppDispatch()
  const connection = useAppSelector(state => state.connection)
  const error = useAppSelector(state => state.room.error)
  const status = useAppSelector(state => state.room.state?.status ?? null)
  const playing = useAppSelector(state => state.game.state !== null)
  useEffect(() => dispatch(joinRoom(room, player)), [dispatch, room, player])
  return (
    <section>
      <div className="where">
        <h2>{room}</h2>
        <p>{player}</p>
      </div>
      {error !== null && (
        <p role="alert">
          {error} <Link to="/">Back</Link>
        </p>
      )}
      {error === null && status === null && <p role="status">{connection}</p>}
      {status === 'playing' && playing && <Game me={player.trim()} />}
      {status === 'over' && <Result me={player.trim()} />}
      {status !== null && !(status === 'playing' && playing) && <Lobby me={player.trim()} />}
    </section>
  )
}

export const App = () => (
  <>
    <Sky />
    <MuteButton />
    <main>
      <h1>Red Tetris</h1>
      <Routes>
        <Route path="/:room/:player" element={<Room />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </main>
  </>
)
