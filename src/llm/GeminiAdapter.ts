import type { LLMProvider, ReviewRequest, ReviewResult } from './LLMProvider'
import { SYSTEM_PROMPT, buildUserPrompt } from './LLMProvider'
import { parseReview } from './schema'

export class GeminiAdapter implements LLMProvider {
  private model: string
  private apiKey: string

  constructor() {
    this.apiKey = process.env.LLM_API_KEY || ''
    this.model = process.env.LLM_MODEL || 'gemini-1.5-pro'
  }

  async review(req: ReviewRequest): Promise<ReviewResult> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`

    const body = {
      system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ parts: [{ text: buildUserPrompt(req) }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

    if (!res.ok) throw new Error(`Gemini API error: ${res.status}`)
    const data = (await res.json()) as { candidates: Array<{ content: { parts: Array<{ text: string }> } }> }
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text
    if (!text) throw new Error('Empty Gemini response')
    return parseReview(text, this.model)
  }
}
