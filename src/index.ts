import 'dotenv/config'
import http from 'http'
import mongoose from 'mongoose'
import { WebSocketServer } from 'ws'
import { createApp } from './app'
import { handleWSConnection } from './ws/wsHandler'

const PORT = process.env.PORT || 4000
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/devcollab'
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173'

const app = createApp(CLIENT_ORIGIN)
const server = http.createServer(app)
const wss = new WebSocketServer({ server })

wss.on('connection', (ws, req) => {
  handleWSConnection(ws, req).catch(err => {
    console.error('[ws] unhandled error:', err)
    ws.close()
  })
})

mongoose
  .connect(MONGODB_URI)
  .then(() => {
    console.log(`[db] MongoDB connected: ${MONGODB_URI}`)
    server.listen(PORT, () => {
      console.log(`[server] listening on http://localhost:${PORT}`)
    })
  })
  .catch(err => {
    console.error('[db] connection failed:', err)
    process.exit(1)
  })

process.on('SIGTERM', () => {
  server.close(() => {
    mongoose.connection.close()
    process.exit(0)
  })
})
