import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import type { Connect, Plugin } from 'vite'

/** Folders searched for exports: the project root, where the first one was dropped, and chats/. */
const FOLDERS = ['.', 'chats']

function findExports(root: string): Map<string, string> {
  const found = new Map<string, string>()
  for (const folder of FOLDERS) {
    const directory = join(root, folder)
    if (!existsSync(directory)) continue
    for (const name of readdirSync(directory)) {
      if (/\.zip$/i.test(name) || (folder === 'chats' && /\.txt$/i.test(name))) found.set(name, join(directory, name))
    }
  }
  return found
}

function sendRange(request: IncomingMessage, response: ServerResponse, path: string) {
  const { size } = statSync(path)
  const match = /^bytes=(\d+)-(\d+)$/.exec(request.headers.range ?? '')
  const start = Number(match?.[1] ?? 0)
  const end = Math.min(Number(match?.[2] ?? size - 1), size - 1)
  if (start > end) {
    response.writeHead(416, { 'Content-Range': `bytes */${size}` }).end()
    return
  }
  response.writeHead(match ? 206 : 200, {
    'Content-Type': 'application/octet-stream',
    'Content-Length': end - start + 1,
    'Content-Range': `bytes ${start}-${end}/${size}`,
    'Cache-Control': 'no-store',
  })
  createReadStream(path, { start, end })
    .on('error', () => response.destroy())
    .pipe(response)
}

/**
 * Serves exports to the app on this machine, in byte ranges, so a 3 GB zip is never read
 * whole. Only files found by `findExports` can be requested, so no path can escape.
 */
export function chatExports(): Plugin {
  const middleware =
    (root: string): Connect.NextHandleFunction =>
    (request, response, next) => {
      const url = new URL(request.url ?? '/', 'http://localhost')
      if (!url.pathname.startsWith('/api/exports')) return next()
      const exports = findExports(root)
      if (url.pathname === '/api/exports') {
        const list = [...exports].map(([name, path]) => ({ name, size: statSync(path).size }))
        response.setHeader('Content-Type', 'application/json')
        response.end(JSON.stringify(list))
        return
      }
      const path = exports.get(decodeURIComponent(url.pathname.slice('/api/exports/'.length)))
      if (path) sendRange(request, response, path)
      else response.writeHead(404).end()
    }
  return {
    name: 'chat-exports',
    configureServer: (server) => void server.middlewares.use(middleware(server.config.root)),
    configurePreviewServer: (server) => void server.middlewares.use(middleware(server.config.root)),
  }
}
