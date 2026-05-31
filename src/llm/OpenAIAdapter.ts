import OpenAI from 'openai'
import type { LLMProvider, ReviewRequest, ReviewResult } from './LLMProvider'
import { SYSTEM_PROMPT, buildUserPrompt } from './LLMProvider'
import { parseReview } from './schema'

export class OpenAIAdapter implements LLMProvider {
  private client: OpenAI
  private model: string

  constructor() {
    this.client = new OpenAI({ apiKey: process.env.LLM_API_KEY })
    this.model = process.env.LLM_MODEL || 'gpt-4o'
  }

  async review(req: ReviewRequest): Promise<ReviewResult> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt(req) },
      ],
      max_tokens: 2048,
      response_format: { type: 'json_object' },
    })

    const text = response.choices[0]?.message?.content
    if (!text) throw new Error('Empty OpenAI response')
    return parseReview(text, this.model)
  }
}
