import type { LLMProvider, ReviewRequest, ReviewResult } from './LLMProvider'
import { SYSTEM_PROMPT, buildUserPrompt } from './LLMProvider'
import { parseReview } from './schema'

export class MistralAdapter implements LLMProvider {
  private model: string
  private apiKey: string

  constructor() {
    this.apiKey = process.env.LLM_API_KEY || ''
    this.model = process.env.LLM_MODEL || 'mistral-large-latest'
  }

  async review(req: ReviewRequest): Promise<ReviewResult> {
    const res = await fetch('https://api.mistral.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildUserPrompt(req) },
        ],
        response_format: { type: 'json_object' },
        max_tokens: 2048,
      }),
    })

    if (!res.ok) throw new Error(`Mistral API error: ${res.status}`)
    const data = (await res.json()) as { choices: Array<{ message: { content: string } }> }
    const text = data.choices?.[0]?.message?.content
    if (!text) throw new Error('Empty Mistral response')
    return parseReview(text, this.model)
  }
}
