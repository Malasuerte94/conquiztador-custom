import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { io, type Socket } from 'socket.io-client'
import type { JoinGamePayload, MultiplayerGameSnapshot, QuestionCategory } from '@conquizitdor/shared'
import { fetchQuestionCounts } from '../api'

const roomCodePattern = /^[a-z0-9-]{4,24}$/
const playerColors = ['#2563eb', '#dc2626', '#ca8a04']

function randomRoomCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)))
    .map((value) => (value % 36).toString(36))
    .join('')
}

function getOrCreateRoomCode() {
  const pathCode = window.location.pathname.split('/').filter(Boolean)[0]?.toLowerCase() ?? ''
  if (roomCodePattern.test(pathCode)) return pathCode

  const roomCode = randomRoomCode()
  window.history.replaceState(null, '', `/${roomCode}${window.location.search}${window.location.hash}`)
  return roomCode
}

function getStoredPlayer(roomCode: string) {
  const storageIdKey = `conquizitdor.${roomCode}.playerId`
  const storageNameKey = `conquizitdor.${roomCode}.playerName`
  let playerId = localStorage.getItem(storageIdKey)
  if (!playerId) {
    playerId = crypto.randomUUID()
    localStorage.setItem(storageIdKey, playerId)
  }

  const fallbackName = `Jucator ${playerId.slice(0, 4)}`
  const name = localStorage.getItem(storageNameKey) || fallbackName
  localStorage.setItem(storageNameKey, name)

  return { playerId, name, storageNameKey }
}

export const useGameStore = defineStore('game', () => {
  const roomCode = ref(getOrCreateRoomCode())
  const shareUrl = computed(() => `${window.location.origin}/${roomCode.value}`)
  const storedPlayer = getStoredPlayer(roomCode.value)
  const localPlayerId = ref(storedPlayer.playerId)
  const localPlayerName = ref(storedPlayer.name)
  const snapshot = ref<MultiplayerGameSnapshot | null>(null)
  const connected = ref(false)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const questionCounts = ref<Record<QuestionCategory, number>>({
    'romania-1990-2026': 0,
    it: 0,
    gaming: 0
  })
  let socket: Socket | null = null

  const gameState = computed(() => snapshot.value?.gameState ?? null)
  const players = computed(() => gameState.value?.players ?? [])
  const lobbyPlayers = computed(() => players.value)
  const phase = computed(() => snapshot.value?.phase ?? 'lobby')
  const categories = computed(() => snapshot.value?.categories ?? [])
  const questionMode = computed(() => snapshot.value?.questionMode ?? 'claim')
  const activeQuestion = computed(() => snapshot.value?.activeQuestion ?? null)
  const lastResult = computed(() => snapshot.value?.lastResult ?? null)
  const chatMessages = computed(() => snapshot.value?.chatMessages ?? [])
  const participantIds = computed(() => snapshot.value?.participantIds ?? [])
  const answers = computed(() => snapshot.value?.answers ?? {})
  const pendingClaims = computed(() => snapshot.value?.pendingClaims ?? {})
  const secondsLeft = computed(() => snapshot.value?.secondsLeft ?? 60)
  const attackRound = computed(() => snapshot.value?.attackRound ?? 1)
  const statusMessage = computed(() => snapshot.value?.statusMessage ?? 'Conectare la lobby...')
  const selectedTerritoryId = computed(() => snapshot.value?.selectedTerritoryId ?? null)
  const selectedAttackTargetId = computed(() => snapshot.value?.selectedAttackTargetId ?? null)
  const currentPlayer = computed(() => playerById(snapshot.value?.currentPlayerId))
  const attacker = computed(() => currentPlayer.value)
  const selectedTerritory = computed(() => territoryById(selectedTerritoryId.value))
  const selectedAttackTarget = computed(() => territoryById(selectedAttackTargetId.value))
  const defender = computed(() => playerById(selectedAttackTarget.value?.ownerId))
  const localPlayer = computed(() => playerById(localPlayerId.value))
  const isMyTurn = computed(() => currentPlayer.value?.id === localPlayerId.value)
  const isLocalParticipant = computed(() => participantIds.value.includes(localPlayerId.value))
  const localAnswer = computed(() => answers.value[localPlayerId.value] ?? null)
  const canStart = computed(() => connected.value && players.value.length >= 1 && phase.value === 'lobby')

  function connect() {
    if (socket) return

    socket = io('/', {
      path: '/socket.io',
      transports: ['websocket', 'polling']
    })

    socket.on('connect', () => {
      connected.value = true
      error.value = null
      socket?.emit('player:join', joinPayload())
    })

    socket.on('disconnect', () => {
      connected.value = false
    })

    socket.on('connect_error', (connectError) => {
      connected.value = false
      error.value = connectError.message
    })

    socket.on('game:state', (nextSnapshot: MultiplayerGameSnapshot) => {
      snapshot.value = nextSnapshot
      loading.value = false
    })
  }

  function joinPayload(): JoinGamePayload {
    return {
      playerId: localPlayerId.value,
      name: localPlayerName.value,
      roomCode: roomCode.value
    }
  }

  function playerById(playerId: string | null | undefined) {
    if (!playerId) return null
    return players.value.find((player) => player.id === playerId) ?? null
  }

  function territoryById(territoryId: string | null | undefined) {
    if (!territoryId) return null
    return gameState.value?.territories.find((territory) => territory.id === territoryId) ?? null
  }

  function emit(eventName: string, payload?: unknown) {
    if (!socket?.connected) {
      error.value = 'Nu exista conexiune WebSocket.'
      return
    }
    loading.value = true
    socket.emit(eventName, payload)
  }

  function renameLobbyPlayer(_playerId: string, name: string) {
    localPlayerName.value = name.trim() || localPlayerName.value
    localStorage.setItem(storedPlayer.storageNameKey, localPlayerName.value)
    emit('player:rename', joinPayload())
  }

  function selectLobbyColor(color: string) {
    emit('player:color', { playerId: localPlayerId.value, color })
  }

  function sendChatMessage(text: string) {
    emit('chat:send', { playerId: localPlayerId.value, text })
  }

  function addLobbyPlayer() {
    error.value = 'Deschide jocul intr-un alt browser/dispozitiv pentru un jucator nou.'
  }

  function removeLobbyPlayer() {
    error.value = 'Jucatorii sunt legati de browser prin localStorage.'
  }

  function kickLobbyPlayer(playerId: string) {
    emit('player:kick', playerId)
  }

  function startGame() {
    emit('game:start')
  }

  function resetToLobby() {
    emit('game:reset')
  }

  function selectTerritory(territoryId: string) {
    emit('territory:select', { playerId: localPlayerId.value, territoryId })
  }

  function answerFor(playerId: string, answerIndex: number) {
    if (playerId !== localPlayerId.value) {
      error.value = 'Poti raspunde doar pentru jucatorul din browserul tau.'
      return
    }
    emit('question:answer', { playerId, answerIndex })
  }

  function answerNumericFor(playerId: string, numericAnswer: number) {
    if (playerId !== localPlayerId.value) {
      error.value = 'Poti raspunde doar pentru jucatorul din browserul tau.'
      return
    }
    emit('question:answer', { playerId, numericAnswer })
  }

  function continueAfterResult() {
    emit('result:continue')
  }

  function toggleCategory(category: QuestionCategory) {
    emit('category:toggle', category)
  }

  async function loadQuestionCounts() {
    try {
      const result = await fetchQuestionCounts()
      questionCounts.value = Object.fromEntries(result.questionCounts.map((item) => [item.category, item.count])) as Record<QuestionCategory, number>
    } catch {
      // Counturile sunt doar informative in lobby; jocul poate continua fara ele.
    }
  }

  return {
    activeQuestion,
    answers,
    attackRound,
    attacker,
    canStart,
    categories,
    chatMessages,
    connected,
    currentPlayer,
    defender,
    error,
    gameState,
    isLocalParticipant,
    isMyTurn,
    lastResult,
    lobbyPlayers,
    loading,
    localAnswer,
    localPlayer,
    localPlayerId,
    localPlayerName,
    pendingClaims,
    participantIds,
    phase,
    playerColors,
    questionMode,
    questionCounts,
    roomCode,
    players,
    secondsLeft,
    selectedAttackTarget,
    selectedAttackTargetId,
    selectedTerritory,
    selectedTerritoryId,
    shareUrl,
    statusMessage,
    addLobbyPlayer,
    answerFor,
    answerNumericFor,
    connect,
    continueAfterResult,
    kickLobbyPlayer,
    loadQuestionCounts,
    removeLobbyPlayer,
    renameLobbyPlayer,
    resetToLobby,
    selectLobbyColor,
    selectTerritory,
    sendChatMessage,
    startGame,
    toggleCategory
  }
})
