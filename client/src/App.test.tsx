import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, test } from 'vitest'
import { App } from './App.tsx'
import { bindSocket } from './socket.ts'
import { createStore } from './store.ts'

const show = (url: string) => {
  const store = createStore()
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[url]}>
        <App />
      </MemoryRouter>
    </Provider>,
  )
  return store
}

afterEach(cleanup)

test('the join form opens the room url', () => {
  show('/')
  fireEvent.change(screen.getByLabelText('Room'), { target: { value: 'a b/c' } })
  fireEvent.change(screen.getByLabelText('Player name'), { target: { value: 'tham' } })
  fireEvent.click(screen.getByRole('button', { name: 'Join' }))
  expect(screen.getByRole('heading', { name: 'a b/c' })).toBeTruthy()
  expect(screen.getByText('tham')).toBeTruthy()
})

test('blank names stay on the form', () => {
  show('/')
  fireEvent.change(screen.getByLabelText('Room'), { target: { value: '  ' } })
  fireEvent.submit(screen.getByRole('button', { name: 'Join' }).closest('form')!)
  expect(screen.getByLabelText('Room')).toBeTruthy()
})

test('the room shows the connection state', () => {
  const store = show('/room/tham')
  const handlers = new Map<string, () => void>()
  const socket = { on: (event: string, handler: () => void) => handlers.set(event, handler) }
  bindSocket(socket as never, store)
  const status = () => screen.getByRole('status').textContent
  expect(status()).toBe('connecting')
  act(() => handlers.get('connect')?.())
  expect(status()).toBe('online')
  act(() => handlers.get('disconnect')?.())
  expect(status()).toBe('offline')
  act(() => handlers.get('connect')?.())
  act(() => handlers.get('connect_error')?.())
  expect(status()).toBe('offline')
})
