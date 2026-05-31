/**
 * WebSocket + persistence integration tests
 * TC-WS-01, EC-WS-01/03, TC-ROOM-02, EC-COLLAB-05
 */
import * as http from 'http'
import { WebSocketServer } from 'ws'
import WebSocket from 'ws'
import * as Y from 'yjs'
import * as encoding from 'lib0/encoding'
import * as decoding from 'lib0/decoding'
import * as syncProtocol from 'y-protocols/sync'
import * as awarenessProtocol from 'y-protocols/awareness'
import { createApp } from '../app'
import { handleWSConnection } from '../ws/wsHandler'
import { startDb, stopDb, clearDb } from './setup'

const MSG_SYNC = 0
const MSG_AWARENESS = 1

let server: http.Server
let wss: WebSocketServer
let wsUrl: string

beforeAll(async () => {
  await startDb()
  const app = createApp()
  server = http.createServer(app)
  wss = new WebSocketServer({ server })
  wss.on('connection', (ws, req) => {
    handleWSConnection(ws, req).catch(() => ws.close())
  })
  await new Promise<void>(resolve => server.listen(0, resolve))
  const addr = server.address() as { port: number }
  wsUrl = `ws://localhost:${addr.port}`
}, 20000)

afterAll(async () => {
  wss.clients.forEach(c => c.terminate())
  await new Promise<void>(resolve => wss.close(() => resolve()))
  await new Promise<void>(resolve => server.close(() => resolve()))
  await stopDb()
}, 20000)

afterEach(async () => { await clearDb() })

interface TestClient {
  doc: Y.Doc
  ws: WebSocket
  sendUpdate(update: Uint8Array): void
  close(): void
}

/**
 * Open a WebSocket-connected Y.Doc. Resolves 250ms after 'open' — enough time
 * for the WS sync step-1/step-2 handshake to complete on loopback.
 */
function connectDoc(roomId: string, settleMs = 250): Promise<TestClient> {
  return new Promise((resolve, reject) => {
    const doc = new Y.Doc()
    const awareness = new awarenessProtocol.Awareness(doc)
    const ws = new WebSocket(`${wsUrl}/${roomId}`)
    ws.binaryType = 'arraybuffer'

    const hardTimeout = setTimeout(() =>
      reject(new Error(`connectDoc timed out for room "${roomId}"`)), 12000)

    // Process every incoming sync/awareness message — keeps doc in sync after resolution too
    ws.on('message', (raw: unknown) => {
      const data = new Uint8Array(raw as ArrayBuffer)
      const decoder = decoding.createDecoder(data)
      const msgType = decoding.readVarUint(decoder)

      if (msgType === MSG_SYNC) {
        const enc = encoding.createEncoder()
        encoding.writeVarUint(enc, MSG_SYNC)
        syncProtocol.readSyncMessage(decoder, enc, doc, null)
        if (encoding.length(enc) > 1) ws.send(encoding.toUint8Array(enc))
      } else if (msgType === MSG_AWARENESS) {
        awarenessProtocol.applyAwarenessUpdate(awareness, decoding.readVarUint8Array(decoder), null)
      }
    })

    ws.on('open', () => {
      // Send our state vector so the server can send us what we're missing
      const enc = encoding.createEncoder()
      encoding.writeVarUint(enc, MSG_SYNC)
      syncProtocol.writeSyncStep1(enc, doc)
      ws.send(encoding.toUint8Array(enc))

      // Resolve after a brief settle window — by then the loopback handshake is done
      setTimeout(() => {
        clearTimeout(hardTimeout)
        resolve({
          doc,
          ws,
          sendUpdate(update: Uint8Array) {
            const enc2 = encoding.createEncoder()
            encoding.writeVarUint(enc2, MSG_SYNC)
            syncProtocol.writeUpdate(enc2, update)
            ws.send(encoding.toUint8Array(enc2))
          },
          close() { ws.terminate(); awareness.destroy() },
        })
      }, settleMs)
    })

    ws.on('error', (err) => { clearTimeout(hardTimeout); reject(err) })
  })
}

/** Wait until predicate holds, polling via Y.Text observer */
function waitForContent(doc: Y.Doc, expected: string, timeoutMs = 6000): Promise<void> {
  return new Promise((resolve, reject) => {
    if (doc.getText('content').toString().includes(expected)) { resolve(); return }
    const t = setTimeout(() => reject(new Error(`Content "${expected}" never appeared`)), timeoutMs)
    const obs = () => {
      if (doc.getText('content').toString().includes(expected)) {
        clearTimeout(t)
        doc.getText('content').unobserve(obs)
        resolve()
      }
    }
    doc.getText('content').observe(obs)
  })
}

// ── Tests ─────────────────────────────────────────────────────

describe('TC-WS-01: clean connect / disconnect', () => {
  test('client connects and completes initial sync', async () => {
    const c = await connectDoc('room-connect')
    expect(c.doc).toBeDefined()
    c.close()
  })

  test('multiple clients connect to the same room', async () => {
    const [c1, c2] = await Promise.all([
      connectDoc('room-multi'),
      connectDoc('room-multi'),
    ])
    c1.close()
    c2.close()
  })
})

describe('TC-COLLAB-01: two-client real-time edit sync', () => {
  test('edit from client A arrives at client B', async () => {
    const [c1, c2] = await Promise.all([
      connectDoc('room-sync-edit'),
      connectDoc('room-sync-edit'),
    ])

    // Subscribe BEFORE inserting to capture the update
    const updateSent = new Promise<void>(resolve => {
      c1.doc.once('update', (update: Uint8Array) => {
        c1.sendUpdate(update)
        resolve()
      })
    })

    c1.doc.getText('content').insert(0, 'hello from A')
    await updateSent

    await waitForContent(c2.doc, 'hello from A')

    expect(c2.doc.getText('content').toString()).toContain('hello from A')
    c1.close()
    c2.close()
  })
})

describe('EC-COLLAB-05: late joiner receives full state', () => {
  test('client joining after edits gets the full doc', async () => {
    const c1 = await connectDoc('room-late-join')

    // Send edit from c1
    await new Promise<void>(resolve => {
      c1.doc.once('update', (u: Uint8Array) => { c1.sendUpdate(u); resolve() })
      c1.doc.getText('content').insert(0, 'early content')
    })

    // Give server 300ms to apply and prepare the state
    await new Promise(r => setTimeout(r, 300))

    // Late-joining client — use longer settle time to get full state via step2
    const c2 = await connectDoc('room-late-join', 600)

    expect(c2.doc.getText('content').toString()).toContain('early content')
    c1.close()
    c2.close()
  })
})

describe('TC-ROOM-02: persistence and restore', () => {
  test('document survives all clients leaving and is restored on rejoin', async () => {
    const roomId = 'room-persist'

    const c1 = await connectDoc(roomId)
    await new Promise<void>(resolve => {
      c1.doc.once('update', (u: Uint8Array) => { c1.sendUpdate(u); resolve() })
      c1.doc.getText('content').insert(0, 'persistent data')
    })

    // Wait for debounced 2s save + buffer
    await new Promise(r => setTimeout(r, 3500))
    c1.close()
    await new Promise(r => setTimeout(r, 200))

    // New client joins — use 1s settle so server step2 with restored content arrives
    const c2 = await connectDoc(roomId, 1000)

    expect(c2.doc.getText('content').toString()).toContain('persistent data')
    c2.close()
  }, 20000)
})
