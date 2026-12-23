import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { BrowserRouter } from 'react-router'
import { io } from 'socket.io-client'
import { App } from './App.tsx'
import { bindSocket } from './socket.ts'
import { createSound } from './sound.ts'
import { createStore } from './store.ts'
import './style.css'

const socket = io({ autoConnect: false })
const sound = createSound({
  createAudio: () => new Audio(),
  createContext: () => new AudioContext(),
  storage: localStorage,
  events: window,
  root: document.documentElement.style,
})
const store = createStore(socket, sound)
bindSocket(socket, store)

createRoot(document.getElementById('root')!).render(
  <Provider store={store}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </Provider>,
)
