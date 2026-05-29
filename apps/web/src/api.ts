import type { AnswerResult, GameState, PublicQuestion, QuestionCategory } from '@conquizitdor/shared'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? ''

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers
    },
    ...init
  })

  if (!response.ok) {
    const body = await response.json().catch(() => ({ error: 'Eroare necunoscuta.' }))
    throw new Error(body.error ?? 'Cererea a esuat.')
  }

  return response.json() as Promise<T>
}

export function fetchDemoGameState() {
  return request<GameState>('/api/game/demo-state')
}

export function fetchNextQuestion(categories: QuestionCategory[], excludeIds: string[]) {
  return request<{ question: PublicQuestion }>('/api/questions/next', {
    method: 'POST',
    body: JSON.stringify({ categories, excludeIds })
  })
}

export function fetchQuestionCounts() {
  return request<{ questionCounts: Array<{ category: QuestionCategory; count: number }> }>('/health')
}

export function submitAnswer(questionId: string, answerIndex: number) {
  return request<AnswerResult>('/api/answers', {
    method: 'POST',
    body: JSON.stringify({ questionId, answerIndex })
  })
}
