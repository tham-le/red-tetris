import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { BrowserRouter } from 'react-router'
import { io } from 'socket.io-client'
import { App } from './App.tsx'
import { bindSocket } from './socket.ts'
import { createStore } from './store.ts'
import './style.css'

const store = createStore()
bindSocket(io(), store)

createRoot(document.getElementById('root')!).render(
  <Provider store={store}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </Provider>,
)
