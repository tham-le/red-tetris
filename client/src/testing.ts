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

export const fakeSound = (muted = false) => {
  const calls: string[] = []
  let current = muted
  return {
    calls,
    start: () => void calls.push('start'),
    stop: () => void calls.push('stop'),
    height: (rows: number) => void calls.push(`height ${rows}`),
    zone: (active: boolean) => void calls.push(`zone ${active}`),
    stage: (level: number) => void calls.push(`stage ${level}`),
    effect: (kind: string, lines = 0) => void calls.push(lines > 0 ? `effect ${kind} ${lines}` : `effect ${kind}`),
    setMuted: (value: boolean) => {
      current = value
      calls.push(`muted ${value}`)
    },
    isMuted: () => current,
  }
}
