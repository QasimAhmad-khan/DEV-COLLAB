import { z } from 'zod'
import type { ReviewResult } from './LLMProvider'

const issueSchema = z.object({
  line: z.number().optional(),
  severity: z.enum(['error', 'warning', 'info', 'suggestion']),
  message: z.string(),
  suggestedFix: z.string().optional(),
})

export const reviewResultSchema = z.object({
  issues: z.array(issueSchema),
  summary: z.string(),
})

export function parseReview(raw: string, modelName: string): ReviewResult {
  const cleaned = raw.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim()
  const parsed = JSON.parse(cleaned)
  const validated = reviewResultSchema.parse(parsed)
  return { ...validated, model: modelName }
}
