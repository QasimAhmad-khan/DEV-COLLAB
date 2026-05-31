import type { LLMProvider } from './LLMProvider'
import { AnthropicAdapter } from './AnthropicAdapter'
import { OpenAIAdapter } from './OpenAIAdapter'
import { GeminiAdapter } from './GeminiAdapter'
import { MistralAdapter } from './MistralAdapter'
import { OllamaAdapter } from './OllamaAdapter'

export function createLLMProvider(): LLMProvider {
  const provider = (process.env.LLM_PROVIDER || 'anthropic').toLowerCase()
  switch (provider) {
    case 'openai':
      return new OpenAIAdapter()
    case 'gemini':
      return new GeminiAdapter()
    case 'mistral':
      return new MistralAdapter()
    case 'ollama':
      return new OllamaAdapter()
    case 'anthropic':
    default:
      return new AnthropicAdapter()
  }
}

export type { LLMProvider } from './LLMProvider'
export type { ReviewRequest, ReviewResult, ReviewIssue } from './LLMProvider'
