export interface ReviewRequest {
  code: string
  language: string
  instruction: string
}

export interface ReviewIssue {
  line?: number
  severity: 'error' | 'warning' | 'info' | 'suggestion'
  message: string
  suggestedFix?: string
}

export interface ReviewResult {
  issues: ReviewIssue[]
  summary: string
  model: string
}

export interface LLMProvider {
  review(req: ReviewRequest): Promise<ReviewResult>
}

export const SYSTEM_PROMPT = `You are an expert code reviewer. Analyze the provided code and return a structured JSON review.

Return ONLY valid JSON — no markdown fences, no explanation outside the JSON — in this exact shape:
{
  "issues": [
    {
      "line": 5,
      "severity": "error|warning|info|suggestion",
      "message": "Description of the issue",
      "suggestedFix": "Fixed code snippet or explanation"
    }
  ],
  "summary": "One-paragraph overall assessment"
}

If there are no issues, return an empty issues array with a positive summary.`

export function buildUserPrompt(req: ReviewRequest): string {
  return `Language: ${req.language}
${req.instruction ? `Instruction: ${req.instruction}\n` : ''}
Code to review:
\`\`\`${req.language}
${req.code}
\`\`\``
}
