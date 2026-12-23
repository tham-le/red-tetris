import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { io as connect } from 'socket.io-client'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { createApp } from './app.ts'

let base: string
let port: number
let dir: string
let app: ReturnType<typeof createApp>

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'red-tetris-'))
  const dist = join(dir, 'dist')
  await mkdir(dist)
  await writeFile(join(dir, 'secret.txt'), 'secret')
  await writeFile(join(dist, 'index.html'), '<p>page</p>')
  await writeFile(join(dist, 'bundle.js'), 'let a')
  app = createApp(dist)
  await new Promise<void>(done => app.http.listen(0, '127.0.0.1', done))
  port = (app.http.address() as AddressInfo).port
  base = `http://127.0.0.1:${port}`
})

afterAll(async () => {
  await app.io.close()
  await rm(dir, { recursive: true })
})

const rawStatus = (path: string) =>
  new Promise<number | undefined>((done, fail) => {
    request({ host: '127.0.0.1', port, path, headers: { accept: 'text/html' } }, res => {
      res.resume()
      done(res.statusCode)
    }).on('error', fail).end()
  })

test('serves the bundle with its content type', async () => {
  const res = await fetch(`${base}/bundle.js`)
  expect(res.headers.get('content-type')).toContain('text/javascript')
  expect(res.headers.get('content-length')).toBe('5')
  expect(await res.text()).toBe('let a')
})

test('serves the page for a room url, even with a dot in the name', async () => {
  const res = await fetch(`${base}/room/player.one`, { headers: { accept: 'text/html' } })
  expect(res.headers.get('content-length')).toBe('11')
  expect(await res.text()).toBe('<p>page</p>')
})

test('answers 404 for a missing asset and 405 for a post', async () => {
  expect((await fetch(`${base}/missing.webp`)).status).toBe(404)
  expect((await fetch(base, { method: 'POST' })).status).toBe(405)
})

test('answers a head request without a body', async () => {
  const res = await fetch(`${base}/bundle.js`, { method: 'HEAD' })
  expect(res.status).toBe(200)
  expect(res.headers.get('content-length')).toBe('5')
  expect(await res.text()).toBe('')
})

test('refuses paths outside the public folder and broken encodings', async () => {
  expect(await rawStatus('/../secret.txt')).toBe(400)
  expect(await rawStatus('/%2e%2e%2fsecret.txt')).toBe(400)
  expect(await rawStatus('/%zz')).toBe(400)
})

test('accepts a socket.io connection', async () => {
  const socket = connect(base)
  await new Promise<void>((done, fail) => socket.on('connect', done).on('connect_error', fail))
  expect(socket.connected).toBe(true)
  socket.disconnect()
})
