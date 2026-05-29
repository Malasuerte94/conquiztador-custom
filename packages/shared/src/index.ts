export const questionCategories = ['romania-1990-2026', 'it', 'gaming'] as const

export type QuestionCategory = (typeof questionCategories)[number]
export type QuestionKind = 'choice' | 'numeric'

export interface Question {
  id: string
  category: QuestionCategory
  kind: QuestionKind
  prompt: string
  options: string[]
  correctIndex: number
  numericAnswer?: number
  unit?: string
  explanation: string
  difficulty: 1 | 2 | 3 | 4 | 5
  year?: number
}

export type PublicQuestion = Omit<Question, 'correctIndex' | 'numericAnswer'>

export interface Player {
  id: string
  name: string
  color: string
  score: number
  capitalTerritoryId: string | null
  capitalHp: number
  eliminated: boolean
}

export interface Territory {
  id: string
  name: string
  capital: string
  ownerId: string | null
  defense: number
  points: number
  x: number
  y: number
  neighbors: string[]
}

export interface GameState {
  players: Player[]
  territories: Territory[]
  turnPlayerId: string
  round: number
}

export interface AnswerResult {
  questionId: string
  correct: boolean
  correctIndex: number | null
  numericAnswer?: number
  unit?: string
  winnerPlayerId?: string
  explanation: string
}

export type GamePhase = 'lobby' | 'capital-select' | 'claim-select' | 'question' | 'result' | 'war-start' | 'attack-select' | 'finished'
export type QuestionMode = 'claim' | 'attack'

export interface PlayerAnswer {
  answerIndex: number | null
  numericAnswer?: number | null
  correct: boolean | null
  answeredAt?: number
  distance?: number | null
}

export interface ChatMessage {
  id: string
  playerId: string
  playerName: string
  color: string
  text: string
  createdAt: number
}

export interface MultiplayerGameSnapshot {
  gameState: GameState
  phase: GamePhase
  questionMode: QuestionMode
  currentPlayerId: string | null
  selectedTerritoryId: string | null
  selectedAttackTargetId: string | null
  activeQuestion: PublicQuestion | null
  lastResult: AnswerResult | null
  participantIds: string[]
  answers: Record<string, PlayerAnswer>
  pendingClaims: Record<string, string>
  categories: QuestionCategory[]
  secondsLeft: number
  attackRound: number
  statusMessage: string
  chatMessages: ChatMessage[]
}

export interface JoinGamePayload {
  playerId: string
  name: string
  roomCode: string
}
