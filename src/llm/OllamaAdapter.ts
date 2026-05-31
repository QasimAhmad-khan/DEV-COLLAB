import type { LLMProvider, ReviewRequest, ReviewResult } from './LLMProvider'
import { SYSTEM_PROMPT, buildUserPrompt } from './LLMProvider'
import { parseReview } from './schema'

export class OllamaAdapter implements LLMProvider {
  private baseUrl: string
  private model: string

  constructor() {
    this.baseUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434'
    this.model = process.env.OLLAMA_MODEL || process.env.LLM_MODEL || 'llama3'
  }

  async review(req: ReviewRequest): Promise<ReviewResult> {
    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        stream: false,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildUserPrompt(req) },
        ],
        format: 'json',
      }),
    })

    if (!res.ok) throw new Error(`Ollama API error: ${res.status}`)
    const data = (await res.json()) as { message: { content: string } }
    const text = data.message?.content
    if (!text) throw new Error('Empty Ollama response')
    return parseReview(text, this.model)
  }
}
