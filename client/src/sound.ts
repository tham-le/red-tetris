import { HEIGHT } from '../../shared/board.ts'

export interface Track {
  readonly src: string
  readonly bpm: number
}

export const TRACKS: readonly Track[] = [
  { src: '/music/puzzle-1.mp3', bpm: 138 },
  { src: '/music/puzzle-2.mp3', bpm: 95 },
  { src: '/music/puzzle-3.mp3', bpm: 100 },
]

export const MUTE_KEY = 'red-tetris-muted'

export const nextTrack = (index: number): number => (index + 1) % TRACKS.length

export const MIN_CUTOFF_HZ = 2000
export const MAX_CUTOFF_HZ = 20000

export const cutoff = (rows: number): number =>
  MIN_CUTOFF_HZ * (MAX_CUTOFF_HZ / MIN_CUTOFF_HZ) ** (Math.min(Math.max(rows, 0), HEIGHT) / HEIGHT)

export interface Sound {
  start(): void
  stop(): void
  height(rows: number): void
  setMuted(muted: boolean): void
  isMuted(): boolean
}

export const silentSound: Sound = {
  start: () => undefined,
  stop: () => undefined,
  height: () => undefined,
  setMuted: () => undefined,
  isMuted: () => false,
}

interface ParamLike {
  value: number
  setTargetAtTime(value: number, at: number, timeConstant: number): unknown
}

interface NodeLike {
  connect(to: unknown): unknown
}

interface GainLike extends NodeLike {
  gain: ParamLike
}

interface FilterLike extends NodeLike {
  type: string
  frequency: ParamLike
}

export interface AudioLike {
  src: string
  play(): Promise<void>
  pause(): void
  addEventListener(type: 'ended', listener: () => void): void
}

export interface ContextLike {
  readonly currentTime: number
  readonly destination: unknown
  resume(): Promise<void>
  createMediaElementSource(audio: AudioLike): NodeLike
  createGain(): GainLike
  createBiquadFilter(): FilterLike
}

export interface SoundEnv {
  createAudio(): AudioLike
  createContext(): ContextLike
  storage: Pick<Storage, 'getItem' | 'setItem'>
  events: Pick<Window, 'addEventListener' | 'removeEventListener'>
}

const GESTURES = ['keydown', 'pointerdown'] as const
const FADE_S = 0.05
const FILTER_S = 0.3

export const createSound = (env: SoundEnv): Sound => {
  let muted = env.storage.getItem(MUTE_KEY) === '1'
  let wanted = false
  let index = 0
  let rows = 0
  let parts: { audio: AudioLike; context: ContextLike; master: GainLike; filter: FilterLike } | null = null

  const setup = () => {
    if (parts !== null) return parts
    const audio = env.createAudio()
    const context = env.createContext()
    const master = context.createGain()
    master.gain.value = muted ? 0 : 1
    const filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = cutoff(rows)
    context.createMediaElementSource(audio).connect(filter)
    filter.connect(master)
    master.connect(context.destination)
    audio.addEventListener('ended', () => {
      index = nextTrack(index)
      void begin()
    })
    parts = { audio, context, master, filter }
    return parts
  }

  const retry = () => {
    for (const gesture of GESTURES) env.events.removeEventListener(gesture, retry)
    void begin()
  }

  const begin = async (): Promise<void> => {
    if (!wanted) return
    const { audio, context } = setup()
    audio.src = TRACKS[index]?.src ?? ''
    try {
      await Promise.all([context.resume(), audio.play()])
    } catch {
      for (const gesture of GESTURES) env.events.addEventListener(gesture, retry)
    }
  }

  return {
    start() {
      if (wanted) return
      wanted = true
      void begin()
    },
    stop() {
      if (!wanted) return
      wanted = false
      for (const gesture of GESTURES) env.events.removeEventListener(gesture, retry)
      parts?.audio.pause()
      index = nextTrack(index)
    },
    height(value) {
      if (value === rows) return
      rows = value
      if (parts !== null) parts.filter.frequency.setTargetAtTime(cutoff(rows), parts.context.currentTime, FILTER_S)
    },
    setMuted(value) {
      muted = value
      env.storage.setItem(MUTE_KEY, value ? '1' : '0')
      if (parts !== null) parts.master.gain.setTargetAtTime(value ? 0 : 1, parts.context.currentTime, FADE_S)
    },
    isMuted: () => muted,
  }
}
