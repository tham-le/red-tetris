import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { BrowserRouter } from 'react-router'
import { io } from 'socket.io-client'
import { App } from './App.tsx'
import { bindSocket } from './socket.ts'
import { createStore } from './store.ts'
import './style.css'

const socket = io({ autoConnect: false })
const store = createStore(socket)
bindSocket(socket, store)

createRoot(document.getElementById('root')!).render(
  <Provider store={store}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </Provider>,
)
