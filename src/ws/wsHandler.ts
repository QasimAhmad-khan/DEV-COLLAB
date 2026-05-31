import * as Y from 'yjs'
import * as syncProtocol from 'y-protocols/sync'
import * as awarenessProtocol from 'y-protocols/awareness'
import * as encoding from 'lib0/encoding'
import * as decoding from 'lib0/decoding'
import { WebSocket, RawData } from 'ws'
import { IncomingMessage } from 'http'
import RoomDocument from '../models/RoomDocument'

const MSG_SYNC = 0
const MSG_AWARENESS = 1

interface RoomState {
  doc: Y.Doc
  awareness: awarenessProtocol.Awareness
  clients: Set<WebSocket>
  saveTimer: ReturnType<typeof setTimeout> | null
}

const rooms = new Map<string, RoomState>()

function extractRoomId(url: string): string {
  return url.replace(/^\/+/, '').split('?')[0] || 'default'
}

function send(ws: WebSocket, message: Uint8Array) {
  if (ws.readyState === WebSocket.OPEN) ws.send(message)
}

function scheduleSave(roomId: string, room: RoomState) {
  if (room.saveTimer) clearTimeout(room.saveTimer)
  room.saveTimer = setTimeout(async () => {
    room.saveTimer = null
    try {
      const state = Y.encodeStateAsUpdate(room.doc)
      await RoomDocument.findOneAndUpdate(
        { roomId },
        { yState: Buffer.from(state), version: Date.now(), updatedAt: new Date() },
        { upsert: true },
      )
    } catch (err) {
      console.error(`[persist] save error room=${roomId}:`, err)
    }
  }, 2000)
}

async function getOrCreateRoom(roomId: string): Promise<RoomState> {
  if (rooms.has(roomId)) return rooms.get(roomId)!

  const doc = new Y.Doc({ gc: true })
  const awareness = new awarenessProtocol.Awareness(doc)
  const room: RoomState = { doc, awareness, clients: new Set(), saveTimer: null }
  rooms.set(roomId, room)

  // Restore persisted snapshot before any clients connect
  try {
    const saved = await RoomDocument.findOne({ roomId })
    if (saved?.yState && saved.yState.length > 0) {
      Y.applyUpdate(doc, saved.yState)
    }
  } catch (err) {
    console.error(`[persist] load error room=${roomId}:`, err)
  }

  // Whenever the doc changes, broadcast the delta to all OTHER clients and debounce-save
  doc.on('update', (update: Uint8Array, origin: unknown) => {
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, MSG_SYNC)
    syncProtocol.writeUpdate(encoder, update)
    const message = encoding.toUint8Array(encoder)

    room.clients.forEach(client => {
      // Skip the client that originated the update to avoid echo
      if (client !== origin && client.readyState === WebSocket.OPEN) {
        client.send(message)
      }
    })

    scheduleSave(roomId, room)
  })

  // Broadcast awareness changes to all clients
  awareness.on(
    'update',
    ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }) => {
      const changedClients = [...added, ...updated, ...removed]
      const encoder = encoding.createEncoder()
      encoding.writeVarUint(encoder, MSG_AWARENESS)
      encoding.writeVarUint8Array(encoder, awarenessProtocol.encodeAwarenessUpdate(awareness, changedClients))
      const message = encoding.toUint8Array(encoder)
      room.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) client.send(message)
      })
    },
  )

  return room
}

export async function handleWSConnection(ws: WebSocket, req: IncomingMessage) {
  const roomId = extractRoomId(req.url || '/')
  const room = await getOrCreateRoom(roomId)
  room.clients.add(ws)

  // Step 1: tell the new client our state vector so they can send us what we're missing
  {
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, MSG_SYNC)
    syncProtocol.writeSyncStep1(encoder, room.doc)
    send(ws, encoding.toUint8Array(encoder))
  }

  // Send current awareness snapshot to the new client
  if (room.awareness.getStates().size > 0) {
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, MSG_AWARENESS)
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(room.awareness, Array.from(room.awareness.getStates().keys())),
    )
    send(ws, encoding.toUint8Array(encoder))
  }

  ws.on('message', (rawData: RawData) => {
    const data = rawData instanceof Buffer ? rawData : Buffer.from(rawData as ArrayBuffer)
    const decoder = decoding.createDecoder(new Uint8Array(data))
    const msgType = decoding.readVarUint(decoder)

    if (msgType === MSG_SYNC) {
      const encoder = encoding.createEncoder()
      encoding.writeVarUint(encoder, MSG_SYNC)
      // Pass `ws` as origin so the doc.on('update') handler can skip this client
      syncProtocol.readSyncMessage(decoder, encoder, room.doc, ws)

      // If we produced output (sync step 2 reply), send it back to the requesting client only
      if (encoding.length(encoder) > 1) {
        send(ws, encoding.toUint8Array(encoder))
      }
    } else if (msgType === MSG_AWARENESS) {
      awarenessProtocol.applyAwarenessUpdate(room.awareness, decoding.readVarUint8Array(decoder), ws)
    }
  })

  ws.on('close', () => {
    room.clients.delete(ws)
    // Remove this user's cursor from all other clients
    awarenessProtocol.removeAwarenessStates(room.awareness, [room.doc.clientID], ws)

    if (room.clients.size === 0) {
      // Keep doc alive 5 min after the last client leaves, then GC
      setTimeout(() => {
        if (rooms.get(roomId)?.clients.size === 0) {
          room.doc.destroy()
          rooms.delete(roomId)
        }
      }, 5 * 60 * 1000)
    }
  })

  ws.on('error', err => {
    console.error(`[ws] room=${roomId} error:`, err.message)
    room.clients.delete(ws)
  })
}
