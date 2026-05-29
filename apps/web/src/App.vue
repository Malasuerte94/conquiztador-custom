<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import {
  CheckCircle2,
  Clock3,
  Clipboard,
  Database,
  Gamepad2,
  Globe2,
  MapPin,
  MessageCircle,
  Play,
  Send,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  XCircle
} from '@lucide/vue'
import type { Player, QuestionCategory } from '@conquizitdor/shared'
import { useGameStore } from './stores/gameStore'
import { useGameAudio } from './composables/useGameAudio'
import { countyShapes, mapViewBox, territoryLabelPositions } from './map/romaniaMap'

const game = useGameStore()
const { bindGestureUnlock, muted: audioMuted, playCue, setVolume, toggleMuted, unlock, volume: audioVolume } = useGameAudio()
const {
  activeQuestion,
  answers,
  attackRound,
  attacker,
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
  localAnswer,
  localPlayer,
  localPlayerId,
  localPlayerName,
  loading,
  pendingClaims,
  participantIds,
  phase,
  players,
  questionMode,
  questionCounts,
  roomCode,
  secondsLeft,
  selectedAttackTarget,
  selectedAttackTargetId,
  selectedTerritory,
  selectedTerritoryId,
  shareUrl,
  statusMessage
} = storeToRefs(game)

const chatDraft = ref('')
const chatScrollEl = ref<HTMLElement | null>(null)
const numericDraft = ref('')
const hoveredTerritoryId = ref<string | null>(null)
const conqueredTerritoryIds = ref<Set<string>>(new Set())
const pendingKickPlayerId = ref<string | null>(null)
const resultContinueSeconds = ref(7)
let previousOwners = new Map<string, string | null>()
let resultContinueTimer: number | null = null

const categoryLabels: Record<QuestionCategory, string> = {
  'romania-1990-2026': 'Romania 1990-2026',
  it: 'IT',
  gaming: 'Gaming'
}

const categoryIcons = {
  'romania-1990-2026': Globe2,
  it: Database,
  gaming: Gamepad2
}

const ownerById = computed(() => new Map(players.value.map((player) => [player.id, player])))
const territoryById = computed(() => new Map((gameState.value?.territories ?? []).map((territory) => [territory.id, territory])))
const participantPlayers = computed(() => participantIds.value.map((playerId) => ownerById.value.get(playerId)).filter((player): player is Player => Boolean(player)))
const winner = computed(() => [...players.value].sort((a, b) => b.score - a.score)[0] ?? null)
const activePlayers = computed(() => players.value.filter((player) => !player.eliminated))
const pendingKickPlayer = computed(() => players.value.find((player) => player.id === pendingKickPlayerId.value) ?? null)
const currentTurnIndex = computed(() => {
  const index = activePlayers.value.findIndex((player) => player.id === currentPlayer.value?.id)
  return index >= 0 ? index : 0
})
const nextTurnPlayer = computed(() => {
  if (!activePlayers.value.length) return null
  return activePlayers.value[(currentTurnIndex.value + 1) % activePlayers.value.length]
})
const isNumericQuestion = computed(() => activeQuestion.value?.kind === 'numeric')
const localHasAnswered = computed(() => hasAnswered(localPlayerId.value))
const parsedNumericDraft = computed(() => parseNumericDraft(numericDraft.value))
const canSubmitNumericAnswer = computed(
  () => isLocalParticipant.value && isNumericQuestion.value && !localHasAnswered.value && !loading.value && parsedNumericDraft.value !== null
)
const showMapTimeline = computed(() => phase.value !== 'lobby' && phase.value !== 'finished')
const isWarTimeline = computed(
  () => phase.value === 'war-start' || phase.value === 'attack-select' || ((phase.value === 'question' || phase.value === 'result') && questionMode.value === 'attack')
)
const phaseTimeline = computed(() => {
  const currentStage = phase.value === 'capital-select' ? 'capital' : phase.value === 'claim-select' || questionMode.value === 'claim' ? 'claim' : 'war'
  return [
    { id: 'capital', label: 'Capitale', state: currentStage === 'capital' ? 'active' : 'done' },
    { id: 'claim', label: 'Alocare', state: currentStage === 'capital' ? 'upcoming' : currentStage === 'claim' ? 'active' : 'done' },
    { id: 'war', label: 'Razboi', state: currentStage === 'war' ? 'active' : 'upcoming' }
  ]
})

const warTimeline = computed(() =>
  Array.from({ length: 6 }, (_, roundIndex) => {
    const round = roundIndex + 1
    return {
      round,
      state: round < attackRound.value ? 'done' : round === attackRound.value ? 'active' : 'upcoming',
      turns: activePlayers.value.map((player, playerIndex) => ({
        player,
        state:
          round < attackRound.value || (round === attackRound.value && playerIndex < currentTurnIndex.value)
            ? 'done'
            : round === attackRound.value && playerIndex === currentTurnIndex.value
              ? 'active'
              : 'upcoming'
      }))
    }
  })
)

function territoryFill(ownerId: string | null) {
  return ownerId ? ownerById.value.get(ownerId)?.color ?? '#f8f5ef' : '#f8f5ef'
}

function territoryTextColor(ownerId: string | null) {
  return ownerId ? '#ffffff' : '#151413'
}

function capitalOwnerForTerritory(territoryId: string) {
  return players.value.find((player) => !player.eliminated && player.capitalTerritoryId === territoryId) ?? null
}

function territoryStroke(territoryId: string, ownerId: string | null) {
  const claimantId = Object.entries(pendingClaims.value).find(([, claimedTerritoryId]) => claimedTerritoryId === territoryId)?.[0]
  if (claimantId) return ownerById.value.get(claimantId)?.color ?? '#b45309'
  if (phase.value === 'claim-select' && selectedTerritoryId.value === territoryId) return '#0f766e'
  if (phase.value === 'capital-select' && selectedTerritoryId.value === territoryId) return '#0f766e'
  if (phase.value === 'attack-select' && selectedAttackTargetId.value === territoryId) return '#facc15'
  if (hoveredTerritoryId.value === territoryId) return '#facc15'
  return ownerId ? '#f8f5ef' : '#4d3d2a'
}

function territoryStrokeWidth(territoryId: string) {
  if (Object.values(pendingClaims.value).includes(territoryId)) return 5
  if (selectedTerritoryId.value === territoryId || selectedAttackTargetId.value === territoryId) return 6
  if (hoveredTerritoryId.value === territoryId) return 5
  return 2.5
}

function territoryPathClass(territoryId: string) {
  return {
    'region-path': true,
    'region-path--hovered': hoveredTerritoryId.value === territoryId,
    'region-path--attack': selectedAttackTargetId.value === territoryId && (phase.value === 'attack-select' || questionMode.value === 'attack'),
    'region-path--battle': selectedAttackTargetId.value === territoryId && phase.value === 'result' && questionMode.value === 'attack',
    'region-path--claimed': Object.values(pendingClaims.value).includes(territoryId),
    'region-path--conquered': conqueredTerritoryIds.value.has(territoryId)
  }
}

function isColorTakenByOther(color: string) {
  return players.value.some((player) => player.id !== localPlayerId.value && player.color === color)
}

function sendChat() {
  const text = chatDraft.value.trim()
  if (!text) return
  game.sendChatMessage(text)
  chatDraft.value = ''
}

function scrollChatToBottom() {
  void nextTick(() => {
    const element = chatScrollEl.value
    if (!element) return
    element.scrollTop = element.scrollHeight
  })
}

function requestKickPlayer(playerId: string) {
  if (playerId === localPlayerId.value) return
  pendingKickPlayerId.value = playerId
}

function cancelKickPlayer() {
  pendingKickPlayerId.value = null
}

function confirmKickPlayer() {
  const playerId = pendingKickPlayerId.value
  if (!playerId) return
  game.kickLobbyPlayer(playerId)
  pendingKickPlayerId.value = null
}

function hasAnswered(playerId: string) {
  const answer = answers.value[playerId]
  if (!answer) return false
  return isNumericQuestion.value ? answer.numericAnswer !== null && answer.numericAnswer !== undefined : answer.answerIndex !== null
}

function parseNumericDraft(value: string) {
  const normalizedValue = value.trim().replace(',', '.')
  if (!normalizedValue) return null
  const numericAnswer = Number(normalizedValue)
  return Number.isFinite(numericAnswer) ? numericAnswer : null
}

function sendNumericAnswer() {
  if (!canSubmitNumericAnswer.value || parsedNumericDraft.value === null) return
  game.answerNumericFor(localPlayerId.value, parsedNumericDraft.value)
}

function formatNumber(value: number | null | undefined) {
  if (value === null || value === undefined) return '-'
  return Number.isInteger(value) ? String(value) : value.toLocaleString('ro-RO', { maximumFractionDigits: 2 })
}

function resultOptionClass(index: number) {
  if (lastResult.value?.correctIndex === index) return 'border-brand bg-emerald-100 text-brand shadow-[4px_4px_0_#0f766e]'

  const pickedWrong = participantPlayers.value.some((player) => answers.value[player.id]?.answerIndex === index)
  if (pickedWrong) return 'border-danger bg-red-50 text-danger'

  return 'border-line bg-paper text-line/70'
}

function playersForOption(index: number) {
  return participantPlayers.value.filter((player) => answers.value[player.id]?.answerIndex === index)
}

function clearResultContinueTimer() {
  if (!resultContinueTimer) return
  window.clearInterval(resultContinueTimer)
  resultContinueTimer = null
}

function startGameWithAudio() {
  void unlock()
  game.startGame()
}

function continueAfterResultWithAudio() {
  void unlock()
  game.continueAfterResult()
}

function updateAudioVolume(event: Event) {
  setVolume(Number((event.target as HTMLInputElement).value))
}

async function copyShareUrl() {
  await navigator.clipboard?.writeText(shareUrl.value)
}

watch(phase, (nextPhase, previousPhase) => {
  if (previousPhase === 'lobby' && nextPhase === 'capital-select') {
    playCue('game-start')
  }

  if (nextPhase === 'war-start' && previousPhase !== 'war-start') {
    playCue('war-start')
  }

  if (nextPhase === 'result' && previousPhase !== 'result') {
    const localCorrect = answers.value[localPlayerId.value]?.correct
    if (localCorrect === true) playCue('correct')
    if (localCorrect === false) playCue('wrong')
  }

  if (nextPhase === 'finished' && previousPhase !== 'finished') {
    playCue('conquer')
  }
})

watch(
  () => activeQuestion.value?.id ?? null,
  (nextQuestionId, previousQuestionId) => {
    numericDraft.value = ''
    if (phase.value === 'question' && nextQuestionId && nextQuestionId !== previousQuestionId) {
      playCue('question')
    }
  }
)

watch(
  () => chatMessages.value.at(-1)?.id ?? '',
  () => scrollChatToBottom(),
  { flush: 'post', immediate: true }
)

watch(selectedAttackTargetId, (nextTargetId, previousTargetId) => {
  if (phase.value === 'attack-select' && nextTargetId && nextTargetId !== previousTargetId) {
    playCue('attack-select')
  }
})

watch(phase, (nextPhase) => {
  clearResultContinueTimer()
  resultContinueSeconds.value = 7
  if (nextPhase !== 'result') return

  resultContinueTimer = window.setInterval(() => {
    if (phase.value !== 'result') {
      clearResultContinueTimer()
      return
    }

    resultContinueSeconds.value = Math.max(resultContinueSeconds.value - 1, 0)
    if (resultContinueSeconds.value === 0) {
      clearResultContinueTimer()
      game.continueAfterResult()
    }
  }, 1000)
})

watch(
  () => (gameState.value?.territories ?? []).map((territory) => `${territory.id}:${territory.ownerId ?? '-'}`).join('|'),
  () => {
    const territories = gameState.value?.territories ?? []
    if (!previousOwners.size) {
      previousOwners = new Map(territories.map((territory) => [territory.id, territory.ownerId]))
      return
    }

    const changedIds: string[] = []
    for (const territory of territories) {
      const previousOwner = previousOwners.get(territory.id) ?? null
      if (phase.value !== 'lobby' && previousOwner !== territory.ownerId && territory.ownerId) {
        changedIds.push(territory.id)
      }
    }

    previousOwners = new Map(territories.map((territory) => [territory.id, territory.ownerId]))
    if (!changedIds.length) return

    playCue('conquer')
    conqueredTerritoryIds.value = new Set([...conqueredTerritoryIds.value, ...changedIds])
    window.setTimeout(() => {
      conqueredTerritoryIds.value = new Set([...conqueredTerritoryIds.value].filter((territoryId) => !changedIds.includes(territoryId)))
    }, 2200)
  }
)

onMounted(() => {
  bindGestureUnlock()
  game.connect()
  game.loadQuestionCounts()
})
</script>

<template>
  <main class="h-screen overflow-hidden bg-paper text-ink">
    <div class="grid h-full grid-cols-[320px_minmax(0,1fr)_340px] grid-rows-1 gap-3 p-3">
      <aside class="panel-pop flex min-h-0 flex-col gap-3 overflow-y-auto border-4 border-line bg-paper p-3 shadow-[6px_6px_0_#4d3d2a]">
        <section class="panel-pop border-2 border-line bg-ink p-3 text-paper">
          <p class="text-xs font-bold uppercase tracking-[0.2em] text-map">Conquizitdor</p>
          <h1 class="mt-1 text-2xl font-black leading-tight">Romania Quiz War</h1>
          <div class="mt-3 flex items-center justify-between border-2 border-paper/20 px-2 py-1 text-sm font-bold">
            <span>WebSocket</span>
            <span :class="connected ? 'text-emerald-300' : 'text-red-300'">{{ connected ? 'conectat' : 'deconectat' }}</span>
          </div>
          <div class="mt-2 grid gap-2 border-2 border-paper/20 px-2 py-2">
            <div class="flex items-center justify-between gap-2 text-sm font-black">
              <span>Camera</span>
              <span class="font-mono uppercase text-map">{{ roomCode }}</span>
            </div>
            <button
              class="inline-flex items-center justify-center gap-2 border-2 border-paper/30 bg-paper px-2 py-1 text-sm font-black text-ink hover:bg-map"
              type="button"
              @click="copyShareUrl"
            >
              <Clipboard class="h-4 w-4" />
              Copiaza link
            </button>
          </div>
          <div class="mt-2 grid grid-cols-[auto_1fr] items-center gap-2 border-2 border-paper/20 px-2 py-1">
            <button
              class="grid h-9 w-9 place-items-center border-2 border-paper/30 bg-paper text-ink hover:bg-map"
              type="button"
              :title="audioMuted ? 'Porneste sunetul' : 'Opreste sunetul'"
              @click="toggleMuted"
            >
              <VolumeX v-if="audioMuted" class="h-5 w-5" />
              <Volume2 v-else class="h-5 w-5" />
            </button>
            <label class="grid gap-1 text-xs font-black uppercase tracking-[0.12em] text-paper/80">
              Sunet
              <input
                class="audio-slider w-full"
                type="range"
                min="0"
                max="1"
                step="0.05"
                :value="audioVolume"
                :disabled="audioMuted"
                @input="updateAudioVolume"
              />
            </label>
          </div>
        </section>

        <section v-if="phase === 'lobby'" class="panel-pop border-2 border-line bg-white p-3">
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-line/70">Lobby</p>
          <label class="mt-2 grid gap-1 text-sm font-bold">
            <span>Numele meu</span>
            <input
              class="border-2 border-line bg-paper px-3 py-2"
              :value="localPlayerName"
              @change="game.renameLobbyPlayer(localPlayerId, ($event.target as HTMLInputElement).value)"
            />
          </label>

          <div class="mt-3 grid gap-2 text-sm font-bold">
            <span>Culoarea mea</span>
            <div class="grid grid-cols-3 gap-2">
              <button
                v-for="color in game.playerColors"
                :key="color"
                class="h-10 border-2 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35"
                :class="localPlayer?.color === color ? 'border-ink ring-4 ring-warn' : 'border-line'"
                :style="{ backgroundColor: color }"
                :disabled="isColorTakenByOther(color)"
                :title="isColorTakenByOther(color) ? 'Culoarea este deja luata' : 'Alege culoarea'"
                type="button"
                @click="game.selectLobbyColor(color)"
              />
            </div>
          </div>

          <div class="mt-3 grid gap-2">
            <div v-for="player in lobbyPlayers" :key="player.id" class="grid gap-2 border-2 border-line bg-paper p-2 text-sm font-bold">
              <div class="flex items-center justify-between gap-2">
                <span class="flex items-center gap-2">
                  <span class="h-3 w-3 border border-line" :style="{ backgroundColor: player.color }" />
                  {{ player.name }}
                </span>
                <span>{{ player.id === localPlayerId ? 'tu' : 'online' }}</span>
              </div>
              <button
                class="border-2 border-danger bg-red-50 px-2 py-1 text-left text-xs font-black text-danger hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
                type="button"
                :disabled="player.id === localPlayerId"
                @click="requestKickPlayer(player.id)"
              >
                Kick
              </button>
            </div>
          </div>

          <button
            class="mt-3 inline-flex w-full items-center justify-center gap-2 border-2 border-line bg-ink px-4 py-2 font-black text-paper hover:bg-brand-strong disabled:opacity-50"
            type="button"
            :disabled="loading || !connected || players.length < 1"
            @click="startGameWithAudio"
          >
            <Play class="h-5 w-5" />
            Start
          </button>
        </section>

        <section v-if="phase === 'lobby'" class="panel-pop border-2 border-line bg-white p-3">
          <div class="mb-3 flex items-center justify-between gap-3">
            <div>
              <p class="text-xs font-bold uppercase tracking-[0.16em] text-line/70">Domenii</p>
              <h2 class="text-lg font-black">Doar romana</h2>
            </div>
            <CheckCircle2 class="h-6 w-6 text-brand" />
          </div>
          <div class="grid gap-2">
            <button
              v-for="label, category in categoryLabels"
              :key="category"
              class="flex items-center justify-between border-2 border-line px-3 py-2 text-sm font-bold transition hover:bg-map disabled:opacity-50"
              :class="categories.includes(category) ? 'bg-brand text-white' : 'bg-paper text-ink'"
              :disabled="phase !== 'lobby'"
              type="button"
              @click="game.toggleCategory(category)"
            >
              <span class="flex items-center gap-2">
                <component :is="categoryIcons[category]" class="h-5 w-5" />
                {{ label }}
              </span>
              <span class="text-right leading-tight">
                <span class="block">{{ categories.includes(category) ? 'ON' : 'OFF' }}</span>
                <span class="block text-[11px] uppercase tracking-[0.08em] opacity-80">{{ questionCounts[category] || '-' }} intrebari</span>
              </span>
            </button>
          </div>
        </section>

        <section class="panel-pop flex min-h-0 flex-1 flex-col border-2 border-line bg-white p-3">
          <div class="mb-3 flex items-center justify-between gap-3">
            <div>
              <p class="text-xs font-bold uppercase tracking-[0.16em] text-line/70">Chat</p>
              <h2 class="text-lg font-black">Lobby live</h2>
            </div>
            <MessageCircle class="h-6 w-6 text-brand" />
          </div>

          <div ref="chatScrollEl" class="min-h-32 flex-1 overflow-y-auto border-2 border-line bg-paper p-2">
            <div v-if="!chatMessages.length" class="grid h-full place-items-center text-center text-sm font-bold text-line/60">
              Niciun mesaj inca.
            </div>
            <div v-else class="grid gap-2">
              <div v-for="message in chatMessages" :key="message.id" class="chat-message border-2 border-line bg-white p-2 text-sm">
                <div class="mb-1 flex items-center justify-between gap-2 font-black">
                  <span class="flex min-w-0 items-center gap-2">
                    <span class="h-3 w-3 shrink-0 border border-line" :style="{ backgroundColor: message.color }" />
                    <span class="truncate">{{ message.playerName }}</span>
                  </span>
                  <span class="shrink-0 text-[10px] font-bold text-line/50">{{ new Date(message.createdAt).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' }) }}</span>
                </div>
                <p class="break-words font-bold leading-snug">{{ message.text }}</p>
              </div>
            </div>
          </div>

          <form class="mt-2 flex gap-2" @submit.prevent="sendChat">
            <input
              v-model="chatDraft"
              class="min-w-0 flex-1 border-2 border-line bg-paper px-3 py-2 text-sm font-bold"
              maxlength="180"
              placeholder="Scrie mesaj..."
            />
            <button class="grid h-10 w-10 shrink-0 place-items-center border-2 border-line bg-ink text-paper hover:bg-brand-strong disabled:opacity-50" type="submit" :disabled="!chatDraft.trim() || !connected">
              <Send class="h-5 w-5" />
            </button>
          </form>
        </section>

        <button
          v-if="phase !== 'lobby'"
          class="border-2 border-line bg-paper px-3 py-2 text-left font-black hover:bg-map"
          type="button"
          @click="game.resetToLobby"
        >
          Inapoi la lobby
        </button>
      </aside>

      <section
        v-if="pendingKickPlayer"
        class="modal-pop fixed left-1/2 top-1/2 z-50 w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 border-4 border-line bg-white p-4 shadow-[8px_8px_0_#4d3d2a]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="kick-confirm-title"
      >
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="text-xs font-bold uppercase tracking-[0.16em] text-danger">Confirmare</p>
            <h2 id="kick-confirm-title" class="mt-1 text-2xl font-black">Scoti jucatorul?</h2>
          </div>
          <button
            class="grid h-9 w-9 shrink-0 place-items-center border-2 border-line bg-paper text-line hover:bg-map"
            type="button"
            aria-label="Inchide confirmarea"
            @click="cancelKickPlayer"
          >
            <XCircle class="h-5 w-5" />
          </button>
        </div>
        <p class="mt-3 border-2 border-line bg-paper p-3 font-bold">
          {{ pendingKickPlayer.name }} va fi scos din lobby. Poate reintra doar daca deschide din nou camera.
        </p>
        <div class="mt-4 grid grid-cols-2 gap-2">
          <button
            class="border-2 border-line bg-paper px-4 py-2 font-black hover:bg-map"
            type="button"
            @click="cancelKickPlayer"
          >
            Renunta
          </button>
          <button
            class="border-2 border-danger bg-danger px-4 py-2 font-black text-white hover:brightness-110 disabled:opacity-50"
            type="button"
            :disabled="loading"
            @click="confirmKickPlayer"
          >
            Da, kick
          </button>
        </div>
      </section>

      <section class="relative min-h-0 overflow-hidden border-4 border-line bg-map shadow-[6px_6px_0_#4d3d2a]">
        <div
          v-if="showMapTimeline"
          class="timeline-pop absolute right-4 top-4 z-20 w-[min(520px,calc(100%-2rem))] border-2 border-line bg-paper/95 p-3 shadow-[4px_4px_0_#4d3d2a]"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-xs font-bold uppercase tracking-[0.16em] text-line/70">Timeline joc</p>
              <h2 class="mt-0.5 flex items-center gap-2 text-lg font-black leading-tight">
                <Swords class="h-5 w-5 text-danger" />
                {{ isWarTimeline ? `Runda ${attackRound}/6` : phase === 'capital-select' ? 'Alegere capitale' : 'Alocare regiuni' }}
              </h2>
            </div>
            <div class="min-w-0 text-right text-xs font-black uppercase tracking-[0.12em]">
              <p class="truncate text-line/70">Acum: {{ currentPlayer?.name ?? '-' }}</p>
              <p class="truncate text-brand">Urmeaza: {{ nextTurnPlayer?.name ?? '-' }}</p>
            </div>
          </div>

          <div class="mt-3 grid grid-cols-3 gap-1.5">
            <div
              v-for="step in phaseTimeline"
              :key="step.id"
              class="border-2 px-2 py-1 text-center text-[11px] font-black uppercase tracking-[0.08em]"
              :class="step.state === 'active' ? 'border-danger bg-white text-ink' : step.state === 'done' ? 'border-brand bg-emerald-50 text-brand' : 'border-line bg-map text-line/60'"
            >
              {{ step.label }}
            </div>
          </div>

          <div v-if="!isWarTimeline" class="mt-3 grid gap-1.5">
            <div
              v-for="player, index in activePlayers"
              :key="player.id"
              class="flex min-w-0 items-center justify-between gap-2 border-2 px-2 py-1 text-xs font-black"
              :class="index === currentTurnIndex ? 'border-ink bg-ink text-paper' : index < currentTurnIndex ? 'border-brand bg-emerald-50 text-brand' : 'border-line bg-paper text-line/70'"
            >
              <span class="flex min-w-0 items-center gap-2">
                <span class="h-3 w-3 shrink-0 border border-line" :style="{ backgroundColor: player.color }" />
                <span class="truncate">{{ player.name }}</span>
              </span>
              <span>{{ index === currentTurnIndex ? 'la rand' : index < currentTurnIndex ? 'gata' : 'urmeaza' }}</span>
            </div>
          </div>

          <div v-else class="mt-3 grid grid-cols-6 gap-1.5">
            <div
              v-for="round in warTimeline"
              :key="round.round"
              class="min-w-0 border-2 p-1.5"
              :class="round.state === 'active' ? 'border-danger bg-white' : round.state === 'done' ? 'border-brand bg-emerald-50' : 'border-line bg-map'"
            >
              <div class="mb-1 flex items-center justify-between gap-1">
                <span class="text-[11px] font-black uppercase leading-none">R{{ round.round }}</span>
                <span
                  class="h-2.5 w-2.5 shrink-0 border border-line"
                  :class="round.state === 'active' ? 'bg-danger' : round.state === 'done' ? 'bg-brand' : 'bg-paper'"
                />
              </div>
              <div class="grid gap-1">
                <div
                  v-for="turn in round.turns"
                  :key="`${round.round}-${turn.player.id}`"
                  class="h-5 min-w-0 border border-line px-1 text-[10px] font-black leading-5"
                  :class="turn.state === 'active' ? 'bg-ink text-paper' : turn.state === 'done' ? 'bg-brand text-white' : 'bg-paper text-line/70'"
                  :title="`${turn.player.name} - ${turn.state === 'active' ? 'la rand' : turn.state === 'done' ? 'jucat' : 'urmeaza'}`"
                >
                  <span class="block truncate">{{ turn.player.name }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <svg class="h-full w-full" :viewBox="mapViewBox" role="img" aria-label="Harta Romaniei pe regiuni">
          <defs>
            <filter id="regionShadow" x="-10%" y="-10%" width="120%" height="120%">
              <feDropShadow dx="2" dy="3" stdDeviation="1" flood-color="#4d3d2a" flood-opacity="0.35" />
            </filter>
            <pattern id="mapTexture" width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M0 28 L28 0" stroke="#c9b485" stroke-width="1" opacity="0.35" />
            </pattern>
          </defs>

          <rect x="0" y="0" width="920" height="700" fill="url(#mapTexture)" opacity="0.55" />

          <g v-for="county in countyShapes" :key="county.id">
            <path
              v-for="path in county.paths"
              :key="path"
              :d="path"
              :fill="territoryFill(territoryById.get(county.territoryId)?.ownerId ?? null)"
              :stroke="territoryStroke(county.territoryId, territoryById.get(county.territoryId)?.ownerId ?? null)"
              :stroke-width="territoryStrokeWidth(county.territoryId)"
              filter="url(#regionShadow)"
              :class="territoryPathClass(county.territoryId)"
              @mouseenter="hoveredTerritoryId = county.territoryId"
              @mouseleave="hoveredTerritoryId = null"
              @click="game.selectTerritory(county.territoryId)"
            >
              <title>{{ county.name }} · {{ territoryById.get(county.territoryId)?.name }}</title>
            </path>
          </g>

          <g v-for="territory in gameState?.territories ?? []" :key="`label-${territory.id}`" class="pointer-events-none">
            <template v-if="territoryLabelPositions[territory.id]">
              <circle
                :cx="territoryLabelPositions[territory.id].x"
                :cy="territoryLabelPositions[territory.id].y - 22"
                r="6"
                :fill="territory.ownerId ? '#ffffff' : '#0f766e'"
                stroke="#4d3d2a"
                stroke-width="2.5"
              />
              <text
                :x="territoryLabelPositions[territory.id].x"
                :y="territoryLabelPositions[territory.id].y"
                :fill="territoryTextColor(territory.ownerId)"
                class="select-none text-[16px] font-black"
                text-anchor="middle"
                paint-order="stroke"
                stroke="#4d3d2a"
                stroke-width="3"
                stroke-linejoin="round"
              >
                {{ territory.capital }}
              </text>
              <text
                :x="territoryLabelPositions[territory.id].x"
                :y="territoryLabelPositions[territory.id].y + (capitalOwnerForTerritory(territory.id) ? 48 : 22)"
                :fill="territoryTextColor(territory.ownerId)"
                class="select-none text-[12px] font-black"
                text-anchor="middle"
                paint-order="stroke"
                stroke="#4d3d2a"
                stroke-width="3"
                stroke-linejoin="round"
              >
                {{ territory.points }}p
              </text>
              <g v-if="capitalOwnerForTerritory(territory.id)">
                <rect
                  :x="territoryLabelPositions[territory.id].x - 36"
                  :y="territoryLabelPositions[territory.id].y + 12"
                  width="72"
                  height="22"
                  fill="#151413"
                  stroke="#f8f5ef"
                  stroke-width="2"
                />
                <text
                  :x="territoryLabelPositions[territory.id].x"
                  :y="territoryLabelPositions[territory.id].y + 28"
                  fill="#f8f5ef"
                  class="select-none text-[12px] font-black"
                  text-anchor="middle"
                >
                  CAP {{ capitalOwnerForTerritory(territory.id)?.capitalHp }}/3
                </text>
              </g>
            </template>
          </g>
        </svg>

        <div v-if="phase === 'lobby'" class="panel-pop absolute inset-3 flex items-center justify-center border-2 border-line bg-paper/90 p-5">
          <div class="max-w-xl text-center">
            <h2 class="text-4xl font-black">Lobby</h2>
            <p class="mt-2 text-lg font-bold">Asteapta jucatori, alege domeniile si apasa Start.</p>
          </div>
        </div>
      </section>

      <aside class="panel-pop flex min-h-0 flex-col gap-3 overflow-y-auto border-4 border-line bg-paper p-3 shadow-[6px_6px_0_#4d3d2a]">
        <section class="panel-pop border-2 border-line bg-white p-3">
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-line/70">Jucatori</p>
          <div class="mt-2 grid gap-2">
            <div v-for="player in players" :key="player.id" class="player-card border-2 border-line bg-paper p-2 text-sm font-bold">
              <div class="flex items-center justify-between gap-2">
                <span class="flex items-center gap-2">
                  <span class="h-3 w-3 border border-line" :style="{ backgroundColor: player.color }" />
                  {{ player.name }}
                </span>
                <span>{{ player.score }}p</span>
              </div>
              <div class="mt-1 text-xs text-line/80">
                {{ player.eliminated ? 'eliminat' : player.capitalTerritoryId ? `capitala ${player.capitalHp}/3 HP` : 'fara capitala' }}
              </div>
            </div>
          </div>
        </section>

        <section v-if="phase === 'capital-select'" class="panel-pop border-2 border-line bg-white p-3">
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-line/70">Capitala</p>
          <h2 class="mt-1 text-xl font-black">{{ isMyTurn ? 'Alege-ti capitala' : `${currentPlayer?.name} isi alege capitala` }}</h2>
          <div class="mt-3 grid gap-2 text-sm font-bold">
            <div v-for="player in players" :key="player.id" class="flex items-center justify-between border-2 border-line bg-paper p-2">
              <span>{{ player.name }}</span>
              <span>{{ player.capitalTerritoryId ? `${gameState?.territories.find((territory) => territory.id === player.capitalTerritoryId)?.capital} · ${player.capitalHp}/3 HP` : 'nu a ales' }}</span>
            </div>
          </div>
        </section>

        <section v-if="phase === 'claim-select'" class="panel-pop border-2 border-line bg-white p-3">
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-line/70">Alocare</p>
          <h2 class="mt-1 text-xl font-black">{{ isMyTurn ? 'Alege o regiune libera' : `${currentPlayer?.name} alege o regiune libera` }}</h2>
          <div class="mt-3 grid gap-2 text-sm font-bold">
            <div v-for="player in players" :key="player.id" class="flex items-center justify-between border-2 border-line bg-paper p-2">
              <span>{{ player.name }}</span>
              <span>{{ pendingClaims[player.id] ? gameState?.territories.find((territory) => territory.id === pendingClaims[player.id])?.capital : 'nu a ales' }}</span>
            </div>
          </div>
        </section>

        <section v-if="phase === 'attack-select'" class="war-pulse panel-pop border-2 border-line bg-white p-3">
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-line/70">Atac</p>
          <h2 class="mt-1 text-xl font-black">{{ attacker?.name }} ataca</h2>
          <p class="mt-2 border-2 border-line bg-paper p-2 font-bold">
            {{ selectedAttackTarget ? `${selectedAttackTarget.capital}, aparata de ${defender?.name}` : isMyTurn ? 'Alege o regiune adversa vecina cu unul dintre teritoriile tale.' : 'Asteapta alegerea atacatorului.' }}
          </p>
          <p class="mt-2 text-sm font-bold text-line/70">{{ statusMessage }}</p>
        </section>

        <section class="panel-pop border-2 border-line bg-white p-3">
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-line/70">Selectie</p>
          <h2 class="mt-1 flex items-center gap-2 text-xl font-black">
            <MapPin class="h-5 w-5" />
            {{ selectedAttackTarget?.capital ?? selectedTerritory?.capital ?? 'Neselectat' }}
          </h2>
          <div class="mt-3 grid gap-2 text-sm font-bold">
            <div class="border-2 border-line bg-paper p-2">Regiune: {{ selectedAttackTarget?.name ?? selectedTerritory?.name ?? '-' }}</div>
            <div class="border-2 border-line bg-paper p-2">Miza: {{ selectedAttackTarget?.points ?? selectedTerritory?.points ?? '-' }} puncte</div>
            <div class="border-2 border-line bg-paper p-2">
              Stapan:
              {{ (selectedAttackTarget?.ownerId ? ownerById.get(selectedAttackTarget.ownerId)?.name : selectedTerritory?.ownerId ? ownerById.get(selectedTerritory.ownerId)?.name : 'Liber') ?? 'Liber' }}
            </div>
          </div>
        </section>

        <p v-if="error" class="border-4 border-danger bg-red-50 p-3 font-bold text-danger">{{ error }}</p>
      </aside>
    </div>

    <section v-if="phase === 'war-start'" class="modal-pop fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[min(720px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-auto border-4 border-line bg-white p-4 shadow-[8px_8px_0_#4d3d2a]">
      <p class="text-sm font-bold uppercase tracking-[0.16em] text-line/70">Razboi</p>
      <h2 class="mt-1 text-2xl font-black">Incep cele 6 runde de atac</h2>
      <p class="mt-3 border-2 border-line bg-map p-3 font-bold">Pe rand, fiecare jucator alege o regiune adversa. Intrebarea apare doar pentru atacator si aparator.</p>
      <button class="mt-3 border-2 border-line bg-ink px-4 py-2 font-black text-paper hover:bg-brand-strong" type="button" @click="continueAfterResultWithAudio">Incepe razboiul</button>
    </section>

    <section v-if="phase === 'question'" class="modal-pop fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[min(760px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-auto border-4 border-line bg-white p-4 shadow-[8px_8px_0_#4d3d2a]">
      <div class="mb-3 flex items-start justify-between gap-3">
        <div>
          <p class="text-sm font-bold uppercase tracking-[0.16em] text-line/70">{{ activeQuestion ? categoryLabels[activeQuestion.category] : 'Se incarca' }}</p>
          <h2 class="text-xl font-black leading-tight">{{ activeQuestion?.prompt }}</h2>
        </div>
        <div class="flex min-w-20 items-center justify-center gap-2 border-2 border-line bg-paper px-3 py-2 font-black">
          <Clock3 class="h-5 w-5" />
          {{ secondsLeft }}
        </div>
      </div>

      <form v-if="isLocalParticipant && isNumericQuestion" class="grid gap-3" @submit.prevent="sendNumericAnswer">
        <label class="grid gap-2 font-black">
          <span>Raspuns numeric {{ activeQuestion?.unit ? `(${activeQuestion.unit})` : '' }}</span>
          <input
            v-model="numericDraft"
            class="border-4 border-line bg-paper px-4 py-3 text-2xl font-black outline-none focus:border-brand"
            inputmode="decimal"
            type="text"
            autocomplete="off"
            :disabled="localHasAnswered"
            placeholder="Introdu numarul"
          />
        </label>
        <button
          class="border-2 border-line bg-ink px-4 py-3 font-black text-paper hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50"
          type="submit"
          :disabled="!canSubmitNumericAnswer"
        >
          Trimite raspunsul
        </button>
        <p class="border-2 border-line bg-map p-3 text-sm font-bold">Castiga cel mai apropiat raspuns. Daca distanta este egala, castiga cine a raspuns primul.</p>
      </form>

      <div v-else-if="isLocalParticipant" class="grid gap-2">
        <button
          v-for="option, index in activeQuestion?.options ?? []"
          :key="option"
          class="answer-option min-h-11 border-2 border-line bg-white px-3 py-2 text-left font-bold transition hover:bg-map disabled:opacity-60"
          :class="localAnswer?.answerIndex === index ? 'bg-brand text-white' : ''"
          :disabled="localHasAnswered || loading"
          type="button"
          @click="game.answerFor(localPlayerId, index)"
        >
          {{ option }}
        </button>
      </div>
      <p v-else class="border-2 border-line bg-map p-3 font-bold">Nu esti participant la intrebarea aceasta. Asteapta rezultatul.</p>
    </section>

    <section v-if="phase === 'result'" class="modal-pop fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[min(720px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-auto border-4 border-line bg-white p-4 shadow-[8px_8px_0_#4d3d2a]">
      <p class="text-sm font-bold uppercase tracking-[0.16em] text-line/70">Rezultat</p>
      <h2 class="mt-1 text-2xl font-black">Raspunsul intrebarii</h2>

      <div v-if="activeQuestion && lastResult && !isNumericQuestion" class="mt-3 grid gap-2">
        <div
          v-for="option, index in activeQuestion.options"
          :key="option"
          class="answer-reveal border-2 px-3 py-2 font-black transition"
          :class="resultOptionClass(index)"
        >
          <div class="flex items-center justify-between gap-3">
            <span>{{ option }}</span>
            <span v-if="lastResult.correctIndex === index" class="inline-flex items-center gap-1 text-sm uppercase tracking-[0.08em]">
              <CheckCircle2 class="h-5 w-5" />
              corect
            </span>
          </div>
          <div v-if="playersForOption(index).length" class="mt-2 flex flex-wrap gap-1.5">
            <span
              v-for="player in playersForOption(index)"
              :key="`picked-${index}-${player.id}`"
              class="inline-flex max-w-full items-center gap-1 border border-line bg-white px-2 py-1 text-[11px] font-black uppercase tracking-[0.06em] text-line"
            >
              <span class="h-2.5 w-2.5 shrink-0 border border-line" :style="{ backgroundColor: player.color }" />
              <span class="truncate">{{ player.name }}</span>
            </span>
          </div>
        </div>
      </div>

      <div v-if="activeQuestion && lastResult && isNumericQuestion" class="mt-3 grid gap-2">
        <div class="answer-reveal border-2 border-brand bg-emerald-100 px-3 py-2 font-black text-brand shadow-[4px_4px_0_#0f766e]">
          Raspuns corect: {{ formatNumber(lastResult.numericAnswer) }}{{ lastResult.unit ? ` ${lastResult.unit}` : '' }}
        </div>
        <div
          v-for="player in participantPlayers"
          :key="`numeric-${player.id}`"
          class="answer-reveal flex items-center justify-between gap-3 border-2 px-3 py-2 font-black"
          :class="lastResult.winnerPlayerId === player.id ? 'border-brand bg-emerald-50 text-brand' : 'border-line bg-paper text-line/70'"
        >
          <span>{{ player.name }}</span>
          <span class="text-right">
            {{ formatNumber(answers[player.id]?.numericAnswer) }}{{ activeQuestion.unit && answers[player.id]?.numericAnswer !== null && answers[player.id]?.numericAnswer !== undefined ? ` ${activeQuestion.unit}` : '' }}
            <span class="block text-xs opacity-75">distanta {{ formatNumber(answers[player.id]?.distance) }}</span>
          </span>
        </div>
      </div>

      <p v-if="lastResult" class="mt-3 border border-line/50 bg-slate-100 p-2 text-xs font-bold leading-snug text-line/55">{{ lastResult.explanation }}</p>
      <p class="mt-3 border-2 border-line bg-paper p-2 text-center text-sm font-black uppercase tracking-[0.08em] text-line/70">
        Continua automat in {{ resultContinueSeconds }} secunde
      </p>
    </section>

    <section v-if="phase === 'finished'" class="modal-pop fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[min(720px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-auto border-4 border-line bg-white p-4 shadow-[8px_8px_0_#4d3d2a]">
      <p class="text-sm font-bold uppercase tracking-[0.16em] text-line/70">Final</p>
      <h2 class="mt-1 flex items-center gap-2 text-2xl font-black">
        <Trophy class="h-7 w-7 text-warn" />
        Castigator: {{ winner?.name }}
      </h2>
      <div class="mt-3 grid gap-2">
        <div v-for="player in players" :key="player.id" class="flex items-center justify-between border-2 border-line bg-paper p-2 font-bold">
          <span>{{ player.name }}</span>
          <span>{{ player.score }} puncte</span>
        </div>
      </div>
    </section>
  </main>
</template>
