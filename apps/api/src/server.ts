import { createServer } from 'node:http'
import cors from 'cors'
import express from 'express'
import { z } from 'zod'
import { questionCategories, type PublicQuestion, type QuestionCategory } from '@conquizitdor/shared'
import { getQuestionById, getQuestionCounts, getQuestions, getRandomQuestion } from './db.js'
import { demoGameState } from './game.js'
import { attachRealtimeGame } from './realtimeGame.js'

const app = express()
const port = Number(process.env.API_PORT ?? 4000)
const httpServer = createServer(app)

app.use(cors())
app.use(express.json())

function toPublicQuestion(question: ReturnType<typeof getQuestionById>): PublicQuestion | null {
  if (!question) return null
  const { correctIndex: _correctIndex, numericAnswer: _numericAnswer, ...publicQuestion } = question
  return publicQuestion
}

const categoriesSchema = z
  .array(z.enum(questionCategories))
  .optional()
  .transform((categories) => categories as QuestionCategory[] | undefined)

app.get('/health', (_request, response) => {
  response.json({ ok: true, service: 'conquizitdor-api', questionCounts: getQuestionCounts() })
})

app.get('/api/questions', (request, response) => {
  const parsed = z
    .object({
      category: z.enum(questionCategories).optional()
    })
    .safeParse(request.query)

  if (!parsed.success) {
    response.status(400).json({ error: 'Parametri invalizi.' })
    return
  }

  const categories = parsed.data.category ? [parsed.data.category] : undefined
  response.json({
    questions: getQuestions(categories).map((question) => toPublicQuestion(question))
  })
})

app.post('/api/questions/next', (request, response) => {
  const parsed = z
    .object({
      categories: categoriesSchema,
      excludeIds: z.array(z.string()).optional()
    })
    .safeParse(request.body)

  if (!parsed.success) {
    response.status(400).json({ error: 'Cerere invalida.' })
    return
  }

  const question = getRandomQuestion(parsed.data.categories, parsed.data.excludeIds)
  if (!question) {
    response.status(404).json({ error: 'Nu exista intrebare disponibila pentru filtrele alese.' })
    return
  }

  response.json({ question: toPublicQuestion(question) })
})

app.post('/api/answers', (request, response) => {
  const parsed = z
    .object({
      questionId: z.string().min(1),
      answerIndex: z.number().int().min(-1).optional(),
      numericAnswer: z.number().optional()
    })
    .safeParse(request.body)

  if (!parsed.success) {
    response.status(400).json({ error: 'Raspuns invalid.' })
    return
  }

  const question = getQuestionById(parsed.data.questionId)
  if (!question) {
    response.status(404).json({ error: 'Intrebarea nu exista.' })
    return
  }

  if (question.kind === 'numeric') {
    if (typeof parsed.data.numericAnswer !== 'number') {
      response.status(400).json({ error: 'Raspuns numeric invalid.' })
      return
    }

    response.json({
      questionId: question.id,
      distance: Math.abs(parsed.data.numericAnswer - (question.numericAnswer ?? 0)),
      numericAnswer: question.numericAnswer,
      unit: question.unit,
      explanation: question.explanation
    })
    return
  }

  response.json({
    questionId: question.id,
    correct: parsed.data.answerIndex === question.correctIndex,
    correctIndex: question.correctIndex,
    explanation: question.explanation
  })
})

app.get('/api/game/demo-state', (_request, response) => {
  response.json(demoGameState)
})

attachRealtimeGame(httpServer)

httpServer.listen(port, () => {
  console.log(`Conquizitdor API running on http://localhost:${port}`)
})
