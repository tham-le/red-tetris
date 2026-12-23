import type { SubmitEvent } from 'react'
import { useSelector } from 'react-redux'
import { Route, Routes, useNavigate, useParams } from 'react-router'
import type { RootState } from './store.ts'

const Home = () => {
  const navigate = useNavigate()
  const join = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const [room, player] = ['room', 'player'].map(key => encodeURIComponent(String(form.get(key)).trim()))
    if (room && player) navigate(`/${room}/${player}`)
  }
  return (
    <form onSubmit={join}>
      <label>
        Room
        <input name="room" required maxLength={20} autoComplete="off" />
      </label>
      <label>
        Player name
        <input name="player" required maxLength={20} autoComplete="nickname" />
      </label>
      <button>Join</button>
    </form>
  )
}

const Room = () => {
  const { room, player } = useParams()
  const connection = useSelector((state: RootState) => state.connection)
  return (
    <section>
      <h2>{room}</h2>
      <p>{player}</p>
      <p role="status">{connection}</p>
    </section>
  )
}

export const App = () => (
  <main>
    <h1>Red Tetris</h1>
    <Routes>
      <Route path="/:room/:player" element={<Room />} />
      <Route path="*" element={<Home />} />
    </Routes>
  </main>
)
