import Anthropic from '@anthropic-ai/sdk'
import type { LLMProvider, ReviewRequest, ReviewResult } from './LLMProvider'
import { SYSTEM_PROMPT, buildUserPrompt } from './LLMProvider'
import { parseReview } from './schema'

export class AnthropicAdapter implements LLMProvider {
  private client: Anthropic
  private model: string

  constructor() {
    this.client = new Anthropic({ apiKey: process.env.LLM_API_KEY })
    this.model = process.env.LLM_MODEL || 'claude-opus-4-7'
  }

  async review(req: ReviewRequest): Promise<ReviewResult> {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 2048,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildUserPrompt(req) }],
    })

    const content = response.content[0]
    if (content.type !== 'text') throw new Error('Unexpected Anthropic response type')
    return parseReview(content.text, this.model)
  }
}
