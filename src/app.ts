import express from 'express'
import cors from 'cors'
import roomsRouter from './routes/rooms'
import reviewRouter from './routes/review'

export function createApp(clientOrigin = 'http://localhost:5173') {
  const app = express()
  app.use(cors({ origin: clientOrigin, credentials: true }))
  app.use(express.json({ limit: '1mb' }))
  app.use('/rooms', roomsRouter)
  app.use('/rooms', reviewRouter)
  app.get('/health', (_, res) => res.json({ status: 'ok', ts: Date.now() }))
  return app
}
