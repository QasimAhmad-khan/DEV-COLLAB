import { Router, Request, Response } from 'express'
import Room from '../models/Room'

const router = Router()

// POST /rooms — create a new room
router.post('/', async (req: Request, res: Response) => {
  try {
    const { name, language = 'javascript' } = req.body as { name: string; language?: string }
    if (!name?.trim()) {
      res.status(400).json({ error: 'Room name is required' })
      return
    }
    const room = await Room.create({ name: name.trim(), language })
    res.status(201).json(room)
  } catch (err) {
    res.status(500).json({ error: 'Failed to create room' })
  }
})

// GET /rooms/:id — fetch room metadata
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const room = await Room.findById(req.params.id)
    if (!room) {
      res.status(404).json({ error: 'Room not found' })
      return
    }
    await Room.findByIdAndUpdate(req.params.id, { lastActiveAt: new Date() })
    res.json(room)
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch room' })
  }
})

// PATCH /rooms/:id — update room language
router.patch('/:id', async (req: Request, res: Response) => {
  try {
    const { language } = req.body as { language: string }
    const room = await Room.findByIdAndUpdate(
      req.params.id,
      { language, lastActiveAt: new Date() },
      { new: true },
    )
    if (!room) {
      res.status(404).json({ error: 'Room not found' })
      return
    }
    res.json(room)
  } catch (err) {
    res.status(500).json({ error: 'Failed to update room' })
  }
})

export default router
