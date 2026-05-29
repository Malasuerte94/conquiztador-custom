import { ref } from 'vue'

type CueName = 'game-start' | 'war-start' | 'attack-select' | 'question' | 'correct' | 'wrong' | 'conquer'

const mutedStorageKey = 'conquizitdor.audioMuted'
const volumeStorageKey = 'conquizitdor.audioVolume'

let context: AudioContext | null = null
let gestureEventsBound = false

const muted = ref(localStorage.getItem(mutedStorageKey) === 'true')
const volume = ref(Number(localStorage.getItem(volumeStorageKey) ?? '0.38'))
const unlocked = ref(false)

function getContext() {
  if (!context) {
    context = new AudioContext()
  }

  return context
}

async function unlock() {
  try {
    const audioContext = getContext()
    if (audioContext.state !== 'running') {
      await audioContext.resume()
    }
    unlocked.value = true
  } catch {
    unlocked.value = false
  }
}

function bindGestureUnlock() {
  if (gestureEventsBound) return
  gestureEventsBound = true

  const onGesture = () => {
    void unlock()
    window.removeEventListener('pointerdown', onGesture)
    window.removeEventListener('keydown', onGesture)
  }

  window.addEventListener('pointerdown', onGesture, { passive: true })
  window.addEventListener('keydown', onGesture)
}

function toggleMuted() {
  muted.value = !muted.value
  localStorage.setItem(mutedStorageKey, String(muted.value))
  if (!muted.value) void unlock()
}

function setVolume(nextVolume: number) {
  volume.value = Math.min(1, Math.max(0, nextVolume))
  localStorage.setItem(volumeStorageKey, String(volume.value))
}

function envelopeGain(audioContext: AudioContext, startTime: number, duration: number, peak = 0.16) {
  const gain = audioContext.createGain()
  const scaledPeak = peak * volume.value
  gain.gain.setValueAtTime(0.0001, startTime)
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, scaledPeak), startTime + 0.018)
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)
  gain.connect(audioContext.destination)
  return gain
}

function playTone(frequency: number, startOffset: number, duration: number, type: OscillatorType = 'sine', peak = 0.15) {
  const audioContext = getContext()
  const startTime = audioContext.currentTime + startOffset
  const oscillator = audioContext.createOscillator()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(frequency, startTime)
  oscillator.connect(envelopeGain(audioContext, startTime, duration, peak))
  oscillator.start(startTime)
  oscillator.stop(startTime + duration + 0.03)
}

function playSweep(from: number, to: number, startOffset: number, duration: number, type: OscillatorType = 'sawtooth', peak = 0.11) {
  const audioContext = getContext()
  const startTime = audioContext.currentTime + startOffset
  const oscillator = audioContext.createOscillator()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(from, startTime)
  oscillator.frequency.exponentialRampToValueAtTime(to, startTime + duration)
  oscillator.connect(envelopeGain(audioContext, startTime, duration, peak))
  oscillator.start(startTime)
  oscillator.stop(startTime + duration + 0.03)
}

function playNoise(startOffset: number, duration: number, peak = 0.08) {
  const audioContext = getContext()
  const startTime = audioContext.currentTime + startOffset
  const bufferSize = Math.max(1, Math.floor(audioContext.sampleRate * duration))
  const buffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate)
  const data = buffer.getChannelData(0)

  for (let index = 0; index < bufferSize; index += 1) {
    data[index] = (Math.random() * 2 - 1) * (1 - index / bufferSize)
  }

  const source = audioContext.createBufferSource()
  const filter = audioContext.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(900, startTime)
  filter.Q.setValueAtTime(0.8, startTime)
  source.buffer = buffer
  source.connect(filter)
  filter.connect(envelopeGain(audioContext, startTime, duration, peak))
  source.start(startTime)
}

function playCue(cue: CueName) {
  if (muted.value) return
  void unlock()
  if (!context) return

  switch (cue) {
    case 'game-start':
      playTone(392, 0, 0.12, 'triangle', 0.15)
      playTone(523.25, 0.11, 0.13, 'triangle', 0.16)
      playTone(659.25, 0.23, 0.18, 'triangle', 0.17)
      break
    case 'war-start':
      playTone(146.83, 0, 0.18, 'sawtooth', 0.1)
      playTone(220, 0.12, 0.2, 'sawtooth', 0.11)
      playTone(293.66, 0.25, 0.24, 'sawtooth', 0.12)
      break
    case 'attack-select':
      playSweep(220, 82.41, 0, 0.24, 'sawtooth', 0.12)
      playNoise(0.02, 0.16, 0.06)
      break
    case 'question':
      playTone(880, 0, 0.09, 'sine', 0.11)
      playTone(1174.66, 0.09, 0.16, 'sine', 0.12)
      break
    case 'correct':
      playTone(523.25, 0, 0.1, 'triangle', 0.13)
      playTone(659.25, 0.09, 0.1, 'triangle', 0.14)
      playTone(783.99, 0.18, 0.18, 'triangle', 0.15)
      break
    case 'wrong':
      playSweep(196, 130.81, 0, 0.24, 'square', 0.08)
      break
    case 'conquer':
      playTone(329.63, 0, 0.12, 'triangle', 0.13)
      playTone(493.88, 0.1, 0.14, 'triangle', 0.14)
      playTone(659.25, 0.23, 0.22, 'triangle', 0.16)
      playNoise(0.09, 0.18, 0.045)
      break
  }
}

export function useGameAudio() {
  return {
    muted,
    volume,
    unlocked,
    bindGestureUnlock,
    playCue,
    setVolume,
    toggleMuted,
    unlock
  }
}
