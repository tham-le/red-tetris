import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
}

const sizeOf = async (path: string): Promise<number | null> => {
  try {
    const info = await stat(path)
    return info.isFile() ? info.size : null
  } catch {
    return null
  }
}

const toFilePath = (root: string, url: string): string | null => {
  try {
    const path = resolve(root, `.${decodeURIComponent(url.split('?')[0] ?? '/')}`)
    return path === root || path.startsWith(root + sep) ? path : null
  } catch {
    return null
  }
}

const refuse = (res: ServerResponse, status: number): void => {
  res.writeHead(status).end()
}

export const serveStatic = (dir: string) => {
  const root = resolve(dir)
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return refuse(res, 405)
    const requested = toFilePath(root, req.url ?? '/')
    if (requested === null) return refuse(res, 400)

    const requestedSize = await sizeOf(requested)
    if (requestedSize === null && !req.headers.accept?.includes('text/html')) return refuse(res, 404)
    const path = requestedSize === null ? join(root, 'index.html') : requested
    const size = requestedSize ?? (await sizeOf(path))
    if (size === null) return refuse(res, 404)

    res.writeHead(200, {
      'Content-Type': CONTENT_TYPES[extname(path)] ?? 'application/octet-stream',
      'Content-Length': size,
      'X-Content-Type-Options': 'nosniff',
    })
    if (req.method === 'HEAD') {
      res.end()
      return
    }
    try {
      await pipeline(createReadStream(path), res)
    } catch (error) {
      console.warn('static file not fully sent:', path, error)
      res.destroy()
    }
  }
}
