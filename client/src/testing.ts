import type { GameSocket } from './socket.ts'

type Handler = (payload?: unknown) => void

export const fakeSocket = () => {
  const handlers = new Map<string, Set<Handler>>()
  const sent: [string, unknown][] = []
  return {
    connected: false,
    sent,
    on: (event: string, handler: Handler) => void handlers.set(event, (handlers.get(event) ?? new Set()).add(handler)),
    off: (event: string, handler: Handler) => void handlers.get(event)?.delete(handler),
    emit: (event: string, payload?: unknown) => void sent.push([event, payload]),
    connect: () => {},
    disconnect: () => {},
    receive: (event: string, payload?: unknown) => handlers.get(event)?.forEach(handler => handler(payload)),
  }
}

export type FakeSocket = ReturnType<typeof fakeSocket>

export const asGameSocket = (socket: FakeSocket): GameSocket => socket as unknown as GameSocket
