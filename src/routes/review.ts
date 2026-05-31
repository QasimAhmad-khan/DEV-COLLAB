import { Router, Request, Response } from 'express'
import { createLLMProvider } from '../llm'
import ReviewModel from '../models/Review'

const router = Router()

// POST /rooms/:id/review — request AI code review for selected code
router.post('/:id/review', async (req: Request, res: Response) => {
  const { span, language, instruction = 'Review this code for bugs, performance issues, and style.' } = req.body as {
    span: string
    language: string
    instruction?: string
  }

  if (!span?.trim()) {
    res.status(400).json({ error: 'span (code selection) is required' })
    return
  }

  try {
    // Instantiate per-request so tests can swap the mock between calls
    const llm = createLLMProvider()
    const result = await llm.review({ code: span, language: language || 'text', instruction })

    // Persist review for audit log
    await ReviewModel.create({
      roomId: req.params.id,
      span,
      llmModel: result.model,
      result,
    })

    res.json(result)
  } catch (err) {
    console.error('[review] LLM error:', err)
    const msg = err instanceof Error ? err.message : 'Review failed'
    res.status(502).json({ error: msg })
  }
})

export default router
