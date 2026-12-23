import { createServer } from 'node:http'
import { Server } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents } from '../shared/protocol.ts'
import { attachRooms } from './rooms.ts'
import { serveStatic } from './static.ts'

export const createApp = (publicDir: string) => {
  const http = createServer(serveStatic(publicDir))
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(http, { serveClient: false })
  attachRooms(io)
  return { http, io }
}
