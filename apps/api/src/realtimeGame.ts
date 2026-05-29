import type { Server as HttpServer } from 'node:http'
import { Server } from 'socket.io'
import {
  questionCategories,
  type AnswerResult,
  type ChatMessage,
  type GamePhase,
  type GameState,
  type JoinGamePayload,
  type MultiplayerGameSnapshot,
  type Player,
  type PublicQuestion,
  type Question,
  type QuestionCategory,
  type QuestionMode
} from '@conquizitdor/shared'
import { getQuestionById, getRandomNumericQuestion, getRandomQuestion } from './db.js'
import { demoGameState } from './game.js'

const playerColors = ['#2563eb', '#dc2626', '#ca8a04']
const questionSeconds = 60
const maxAttackRounds = 6
const maxPlayers = 3
const maxChatMessages = 80
const attackSelectionDelayMs = 1200

interface RuntimeState {
  gameState: GameState
  phase: GamePhase
  questionMode: QuestionMode
  selectedTerritoryId: string | null
  selectedAttackTargetId: string | null
  activeQuestion: PublicQuestion | null
  activeQuestionCorrectIndex: number | null
  activeQuestionNumericAnswer: number | null
  lastResult: AnswerResult | null
  participantIds: string[]
  answers: MultiplayerGameSnapshot['answers']
  pendingClaims: Record<string, string>
  categories: QuestionCategory[]
  secondsLeft: number
  attackRound: number
  turnIndex: number
  seenQuestionIds: string[]
  attackRepeatPending: boolean
  statusMessage: string
  chatMessages: ChatMessage[]
}

interface RuntimeRoom {
  code: string
  state: RuntimeState
  timer: ReturnType<typeof setInterval> | null
  attackQuestionTimer: ReturnType<typeof setTimeout> | null
  socketPlayers: Map<string, string>
  playerConnectionCounts: Map<string, number>
  emitState: (() => void) | null
}

function createInitialState(): RuntimeState {
  return {
    gameState: {
      ...demoGameState,
      players: [],
      territories: demoGameState.territories.map((territory) => ({ ...territory, ownerId: null })),
      turnPlayerId: '',
      round: 0
    },
    phase: 'lobby',
    questionMode: 'claim',
    selectedTerritoryId: null,
    selectedAttackTargetId: null,
    activeQuestion: null,
    activeQuestionCorrectIndex: null,
    activeQuestionNumericAnswer: null,
    lastResult: null,
    participantIds: [],
    answers: {},
    pendingClaims: {},
    categories: [...questionCategories],
    secondsLeft: questionSeconds,
    attackRound: 1,
    turnIndex: 0,
    seenQuestionIds: [],
    attackRepeatPending: false,
    statusMessage: 'Asteptam jucatori in lobby.',
    chatMessages: []
  }
}

function createRoom(code: string): RuntimeRoom {
  return {
    code,
    state: createInitialState(),
    timer: null,
    attackQuestionTimer: null,
    socketPlayers: new Map(),
    playerConnectionCounts: new Map(),
    emitState: null
  }
}

const rooms = new Map<string, RuntimeRoom>()
const socketRoomCodes = new Map<string, string>()
let activeRoom = createRoom('default')
let state = activeRoom.state

function sanitizeRoomCode(code: string | null | undefined) {
  const cleanCode = (code ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24)
  return cleanCode || 'default'
}

function getRoom(code: string | null | undefined) {
  const roomCode = sanitizeRoomCode(code)
  const existingRoom = rooms.get(roomCode)
  if (existingRoom) return existingRoom

  const room = createRoom(roomCode)
  rooms.set(roomCode, room)
  return room
}

function runInRoom<T>(room: RuntimeRoom, callback: () => T) {
  const previousRoom = activeRoom
  const previousState = state
  activeRoom = room
  state = room.state
  try {
    return callback()
  } finally {
    activeRoom = previousRoom
    state = previousState
  }
}

export function attachRealtimeGame(httpServer: HttpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: true,
      credentials: true
    }
  })

  function emitRoomState(room: RuntimeRoom) {
    runInRoom(room, () => {
      io.to(room.code).emit('game:state', snapshot())
    })
  }

  function roomForSocket(socketId: string) {
    const roomCode = socketRoomCodes.get(socketId)
    return roomCode ? getRoom(roomCode) : null
  }

  function handleRoomEvent(socketId: string, callback: () => void) {
    const room = roomForSocket(socketId)
    if (!room) return

    runInRoom(room, () => {
      callback()
      emitRoomState(room)
    })
  }

  io.on('connection', (socket) => {
    socket.on('player:join', (payload: JoinGamePayload) => {
      const room = getRoom(payload.roomCode)
      const previousRoomCode = socketRoomCodes.get(socket.id)
      if (previousRoomCode && previousRoomCode !== room.code) {
        socket.leave(previousRoomCode)
      }

      socket.join(room.code)
      socketRoomCodes.set(socket.id, room.code)
      room.emitState = () => emitRoomState(room)

      runInRoom(room, () => {
        registerSocketPlayer(socket.id, payload.playerId)
        joinPlayer(payload)
        emitRoomState(room)
      })
    })

    socket.on('player:rename', (payload: JoinGamePayload) => {
      handleRoomEvent(socket.id, () => renamePlayer(payload.playerId, payload.name))
    })

    socket.on('player:color', (payload: { playerId: string; color: string }) => {
      handleRoomEvent(socket.id, () => changePlayerColor(payload.playerId, payload.color))
    })

    socket.on('chat:send', (payload: { playerId: string; text: string }) => {
      handleRoomEvent(socket.id, () => sendChatMessage(payload.playerId, payload.text))
    })

    socket.on('player:kick', (playerId: string) => {
      handleRoomEvent(socket.id, () => kickPlayer(playerId))
    })

    socket.on('game:start', () => {
      handleRoomEvent(socket.id, startGame)
    })

    socket.on('game:reset', () => {
      handleRoomEvent(socket.id, resetGame)
    })

    socket.on('category:toggle', (category: QuestionCategory) => {
      handleRoomEvent(socket.id, () => toggleCategory(category))
    })

    socket.on('territory:select', (payload: { playerId: string; territoryId: string }) => {
      handleRoomEvent(socket.id, () => selectTerritory(payload.playerId, payload.territoryId))
    })

    socket.on('question:answer', (payload: { playerId: string; answerIndex?: number; numericAnswer?: number }) => {
      handleRoomEvent(socket.id, () => answerFor(payload.playerId, payload))
    })

    socket.on('result:continue', () => {
      handleRoomEvent(socket.id, continueAfterResult)
    })

    socket.on('disconnect', () => {
      const room = roomForSocket(socket.id)
      if (!room) return

      runInRoom(room, () => {
        unregisterSocketPlayer(socket.id)
        socketRoomCodes.delete(socket.id)
        emitRoomState(room)
      })
    })
  })

  return io
}

function registerSocketPlayer(socketId: string, playerId: string) {
  const existingPlayerId = activeRoom.socketPlayers.get(socketId)
  if (existingPlayerId === playerId) return
  if (existingPlayerId) {
    decrementPlayerConnections(existingPlayerId)
  }
  activeRoom.socketPlayers.set(socketId, playerId)
  activeRoom.playerConnectionCounts.set(playerId, (activeRoom.playerConnectionCounts.get(playerId) ?? 0) + 1)
}

function unregisterSocketPlayer(socketId: string) {
  const playerId = activeRoom.socketPlayers.get(socketId)
  if (!playerId) return
  activeRoom.socketPlayers.delete(socketId)
  decrementPlayerConnections(playerId)
}

function decrementPlayerConnections(playerId: string) {
  const nextCount = Math.max((activeRoom.playerConnectionCounts.get(playerId) ?? 1) - 1, 0)
  if (nextCount > 0) {
    activeRoom.playerConnectionCounts.set(playerId, nextCount)
    return
  }

  activeRoom.playerConnectionCounts.delete(playerId)
  if (state.phase === 'lobby') {
    state.gameState.players = state.gameState.players.filter((player) => player.id !== playerId)
    if (state.gameState.turnPlayerId === playerId) {
      state.gameState.turnPlayerId = state.gameState.players[0]?.id ?? ''
      state.turnIndex = 0
    }
    state.statusMessage = state.gameState.players.length ? 'Asteptam start din lobby.' : 'Asteptam jucatori in lobby.'
  }
}

function snapshot(): MultiplayerGameSnapshot {
  return {
    gameState: state.gameState,
    phase: state.phase,
    questionMode: state.questionMode,
    currentPlayerId: currentPlayer()?.id ?? null,
    selectedTerritoryId: state.selectedTerritoryId,
    selectedAttackTargetId: state.selectedAttackTargetId,
    activeQuestion: state.activeQuestion,
    lastResult: state.lastResult,
    participantIds: state.participantIds,
    answers: state.answers,
    pendingClaims: state.pendingClaims,
    categories: state.categories,
    secondsLeft: state.secondsLeft,
    attackRound: state.attackRound,
    statusMessage: state.statusMessage,
    chatMessages: state.chatMessages
  }
}

function joinPlayer(payload: JoinGamePayload) {
  const existing = state.gameState.players.find((player) => player.id === payload.playerId)
  if (existing) {
    existing.name = sanitizeName(payload.name)
    return
  }

  if (state.gameState.players.length >= maxPlayers || state.phase !== 'lobby') return

  state.gameState.players.push({
    id: payload.playerId,
    name: sanitizeName(payload.name),
    color: firstAvailableColor(),
    score: 0,
    capitalTerritoryId: null,
    capitalHp: 3,
    eliminated: false
  })

  if (!state.gameState.turnPlayerId) {
    state.gameState.turnPlayerId = payload.playerId
  }

  state.statusMessage = `${sanitizeName(payload.name)} a intrat in lobby.`
}

function renamePlayer(playerId: string, name: string) {
  const player = playerById(playerId)
  if (!player) return
  player.name = sanitizeName(name)
}

function changePlayerColor(playerId: string, color: string) {
  if (state.phase !== 'lobby') return
  if (!playerColors.includes(color)) return

  const player = playerById(playerId)
  if (!player) return

  const takenByOther = state.gameState.players.some((candidate) => candidate.id !== playerId && candidate.color === color)
  if (takenByOther) {
    state.statusMessage = 'Culoarea este deja aleasa de alt jucator.'
    return
  }

  player.color = color
  state.statusMessage = `${player.name} si-a ales culoarea.`
}

function sendChatMessage(playerId: string, text: string) {
  const player = playerById(playerId)
  const cleanText = sanitizeChatText(text)
  if (!player || !cleanText) return

  state.chatMessages = [
    ...state.chatMessages.slice(-(maxChatMessages - 1)),
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      playerId: player.id,
      playerName: player.name,
      color: player.color,
      text: cleanText,
      createdAt: Date.now()
    }
  ]
}

function kickPlayer(playerId: string) {
  if (state.phase !== 'lobby') return
  state.gameState.players = state.gameState.players.filter((player) => player.id !== playerId)
  activeRoom.playerConnectionCounts.delete(playerId)
  for (const [socketId, socketPlayerId] of activeRoom.socketPlayers.entries()) {
    if (socketPlayerId === playerId) {
      activeRoom.socketPlayers.delete(socketId)
    }
  }
  state.gameState.turnPlayerId = state.gameState.players[0]?.id ?? ''
  state.turnIndex = 0
  state.statusMessage = state.gameState.players.length ? 'Jucator scos din lobby.' : 'Asteptam jucatori in lobby.'
}

function startGame() {
  if (!state.gameState.players.length || state.phase !== 'lobby') return
  stopTicking()
  stopAttackQuestionDelay()
  normalizeLobbyColors()
  state.gameState = {
    ...demoGameState,
    players: state.gameState.players.map((player) => ({ ...player, score: 0, capitalTerritoryId: null, capitalHp: 3, eliminated: false })),
    territories: demoGameState.territories.map((territory) => ({ ...territory, ownerId: null })),
    turnPlayerId: state.gameState.players[0].id,
    round: 0
  }
  state.phase = 'capital-select'
  state.questionMode = 'claim'
  state.turnIndex = 0
  state.attackRound = 1
  state.selectedTerritoryId = null
  state.selectedAttackTargetId = null
  state.activeQuestion = null
  state.activeQuestionCorrectIndex = null
  state.activeQuestionNumericAnswer = null
  state.lastResult = null
  state.participantIds = []
  state.answers = {}
  state.pendingClaims = {}
  state.seenQuestionIds = []
  state.attackRepeatPending = false
  state.statusMessage = `${currentPlayer()?.name} alege capitala. Capitala are 3 HP.`
}

function resetGame() {
  stopTicking()
  stopAttackQuestionDelay()
  const players = state.gameState.players.map((player) => ({ ...player, score: 0, capitalTerritoryId: null, capitalHp: 3, eliminated: false }))
  state.gameState = {
    ...demoGameState,
    players,
    territories: demoGameState.territories.map((territory) => ({ ...territory, ownerId: null })),
    turnPlayerId: players[0]?.id ?? '',
    round: 0
  }
  state.phase = 'lobby'
  state.questionMode = 'claim'
  state.turnIndex = 0
  state.attackRound = 1
  state.selectedTerritoryId = null
  state.selectedAttackTargetId = null
  state.activeQuestion = null
  state.activeQuestionCorrectIndex = null
  state.activeQuestionNumericAnswer = null
  state.lastResult = null
  state.participantIds = []
  state.answers = {}
  state.pendingClaims = {}
  state.seenQuestionIds = []
  state.attackRepeatPending = false
  state.secondsLeft = questionSeconds
  state.statusMessage = 'Joc resetat. Asteptam start din lobby.'
  normalizeLobbyColors()
}

function firstAvailableColor() {
  const usedColors = new Set(state.gameState.players.map((player) => player.color))
  return playerColors.find((color) => !usedColors.has(color)) ?? playerColors[0]
}

function normalizeLobbyColors() {
  const usedColors = new Set<string>()
  for (const player of state.gameState.players) {
    if (playerColors.includes(player.color) && !usedColors.has(player.color)) {
      usedColors.add(player.color)
      continue
    }

    const availableColor = playerColors.find((color) => !usedColors.has(color))
    if (availableColor) {
      player.color = availableColor
      usedColors.add(availableColor)
    }
  }
}

function toggleCategory(category: QuestionCategory) {
  if (state.phase !== 'lobby') return
  if (!questionCategories.includes(category)) return
  if (state.categories.includes(category)) {
    if (state.categories.length === 1) return
    state.categories = state.categories.filter((item) => item !== category)
    return
  }
  state.categories = [...state.categories, category]
}

function selectTerritory(playerId: string, territoryId: string) {
  if (playerId !== currentPlayer()?.id) return
  const territory = territoryById(territoryId)
  if (!territory) return

  if (state.phase === 'capital-select' && !territory.ownerId) {
    claimCapital(playerId, territoryId)
    return
  }

  if (state.phase === 'claim-select' && !territory.ownerId) {
    if (Object.values(state.pendingClaims).includes(territoryId)) return

    state.pendingClaims[playerId] = territoryId
    state.selectedTerritoryId = territoryId

    if (claimSelectionComplete()) {
      beginClaimQuestion()
      return
    }

    advanceToNextClaimSelector()
    return
  }

  if (state.phase === 'attack-select' && territory.ownerId && territory.ownerId !== currentPlayer()?.id) {
    const attackPlayer = currentPlayer()
    if (!attackPlayer || !isValidAttackTarget(attackPlayer.id, territory.id)) {
      state.statusMessage = `Nu poti ataca ${territory.capital}: ai nevoie de un teritoriu propriu vecin cu tinta.`
      return
    }

    if (state.selectedAttackTargetId || activeRoom.attackQuestionTimer) return

    state.selectedAttackTargetId = territoryId
    state.statusMessage = `${attackPlayer.name} pregateste atacul asupra ${territory.capital}, aparata de ${playerById(territory.ownerId)?.name}.`
    const room = activeRoom
    activeRoom.attackQuestionTimer = setTimeout(() => {
      runInRoom(room, () => {
        room.attackQuestionTimer = null
        beginAttackQuestion()
        room.emitState?.()
      })
    }, attackSelectionDelayMs)
  }
}

function claimCapital(playerId: string, territoryId: string) {
  const player = playerById(playerId)
  const territory = territoryById(territoryId)
  if (!player || !territory || territory.ownerId || player.capitalTerritoryId) return

  territory.ownerId = playerId
  player.capitalTerritoryId = territoryId
  player.capitalHp = 3
  player.eliminated = false
  player.score += territory.points

  if (state.gameState.players.every((candidate) => candidate.capitalTerritoryId)) {
    startClaimSelectionCycle()
    return
  }

  advanceTurn()
  state.statusMessage = `${player.name} si-a ales capitala: ${territory.capital}. Urmeaza ${currentPlayer()?.name}.`
}

function beginClaimQuestion() {
  const participantIds = Object.keys(state.pendingClaims)
  if (!participantIds.length || state.phase !== 'claim-select') return
  const claimedTerritoryIds = new Set(Object.values(state.pendingClaims))
  const finalTerritoryClaim = claimedTerritoryIds.size === 1 && participantIds.length === activePlayers().length && unownedTerritories().length === 1
  beginQuestion('claim', participantIds, finalTerritoryClaim ? 'numeric' : undefined)
}

function beginAttackQuestion() {
  const attackPlayer = currentPlayer()
  const target = territoryById(state.selectedAttackTargetId)
  const defendPlayer = playerById(target?.ownerId)
  if (!attackPlayer || !target || !defendPlayer || state.phase !== 'attack-select') return
  if (!isValidAttackTarget(attackPlayer.id, target.id)) {
    state.selectedAttackTargetId = null
    state.statusMessage = `${attackPlayer.name} nu mai are frontiera valida pentru atac.`
    return
  }
  beginQuestion('attack', [attackPlayer.id, defendPlayer.id])
}

function beginQuestion(mode: QuestionMode, participantIds: string[], preferredKind?: Question['kind']) {
  let question = preferredKind === 'numeric' ? getRandomNumericQuestion(state.categories, state.seenQuestionIds) : getRandomQuestion(state.categories, state.seenQuestionIds)
  if (!question && state.seenQuestionIds.length) {
    state.seenQuestionIds = []
    question = preferredKind === 'numeric' ? getRandomNumericQuestion(state.categories, state.seenQuestionIds) : getRandomQuestion(state.categories, state.seenQuestionIds)
  }

  if (!question) {
    state.statusMessage = 'Nu mai exista intrebari pentru filtrele alese.'
    return
  }

  const { correctIndex, numericAnswer, ...publicQuestion } = question
  state.questionMode = mode
  state.participantIds = participantIds
  state.answers = Object.fromEntries(participantIds.map((playerId) => [playerId, { answerIndex: null, numericAnswer: null, correct: null }]))
  state.activeQuestion = publicQuestion
  state.activeQuestionCorrectIndex = correctIndex
  state.activeQuestionNumericAnswer = numericAnswer ?? null
  state.lastResult = null
  state.seenQuestionIds.push(question.id)
  state.secondsLeft = questionSeconds
  state.phase = 'question'
  state.statusMessage =
    mode === 'claim'
      ? question.kind === 'numeric'
        ? 'Intrebare numerica: cel mai apropiat raspuns castiga. La egalitate castiga primul raspuns.'
        : 'Intrebare pentru alocarea regiunilor. Fiecare jucator corect primeste regiunea aleasa.'
      : question.kind === 'numeric'
        ? 'Atac numeric: cel mai apropiat castiga duelul pentru punctele teritoriului.'
        : 'Atacatorul si aparatorul raspund pentru teritoriu. Egalitatea duce la alta intrebare.'
  startTickingGlobal()
}

function answerFor(playerId: string, payload: { answerIndex?: number; numericAnswer?: number }) {
  if (state.phase !== 'question' || !state.answers[playerId]) return
  if (!state.activeQuestion) return

  if (state.activeQuestion.kind === 'numeric') {
    const numericAnswer = Number(payload.numericAnswer)
    if (!Number.isFinite(numericAnswer)) return
    state.answers[playerId] = { ...state.answers[playerId], numericAnswer, answeredAt: Date.now() }
  } else {
    const answerIndex = Number(payload.answerIndex)
    if (!Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= state.activeQuestion.options.length) return
    state.answers[playerId] = { ...state.answers[playerId], answerIndex, answeredAt: Date.now() }
  }

  if (state.participantIds.every((id) => hasPlayerAnswered(id))) {
    resolveQuestion()
  }
}

function hasPlayerAnswered(playerId: string) {
  const answer = state.answers[playerId]
  if (!answer || !state.activeQuestion) return false
  return state.activeQuestion.kind === 'numeric' ? answer.numericAnswer !== null && answer.numericAnswer !== undefined : answer.answerIndex !== null
}

function resolveQuestion() {
  if (!state.activeQuestion || state.activeQuestionCorrectIndex === null || state.phase !== 'question') return
  stopTicking()

  const explanation = getQuestionById(state.activeQuestion.id)?.explanation ?? ''
  state.lastResult = {
    questionId: state.activeQuestion.id,
    correct: false,
    correctIndex: state.activeQuestion.kind === 'numeric' ? null : state.activeQuestionCorrectIndex,
    numericAnswer: state.activeQuestionNumericAnswer ?? undefined,
    unit: state.activeQuestion.unit,
    explanation
  }

  if (state.activeQuestion.kind === 'numeric') {
    resolveNumericAnswers()
  } else {
    for (const playerId of state.participantIds) {
      const answerIndex = state.answers[playerId]?.answerIndex ?? -1
      state.answers[playerId] = {
        ...state.answers[playerId],
        answerIndex: answerIndex >= 0 ? answerIndex : null,
        correct: answerIndex === state.activeQuestionCorrectIndex
      }
    }
  }

  if (state.questionMode === 'claim') {
    resolveClaim()
  } else {
    resolveAttack()
  }

  state.phase = 'result'
}

function resolveNumericAnswers() {
  if (state.activeQuestionNumericAnswer === null) return

  const ranked = state.participantIds
    .map((playerId) => {
      const answer = state.answers[playerId]
      const numericAnswer = answer?.numericAnswer
      const distance = typeof numericAnswer === 'number' ? Math.abs(numericAnswer - state.activeQuestionNumericAnswer!) : Number.POSITIVE_INFINITY
      return {
        playerId,
        numericAnswer: typeof numericAnswer === 'number' ? numericAnswer : null,
        answeredAt: answer?.answeredAt ?? Number.MAX_SAFE_INTEGER,
        distance
      }
    })
    .sort((left, right) => left.distance - right.distance || left.answeredAt - right.answeredAt)

  const winner = Number.isFinite(ranked[0]?.distance) ? ranked[0] : null
  state.lastResult = state.lastResult ? { ...state.lastResult, winnerPlayerId: winner?.playerId } : null

  for (const item of ranked) {
    state.answers[item.playerId] = {
      ...state.answers[item.playerId],
      answerIndex: null,
      numericAnswer: item.numericAnswer,
      correct: winner ? item.playerId === winner.playerId : false,
      distance: Number.isFinite(item.distance) ? item.distance : null
    }
  }
}

function resolveClaim() {
  if (isFinalTerritoryClaim()) {
    resolveFinalTerritoryClaim()
    return
  }

  const won: string[] = []
  const missed: string[] = []

  for (const playerId of state.participantIds) {
    const player = playerById(playerId)
    const territory = territoryById(state.pendingClaims[playerId])
    if (!player || !territory || territory.ownerId) continue

    if (state.answers[playerId]?.correct) {
      territory.ownerId = playerId
      player.score += territory.points
      won.push(`${player.name}: ${territory.capital} (+${territory.points})`)
    } else {
      missed.push(`${player.name}: ${territory.capital}`)
    }
  }

  const wonText = won.length ? `Cucerite: ${won.join(', ')}.` : 'Nimeni nu a cucerit regiune.'
  const missedText = missed.length ? ` Ramase libere: ${missed.join(', ')}.` : ''
  state.statusMessage = `${wonText}${missedText}`
}

function resolveFinalTerritoryClaim() {
  const territoryId = Object.values(state.pendingClaims)[0]
  const territory = territoryById(territoryId)
  if (!territory || territory.ownerId) return

  const winners = state.participantIds.filter((playerId) => state.answers[playerId]?.correct)
  if (winners.length !== 1) {
    const correctNames = winners.map((playerId) => playerById(playerId)?.name).filter(Boolean).join(', ')
    state.statusMessage = winners.length
      ? `Ultima regiune ramane nealocata: au raspuns corect mai multi jucatori (${correctNames}). Urmeaza alta intrebare.`
      : 'Ultima regiune ramane nealocata: nimeni nu a raspuns corect. Urmeaza alta intrebare.'
    return
  }

  const winner = playerById(winners[0])
  if (!winner) return

  territory.ownerId = winner.id
  winner.score += territory.points
  state.statusMessage = `${winner.name} castiga duelul pentru ultima regiune si primeste ${territory.capital} (+${territory.points}).`
}

function resolveAttack() {
  const attackPlayer = currentPlayer()
  const territory = territoryById(state.selectedAttackTargetId)
  const defendPlayer = playerById(territory?.ownerId)
  if (!attackPlayer || !territory || !defendPlayer) return

  const attackerCorrect = state.answers[attackPlayer.id]?.correct ?? false
  const defenderCorrect = state.answers[defendPlayer.id]?.correct ?? false

  if (attackerCorrect && defenderCorrect) {
    state.attackRepeatPending = true
    state.statusMessage = `Egalitate pe ${territory.capital}. Nu se dau puncte; urmeaza alta intrebare pentru acelasi atac.`
    return
  }

  if (attackerCorrect && !defenderCorrect) {
    if (territory.id === defendPlayer.capitalTerritoryId) {
      damageCapital(attackPlayer, defendPlayer, territory)
      return
    }

    territory.ownerId = attackPlayer.id
    attackPlayer.score += territory.points
    state.statusMessage = `${attackPlayer.name} a castigat atacul. ${territory.capital} este cucerita pentru ${territory.points} puncte.`
    return
  }

  if (!attackerCorrect && defenderCorrect) {
    defendPlayer.score += territory.points
    state.statusMessage = `${defendPlayer.name} a aparat ${territory.capital} si primeste ${territory.points} puncte.`
    return
  }

  state.attackRepeatPending = true
  state.statusMessage = `Egalitate pe ${territory.capital}. Amandoi au gresit, deci urmeaza alta intrebare pentru acelasi atac.`
}

function damageCapital(attackPlayer: Player, defendPlayer: Player, territory: NonNullable<ReturnType<typeof territoryById>>) {
  defendPlayer.capitalHp = Math.max(defendPlayer.capitalHp - 1, 0)

  if (defendPlayer.capitalHp > 0) {
    attackPlayer.score += territory.points
    state.statusMessage = `${attackPlayer.name} a lovit capitala ${territory.capital} pentru ${territory.points} puncte. ${defendPlayer.name} mai are ${defendPlayer.capitalHp} HP la capitala.`
    return
  }

  defendPlayer.eliminated = true
  const transferred = state.gameState.territories.filter((candidate) => candidate.ownerId === defendPlayer.id)
  for (const candidate of transferred) {
    candidate.ownerId = attackPlayer.id
  }
  attackPlayer.score += territory.points
  state.statusMessage = `${attackPlayer.name} a distrus capitala ${territory.capital} pentru ${territory.points} puncte. ${defendPlayer.name} este eliminat, iar toate teritoriile lui trec la ${attackPlayer.name}.`
}

function continueAfterResult() {
  stopAttackQuestionDelay()
  if (state.phase === 'war-start') {
    startWar()
    return
  }

  state.activeQuestion = null
  state.activeQuestionCorrectIndex = null
  state.activeQuestionNumericAnswer = null
  state.lastResult = null
  state.answers = {}
  state.pendingClaims = {}
  state.participantIds = []

  if (state.questionMode === 'claim') {
    if (!unownedTerritories().length) {
      if (activePlayers().length < 2) {
        state.phase = 'finished'
        state.statusMessage = 'Harta este plina. Pentru atacuri sunt necesari cel putin 2 jucatori.'
        return
      }
      state.phase = 'war-start'
      state.attackRound = 1
      state.turnIndex = 0
      setTurnPlayer()
      state.statusMessage = 'Harta este plina. Incepe razboiul: 6 runde de atacuri pe rand.'
      return
    }

    startClaimSelectionCycle()
    return
  }

  if (state.attackRepeatPending) {
    state.attackRepeatPending = false
    state.phase = 'attack-select'
    beginAttackQuestion()
    return
  }

  advanceAttackTurn()
}

function startWar() {
  if (activePlayers().length < 2) {
    state.phase = 'finished'
    state.statusMessage = 'Partida s-a terminat: nu exista doi jucatori activi pentru razboi.'
    return
  }

  state.phase = 'attack-select'
  state.attackRound = 1
  state.turnIndex = 0
  state.selectedAttackTargetId = null
  setTurnPlayer()
  if (!moveToNextPlayerWithAttackTarget()) return
  state.statusMessage = `Runda 1/6. ${currentPlayer()?.name} alege o regiune adversa de atacat.`
}

function advanceTurn() {
  state.turnIndex = (state.turnIndex + 1) % activePlayers().length
  setTurnPlayer()
}

function startClaimSelectionCycle() {
  state.phase = 'claim-select'
  state.questionMode = 'claim'
  state.pendingClaims = {}
  state.selectedTerritoryId = null

  const remainingTerritories = unownedTerritories()
  if (remainingTerritories.length === 1) {
    const finalTerritory = remainingTerritories[0]
    state.pendingClaims = Object.fromEntries(activePlayers().map((player) => [player.id, finalTerritory.id]))
    state.selectedTerritoryId = finalTerritory.id
    state.turnIndex = 0
    setTurnPlayer()
    state.statusMessage = `Ultima regiune nealocata este ${finalTerritory.capital}. Toti raspund pana exista un singur castigator.`
    beginClaimQuestion()
    return
  }

  state.turnIndex = firstPlayerIndexWithNoClaim()
  setTurnPlayer()
  state.statusMessage = `${currentPlayer()?.name} alege o capitala libera. Dupa ce toti aleg, intrebarea porneste automat.`
}

function advanceToNextClaimSelector() {
  const previousPlayer = currentPlayer()
  const previousTerritory = territoryById(previousPlayer ? state.pendingClaims[previousPlayer.id] : null)
  state.turnIndex = nextPlayerIndexWithNoClaim()
  setTurnPlayer()
  state.statusMessage = `${previousPlayer?.name} a ales ${previousTerritory?.capital}. Urmeaza ${currentPlayer()?.name}.`
}

function claimSelectionComplete() {
  return Object.keys(state.pendingClaims).length >= Math.min(activePlayers().length, unownedTerritories().length)
}

function isFinalTerritoryClaim() {
  const claimedTerritoryIds = new Set(Object.values(state.pendingClaims))
  return claimedTerritoryIds.size === 1 && state.participantIds.length === activePlayers().length && unownedTerritories().length === 1
}

function firstPlayerIndexWithNoClaim() {
  const active = activePlayers()
  const player = active.find((candidate) => !state.pendingClaims[candidate.id])
  return player ? active.indexOf(player) : 0
}

function nextPlayerIndexWithNoClaim() {
  const active = activePlayers()
  for (let offset = 1; offset <= active.length; offset += 1) {
    const index = (state.turnIndex + offset) % active.length
    const player = active[index]
    if (player && !state.pendingClaims[player.id]) return index
  }
  return state.turnIndex
}

function advanceAttackTurn() {
  state.selectedAttackTargetId = null
  incrementAttackTurn()

  if (state.attackRound > maxAttackRounds || !moveToNextPlayerWithAttackTarget() || activePlayers().length < 2) {
    state.phase = 'finished'
    state.statusMessage = 'Partida s-a terminat.'
    setTurnPlayer()
    return
  }

  state.phase = 'attack-select'
  setTurnPlayer()
  state.statusMessage = `Runda ${state.attackRound}/6. ${currentPlayer()?.name} alege o regiune adversa de atacat.`
}

function currentPlayer() {
  const active = activePlayers()
  return active[state.turnIndex % Math.max(active.length, 1)] ?? null
}

function playerById(playerId: string | null | undefined): Player | null {
  if (!playerId) return null
  return state.gameState.players.find((player) => player.id === playerId) ?? null
}

function territoryById(territoryId: string | null | undefined) {
  if (!territoryId) return null
  return state.gameState.territories.find((territory) => territory.id === territoryId) ?? null
}

function unownedTerritories() {
  return state.gameState.territories.filter((territory) => !territory.ownerId)
}

function attackTargets() {
  const playerId = currentPlayer()?.id
  if (!playerId) return []
  return playerAttackTargets(playerId)
}

function playerAttackTargets(playerId: string) {
  return state.gameState.territories.filter((territory) => {
    const owner = playerById(territory.ownerId)
    return territory.ownerId && territory.ownerId !== playerId && owner && !owner.eliminated && isValidAttackTarget(playerId, territory.id)
  })
}

function isValidAttackTarget(playerId: string, targetTerritoryId: string) {
  const target = territoryById(targetTerritoryId)
  if (!target || !target.ownerId || target.ownerId === playerId) return false

  return state.gameState.territories.some((territory) => territory.ownerId === playerId && territory.neighbors.includes(targetTerritoryId))
}

function incrementAttackTurn() {
  state.turnIndex += 1
  if (state.turnIndex >= activePlayers().length) {
    state.turnIndex = 0
    state.attackRound += 1
  }
}

function moveToNextPlayerWithAttackTarget() {
  const active = activePlayers()
  if (state.attackRound > maxAttackRounds || active.length < 2) return false

  const maxSteps = active.length * Math.max(maxAttackRounds - state.attackRound + 1, 1)
  for (let step = 0; step < maxSteps; step += 1) {
    setTurnPlayer()
    if (attackTargets().length) return true
    incrementAttackTurn()
    if (state.attackRound > maxAttackRounds) return false
  }

  return false
}

function activePlayers() {
  return state.gameState.players.filter((player) => !player.eliminated)
}

function setTurnPlayer() {
  const player = currentPlayer()
  state.gameState.turnPlayerId = player?.id ?? ''
  state.gameState.round = state.attackRound
}

function sanitizeName(name: string) {
  return name.trim().slice(0, 24) || 'Jucator'
}

function sanitizeChatText(text: string) {
  return text.trim().replace(/\s+/g, ' ').slice(0, 180)
}

function stopTicking() {
  if (!activeRoom.timer) return
  clearInterval(activeRoom.timer)
  activeRoom.timer = null
}

function stopAttackQuestionDelay() {
  if (!activeRoom.attackQuestionTimer) return
  clearTimeout(activeRoom.attackQuestionTimer)
  activeRoom.attackQuestionTimer = null
}

function startTickingGlobal() {
  stopTicking()
  const room = activeRoom
  activeRoom.timer = setInterval(() => {
    runInRoom(room, () => {
      if (state.phase !== 'question') {
        stopTicking()
        return
      }

      state.secondsLeft -= 1
      if (state.secondsLeft <= 0) {
        resolveQuestion()
        stopTicking()
      }
      room.emitState?.()
    })
  }, 1000)
}
