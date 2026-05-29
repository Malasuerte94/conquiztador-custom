import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Question, QuestionCategory } from '@conquizitdor/shared'
import { questionCategories, type QuestionKind } from '@conquizitdor/shared'
import { seedQuestions } from './questions.seed.js'

const sqlitePath = process.env.SQLITE_PATH ?? './data/conquizitdor.sqlite'
const resolvedSqlitePath = path.resolve(process.cwd(), sqlitePath)

fs.mkdirSync(path.dirname(resolvedSqlitePath), { recursive: true })

const db = new DatabaseSync(resolvedSqlitePath)

db.exec(`
  CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL CHECK (category IN ('romania-1990-2026', 'it', 'gaming')),
    kind TEXT NOT NULL DEFAULT 'choice' CHECK (kind IN ('choice', 'numeric')),
    prompt TEXT NOT NULL,
    options_json TEXT NOT NULL,
    correct_index INTEGER NOT NULL CHECK (correct_index >= 0),
    numeric_answer REAL,
    unit TEXT,
    explanation TEXT NOT NULL,
    difficulty INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 5),
    year INTEGER
  );

  CREATE INDEX IF NOT EXISTS idx_questions_category ON questions(category);
`)

ensureColumn('questions', 'kind', "TEXT NOT NULL DEFAULT 'choice' CHECK (kind IN ('choice', 'numeric'))")
ensureColumn('questions', 'numeric_answer', 'REAL')
ensureColumn('questions', 'unit', 'TEXT')

const insertQuestion = db.prepare(`
  INSERT INTO questions (id, category, kind, prompt, options_json, correct_index, numeric_answer, unit, explanation, difficulty, year)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    category = excluded.category,
    kind = excluded.kind,
    prompt = excluded.prompt,
    options_json = excluded.options_json,
    correct_index = excluded.correct_index,
    numeric_answer = excluded.numeric_answer,
    unit = excluded.unit,
    explanation = excluded.explanation,
    difficulty = excluded.difficulty,
    year = excluded.year
`)

function ensureColumn(tableName: string, columnName: string, definition: string) {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<Record<string, unknown>>
  if (columns.some((column) => column.name === columnName)) return
  db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`)
}

function insertMany(questions: Question[]) {
  db.exec('BEGIN')
  try {
    db.prepare('DELETE FROM questions').run()
    for (const question of questions) {
      insertQuestion.run(
        question.id,
        question.category,
        question.kind,
        question.prompt,
        JSON.stringify(question.options),
        question.correctIndex,
        question.numericAnswer ?? null,
        question.unit ?? null,
        question.explanation,
        question.difficulty,
        question.year ?? null
      )
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

insertMany(seedQuestions)

function rowToQuestion(row: Record<string, unknown>): Question {
  return {
    id: String(row.id),
    category: row.category as QuestionCategory,
    kind: (row.kind as QuestionKind | null) ?? 'choice',
    prompt: String(row.prompt),
    options: JSON.parse(String(row.options_json)) as string[],
    correctIndex: Number(row.correct_index),
    numericAnswer: row.numeric_answer === null ? undefined : Number(row.numeric_answer),
    unit: row.unit === null ? undefined : String(row.unit),
    explanation: String(row.explanation),
    difficulty: Number(row.difficulty) as Question['difficulty'],
    year: row.year === null ? undefined : Number(row.year)
  }
}

function assertCategory(category: string): asserts category is QuestionCategory {
  if (!questionCategories.includes(category as QuestionCategory)) {
    throw new Error(`Categorie invalida: ${category}`)
  }
}

export function getQuestions(categories?: QuestionCategory[]) {
  if (!categories?.length) {
    const rows = db.prepare('SELECT * FROM questions ORDER BY category, difficulty, id').all()
    return rows.map((row) => rowToQuestion(row as Record<string, unknown>))
  }

  categories.forEach(assertCategory)
  const placeholders = categories.map(() => '?').join(',')
  const rows = db.prepare(`SELECT * FROM questions WHERE category IN (${placeholders}) ORDER BY RANDOM()`).all(...categories)
  return rows.map((row) => rowToQuestion(row as Record<string, unknown>))
}

export function getQuestionById(questionId: string) {
  const row = db.prepare('SELECT * FROM questions WHERE id = ?').get(questionId)
  return row ? rowToQuestion(row as Record<string, unknown>) : null
}

export function getRandomQuestion(categories?: QuestionCategory[], excludeIds: string[] = []) {
  const usableCategories = categories?.length ? categories : [...questionCategories]
  usableCategories.forEach(assertCategory)

  const categoryPlaceholders = usableCategories.map(() => '?').join(',')
  const excludeClause = excludeIds.length ? `AND id NOT IN (${excludeIds.map(() => '?').join(',')})` : ''
  const rows = db
    .prepare(`SELECT * FROM questions WHERE category IN (${categoryPlaceholders}) ${excludeClause} ORDER BY RANDOM() LIMIT 1`)
    .all(...usableCategories, ...excludeIds)

  return rows[0] ? rowToQuestion(rows[0] as Record<string, unknown>) : null
}

export function getRandomNumericQuestion(categories?: QuestionCategory[], excludeIds: string[] = []) {
  return getRandomQuestionByKind('numeric', categories, excludeIds)
}

function getRandomQuestionByKind(kind: QuestionKind, categories?: QuestionCategory[], excludeIds: string[] = []) {
  const usableCategories = categories?.length ? categories : [...questionCategories]
  usableCategories.forEach(assertCategory)

  const categoryPlaceholders = usableCategories.map(() => '?').join(',')
  const excludeClause = excludeIds.length ? `AND id NOT IN (${excludeIds.map(() => '?').join(',')})` : ''
  const rows = db
    .prepare(`SELECT * FROM questions WHERE kind = ? AND category IN (${categoryPlaceholders}) ${excludeClause} ORDER BY RANDOM() LIMIT 1`)
    .all(kind, ...usableCategories, ...excludeIds)

  return rows[0] ? rowToQuestion(rows[0] as Record<string, unknown>) : null
}

export function getQuestionCounts() {
  const rows = db.prepare('SELECT category, COUNT(*) as count FROM questions GROUP BY category').all()
  return rows.map((row) => ({
    category: String((row as Record<string, unknown>).category),
    count: Number((row as Record<string, unknown>).count)
  }))
}
