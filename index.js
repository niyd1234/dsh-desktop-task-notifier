/**
 * Host half of dsh-task-notifier.
 *
 * The renderer cannot draw outside its own window, so this bridge asks a tiny
 * PowerShell/WPF helper to place a polished, click-through-free card above the
 * Windows taskbar. Clicks travel back over this plugin's Server-Sent Events
 * stream and the renderer opens the matching DSH session.
 */
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'dsh-task-notifier'
export const inject = ['webServer']

const PREFIX = '/dsh-task-notifier-api'
const BODY_LIMIT = 64 * 1024
const OVERLAY_LIFETIME = 9000
const ATTENTION_LIFETIME = 12000
const SLOT_HEIGHT = 146
const CLICK_RESULT_TTL = 30000
const SCRIPT_PATH = fileURLToPath(new URL('./overlay.ps1', import.meta.url))
const POWERSHELL = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')

function sendJson(res, status, value) {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

async function readJson(req) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > BODY_LIMIT) throw new Error('request body too large')
    chunks.push(buffer)
  }
  if (size === 0) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function text(value, max) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : ''
}

export function apply(ctx) {
  const clients = new Set()
  const overlays = new Map()
  const clickResults = new Map()
  let disposed = false

  function broadcast(event, data) {
    const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
    for (const client of Array.from(clients)) {
      try {
        client.res.write(frame)
      } catch {
        clients.delete(client)
      }
    }
  }

  function closeBridge() {
    if (disposed) return
    disposed = true
    for (const client of clients) {
      clearInterval(client.ping)
      try {
        client.res.end()
      } catch {
        // The renderer may already have gone away.
      }
    }
    clients.clear()
    for (const result of clickResults.values()) clearTimeout(result.timer)
    clickResults.clear()
    for (const overlay of overlays.values()) {
      clearTimeout(overlay.guard)
      try {
        overlay.child.kill()
      } catch {
        // Already exited.
      }
      if (overlay.payloadPath) unlink(overlay.payloadPath).catch(() => {})
    }
    overlays.clear()
  }

  function rememberClick(id, sessionId) {
    const existing = clickResults.get(id)
    if (existing !== undefined) clearTimeout(existing.timer)
    const timer = setTimeout(() => clickResults.delete(id), CLICK_RESULT_TTL)
    timer.unref?.()
    clickResults.set(id, { sessionId, timer })
  }

  async function notify(req, res) {
    let body
    try {
      body = await readJson(req)
    } catch {
      sendJson(res, 400, { shown: false, reason: 'bad-request' })
      return
    }
    if (disposed) {
      sendJson(res, 503, { shown: false, reason: 'disposed' })
      return
    }
    if (process.platform !== 'win32' || !existsSync(POWERSHELL) || !existsSync(SCRIPT_PATH)) {
      sendJson(res, 200, { shown: false, reason: 'unsupported' })
      return
    }

    const sessionId = text(body.sessionId, 240)
    if (sessionId.length === 0) {
      sendJson(res, 400, { shown: false, reason: 'missing-session' })
      return
    }
    const status = body.status === 'failed' ? 'failed' : body.status === 'attention' ? 'attention' : 'completed'
    const durationMs = status === 'attention' ? ATTENTION_LIFETIME : OVERLAY_LIFETIME
    const id = randomUUID()
    const occupied = new Set(Array.from(overlays.values(), overlay => overlay.slot))
    let slot = 0
    while (occupied.has(slot)) slot += 1

    const payload = {
      id,
      status,
      eyebrow: text(body.eyebrow, 80),
      title: text(body.title, 160),
      message: text(body.message, 120),
      sound: body.sound === true,
      durationMs,
      offsetY: slot * SLOT_HEIGHT,
    }
    const payloadPath = join(tmpdir(), `dsh-task-notifier-${process.pid}-${id}.json`)
    let child
    try {
      await writeFile(payloadPath, JSON.stringify(payload), 'utf8')
      child = spawn(POWERSHELL, [
        '-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden',
        '-File', SCRIPT_PATH, '-Payload', payloadPath,
      ], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (error) {
      unlink(payloadPath).catch(() => {})
      console.warn('[dsh-task-notifier] could not start the desktop overlay', error)
      sendJson(res, 200, { shown: false, reason: 'spawn-failed' })
      return
    }

    const overlay = { child, slot, guard: undefined, payloadPath }
    overlays.set(id, overlay)
    overlay.guard = setTimeout(() => {
      try {
        child.kill()
      } catch {
        // Already exited.
      }
    }, OVERLAY_LIFETIME + 15000)
    overlay.guard.unref?.()

    let stdout = ''
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      stdout += chunk
      let newline = stdout.indexOf('\n')
      while (newline !== -1) {
        const line = stdout.slice(0, newline).trim()
        stdout = stdout.slice(newline + 1)
        if (line === `TNT_CLICK ${id}`) {
          rememberClick(id, sessionId)
          broadcast('open-session', { sessionId, clickId: id })
        }
        newline = stdout.indexOf('\n')
      }
    })

    let stderr = ''
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk) => {
      if (stderr.length < 4000) stderr += chunk
    })
    child.on('error', (error) => {
      console.warn('[dsh-task-notifier] desktop overlay process error', error)
    })
    child.on('exit', (code) => {
      clearTimeout(overlay.guard)
      overlays.delete(id)
      unlink(payloadPath).catch(() => {})
      if (code !== 0 && code !== null) {
        console.warn('[dsh-task-notifier] desktop overlay failed to start', code, stderr.slice(0, 1000))
      }
    })

    sendJson(res, 200, { shown: true, id })
  }

  function handler(req, res) {
    const url = new URL(req.url ?? '/', 'http://dsh-task-notifier.invalid')
    if (url.pathname === `${PREFIX}/events` && req.method === 'GET') {
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        'connection': 'keep-alive',
        'x-accel-buffering': 'no',
      })
      res.write('retry: 2500\n\n')
      const client = { res, ping: undefined }
      client.ping = setInterval(() => {
        try {
          res.write(': ping\n\n')
        } catch {
          // Closed below.
        }
      }, 20000)
      client.ping.unref?.()
      clients.add(client)
      res.on('close', () => {
        clearInterval(client.ping)
        clients.delete(client)
      })
      return
    }
    if (url.pathname === `${PREFIX}/notify` && req.method === 'POST') {
      void notify(req, res).catch((error) => {
        console.warn('[dsh-task-notifier] desktop overlay request failed', error)
        try {
          sendJson(res, 500, { shown: false, reason: 'internal-error' })
        } catch {
          // Response may already be closed.
        }
      })
      return
    }
    if (url.pathname === `${PREFIX}/clicked` && req.method === 'GET') {
      const id = url.searchParams.get('id') ?? ''
      const result = clickResults.get(id)
      if (result === undefined) {
        sendJson(res, 200, { clicked: false })
      } else {
        sendJson(res, 200, { clicked: true, sessionId: result.sessionId })
      }
      return
    }
    sendJson(res, 404, { error: 'not-found' })
  }

  ctx.effect(() => {
    let dispose
    try {
      dispose = ctx.webServer.register({ kind: 'prefix', path: PREFIX, auth: 'required', handler })
    } catch (error) {
      console.warn('[dsh-task-notifier] could not register the desktop overlay endpoint', error)
      return () => {}
    }
    return () => {
      closeBridge()
      try {
        dispose?.()
      } catch {
        // The web server may already be shutting down.
      }
    }
  }, 'task-notifier: desktop overlay bridge')
}
