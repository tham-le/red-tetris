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

export type EffectKind = 'move' | 'rotate' | 'lock' | 'clear' | 'lost'

export interface Voice {
  readonly noise: boolean
  readonly from: number
  readonly to: number
  readonly seconds: number
  readonly volume: number
}

const on = (frequency: number, to: number, seconds: number, volume: number): Voice => ({ noise: false, from: frequency, to, seconds, volume })
const hiss = (from: number, to: number, seconds: number, volume: number): Voice => ({ noise: true, from, to, seconds, volume })

export const recipe = (kind: EffectKind, lines = 0): Voice[] => {
  switch (kind) {
    case 'move':
      return [on(1200, 900, 0.03, 0.06)]
    case 'rotate':
      return [on(1600, 1100, 0.045, 0.08)]
    case 'lock':
      return [on(120, 40, 0.2, 0.5), hiss(800, 200, 0.06, 0.15)]
    case 'clear':
      return [on(120, 40, 0.2, 0.5), hiss(400, 6000, 0.3 + 0.08 * lines, 0.25 + 0.08 * lines)]
    case 'lost':
      return [on(220, 30, 1, 0.4), hiss(3000, 100, 1, 0.2)]
  }
}

const QUANTIZED: ReadonlySet<EffectKind> = new Set(['lock', 'clear'])
export const SUBDIVISION = 4
const GRID_SLACK_S = 0.02

export const untilGrid = (position: number, bpm: number): number => {
  if (!Number.isFinite(position) || position < 0) return 0
  const step = 60 / bpm / SUBDIVISION
  const past = position % step
  return past < GRID_SLACK_S ? 0 : step - past
}

export interface Sound {
  start(): void
  stop(): void
  height(rows: number): void
  effect(kind: EffectKind, lines?: number): void
  setMuted(muted: boolean): void
  isMuted(): boolean
}

export const silentSound: Sound = {
  start: () => undefined,
  stop: () => undefined,
  height: () => undefined,
  effect: () => undefined,
  setMuted: () => undefined,
  isMuted: () => false,
}

interface ParamLike {
  value: number
  setTargetAtTime(value: number, at: number, timeConstant: number): unknown
  setValueAtTime(value: number, at: number): unknown
  exponentialRampToValueAtTime(value: number, at: number): unknown
}

interface SourceLike extends NodeLike {
  start(at: number): void
  stop(at: number): void
}

interface OscillatorLike extends SourceLike {
  type: string
  frequency: ParamLike
}

interface NoiseLike extends SourceLike {
  buffer: unknown
  loop: boolean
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
  readonly currentTime: number
  play(): Promise<void>
  pause(): void
  addEventListener(type: 'ended', listener: () => void): void
}

export interface ContextLike {
  readonly currentTime: number
  readonly destination: unknown
  readonly sampleRate: number
  resume(): Promise<void>
  createMediaElementSource(audio: AudioLike): NodeLike
  createGain(): GainLike
  createBiquadFilter(): FilterLike
  createOscillator(): OscillatorLike
  createBuffer(channels: number, length: number, sampleRate: number): { getChannelData(channel: number): Float32Array }
  createBufferSource(): NoiseLike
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
  let noise: unknown = null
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

  const noiseBuffer = (context: ContextLike) => {
    if (noise !== null) return noise
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate)
    const samples = buffer.getChannelData(0)
    for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1
    noise = buffer
    return noise
  }

  const voice = (context: ContextLike, master: GainLike, { noise: isNoise, from, to, seconds, volume }: Voice, at: number) => {
    const gain = context.createGain()
    gain.gain.setValueAtTime(volume, at)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
    gain.connect(master)
    const end = at + seconds
    if (isNoise) {
      const source = context.createBufferSource()
      source.buffer = noiseBuffer(context)
      source.loop = true
      const band = context.createBiquadFilter()
      band.type = 'bandpass'
      band.frequency.setValueAtTime(from, at)
      band.frequency.exponentialRampToValueAtTime(to, end)
      source.connect(band)
      band.connect(gain)
      source.start(at)
      source.stop(end)
    } else {
      const oscillator = context.createOscillator()
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(from, at)
      oscillator.frequency.exponentialRampToValueAtTime(to, end)
      oscillator.connect(gain)
      oscillator.start(at)
      oscillator.stop(end)
    }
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
    effect(kind, lines = 0) {
      if (parts === null || muted) return
      const { audio, context, master } = parts
      const wait = QUANTIZED.has(kind) ? untilGrid(audio.currentTime, TRACKS[index]?.bpm ?? 100) : 0
      for (const sound of recipe(kind, lines)) voice(context, master, sound, context.currentTime + wait)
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
