import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  MAX_CUTOFF_HZ,
  MIN_CUTOFF_HZ,
  MUTE_KEY,
  SUBDIVISION,
  TRACKS,
  ZONE_CUTOFF_HZ,
  createSound,
  beatPhase,
  cutoff,
  nextEighths,
  nextTrack,
  recipe,
  untilGrid,
  type EffectKind,
  type SoundEnv,
} from './sound.ts'

const settle = () => new Promise(done => setTimeout(done, 0))

const setup = (options: { stored?: string; blocked?: boolean } = {}) => {
  const state = {
    blocked: options.blocked ?? false,
    plays: [] as string[],
    pauses: 0,
    resumed: 0,
    gains: [] as [number, number][],
    cutoffs: [] as [number, number, number][],
    voices: [] as { kind: string; start: number; stop: number }[],
    css: new Map<string, string>(),
    position: 0,
    store: new Map<string, string>(options.stored === undefined ? [] : [[MUTE_KEY, options.stored]]),
    listening: new Set<string>(),
  }
  let ended = () => {}
  const audio = {
    src: '',
    get currentTime() {
      return state.position
    },
    play: async () => {
      if (state.blocked) throw new Error('blocked')
      state.plays.push(audio.src)
    },
    pause: () => void state.pauses++,
    addEventListener: (_type: 'ended', listener: () => void) => void (ended = listener),
  }
  const param = () => ({
    value: 0,
    setTargetAtTime: () => undefined,
    setValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
  })
  const master = {
    gain: { ...param(), value: -1, setTargetAtTime: (value: number, at: number) => void state.gains.push([value, at]) },
    connect: () => undefined,
  }
  const filter = {
    type: '',
    frequency: {
      ...param(),
      value: -1,
      setTargetAtTime: (value: number, at: number, constant: number) => void state.cutoffs.push([value, at, constant]),
    },
    connect: () => undefined,
  }
  let gains = 0
  let filters = 0
  const source = (kind: string) => {
    const record = { kind, start: -1, stop: -1 }
    return {
      type: '',
      buffer: null,
      loop: false,
      frequency: param(),
      connect: () => undefined,
      start: (at: number) => {
        record.start = at
        state.voices.push(record)
      },
      stop: (at: number) => void (record.stop = at),
    }
  }
  const context = {
    currentTime: 3,
    destination: {},
    resume: async () => void state.resumed++,
    createMediaElementSource: () => ({ connect: () => undefined }),
    sampleRate: 8,
    createGain: () => (gains++ === 0 ? master : { gain: param(), connect: () => undefined }),
    createBiquadFilter: () => (filters++ === 0 ? filter : { type: '', frequency: param(), connect: () => undefined }),
    createOscillator: () => source('sine'),
    createBuffer: () => ({ getChannelData: () => new Float32Array(8) }),
    createBufferSource: () => source('noise'),
  }
  const env = {
    createAudio: () => audio,
    createContext: () => context,
    storage: {
      getItem: (key: string) => state.store.get(key) ?? null,
      setItem: (key: string, value: string) => void state.store.set(key, value),
    },
    root: {
      setProperty: (name: string, value: string) => void state.css.set(name, value),
      removeProperty: (name: string) => void state.css.delete(name),
    },
    events: {
      addEventListener: (type: string) => void state.listening.add(type),
      removeEventListener: (type: string) => void state.listening.delete(type),
    },
  } as unknown as SoundEnv
  return { state, master, filter, sound: createSound(env), ended: () => ended(), fire: () => [...state.listening][0] }
}

describe('nextTrack', () => {
  test('goes through the list and wraps', () => {
    expect([0, 1, 2].map(nextTrack)).toEqual([1, 2, 0])
    expect(TRACKS.every(track => track.src.startsWith('/music/') && track.bpm > 0)).toBe(true)
  })
})

describe('music playlist', () => {
  test('start plays the first track and wakes the audio context, once', async () => {
    const { sound, state } = setup()
    sound.start()
    sound.start()
    await settle()
    expect(state.plays).toEqual([TRACKS[0]?.src])
    expect(state.resumed).toBe(1)
  })

  test('the next track starts when one ends, and the list wraps', async () => {
    const { sound, state, ended } = setup()
    sound.start()
    await settle()
    for (let i = 0; i < TRACKS.length; i++) {
      ended()
      await settle()
    }
    expect(state.plays).toEqual([...TRACKS.map(track => track.src), TRACKS[0]?.src])
  })

  test('stop pauses, and the next round starts with the next track', async () => {
    const { sound, state } = setup()
    sound.start()
    await settle()
    sound.stop()
    expect(state.pauses).toBe(1)
    sound.start()
    await settle()
    expect(state.plays).toEqual([TRACKS[0]?.src, TRACKS[1]?.src])
  })

  test('stop does nothing when nothing plays', () => {
    const { sound, state } = setup()
    sound.stop()
    expect(state.pauses).toBe(0)
  })

  test('a track that ends after stop does not start the next one', async () => {
    const { sound, state, ended } = setup()
    sound.start()
    await settle()
    sound.stop()
    ended()
    await settle()
    expect(state.plays).toHaveLength(1)
  })
})

describe('blocked autoplay', () => {
  test('waits for a key press or a click, then plays', async () => {
    const { sound, state } = setup({ blocked: true })
    sound.start()
    await settle()
    expect([...state.listening].sort()).toEqual(['keydown', 'pointerdown'])
    state.blocked = false
    state.listening.clear()
    sound.stop()
    sound.start()
    await settle()
    expect(state.plays).toEqual([TRACKS[1]?.src])
  })

  test('stop drops the wait', async () => {
    const { sound, state } = setup({ blocked: true })
    sound.start()
    await settle()
    sound.stop()
    expect(state.listening.size).toBe(0)
  })
})

describe('mute', () => {
  test('starts off, and is remembered', () => {
    const { sound, state } = setup()
    expect(sound.isMuted()).toBe(false)
    sound.setMuted(true)
    expect(state.store.get(MUTE_KEY)).toBe('1')
    expect(sound.isMuted()).toBe(true)
  })

  test('reads the saved choice, and starts silent', async () => {
    const { sound, master } = setup({ stored: '1' })
    expect(sound.isMuted()).toBe(true)
    sound.start()
    await settle()
    expect(master.gain.value).toBe(0)
  })

  test('fades the sound out and in once the audio is running', async () => {
    const { sound, state } = setup()
    sound.start()
    await settle()
    sound.setMuted(true)
    sound.setMuted(false)
    expect(state.gains).toEqual([[0, 3], [1, 3]])
    expect(state.store.get(MUTE_KEY)).toBe('0')
  })
})

describe('cutoff', () => {
  test('goes from dull when the field is empty to open when it is full', () => {
    expect(cutoff(0)).toBe(MIN_CUTOFF_HZ)
    expect(cutoff(20)).toBeCloseTo(MAX_CUTOFF_HZ, 5)
    expect(cutoff(10)).toBeCloseTo(Math.sqrt(MIN_CUTOFF_HZ * MAX_CUTOFF_HZ), 5)
  })

  test('rises with every row, and stays inside the range for odd values', () => {
    for (let rows = 1; rows <= 20; rows++) expect(cutoff(rows)).toBeGreaterThan(cutoff(rows - 1))
    expect([cutoff(-3), cutoff(99)]).toEqual([MIN_CUTOFF_HZ, MAX_CUTOFF_HZ])
  })
})

describe('music filter', () => {
  test('is a low pass, dull for an empty field', async () => {
    const { sound, filter } = setup()
    sound.start()
    await settle()
    expect([filter.type, filter.frequency.value]).toEqual(['lowpass', MIN_CUTOFF_HZ])
  })

  test('opens slowly as the stack grows, and only when the height changes', async () => {
    const { sound, state } = setup()
    sound.start()
    await settle()
    sound.height(0)
    sound.height(8)
    sound.height(8)
    sound.height(9)
    expect(state.cutoffs).toEqual([[cutoff(8), 3, 0.3], [cutoff(9), 3, 0.3]])
  })

  test('a height set before the music starts is the first cutoff', async () => {
    const { sound, filter, state } = setup()
    sound.height(12)
    expect(state.cutoffs).toEqual([])
    sound.start()
    await settle()
    expect(filter.frequency.value).toBe(cutoff(12))
  })
})

describe('untilGrid', () => {
  const step = 60 / 120 / SUBDIVISION

  test('waits for the next sixteenth of a beat', () => {
    expect(untilGrid(0.1, 120)).toBeCloseTo(step - 0.1 % step, 9)
    expect(untilGrid(0.2, 120)).toBeCloseTo(0.05, 9)
  })

  test('plays at once when a grid point has just passed', () => {
    expect(untilGrid(0.126, 120)).toBe(0)
    expect(untilGrid(0, 120)).toBe(0)
  })

  test('never waits longer than a step, and plays at once for a bad position', () => {
    for (const position of [0.03, 0.11, 7.77]) expect(untilGrid(position, 138)).toBeLessThanOrEqual(60 / 138 / SUBDIVISION)
    expect([untilGrid(-1, 120), untilGrid(Number.NaN, 120)]).toEqual([0, 0])
  })
})

describe('recipe', () => {
  const kinds: EffectKind[] = ['move', 'rotate', 'lock', 'clear', 'lost', 'zoneStart', 'zoneEnd', 'kick', 'hat']

  test.each(kinds)('%s is a short, quiet or loud enough sound', kind => {
    const voices = recipe(kind, 2)
    expect(voices.length).toBeGreaterThan(0)
    for (const voice of voices) {
      expect(voice.seconds).toBeGreaterThan(0)
      expect(voice.seconds).toBeLessThanOrEqual(1)
      expect(voice.volume).toBeGreaterThan(0)
      expect(voice.volume).toBeLessThanOrEqual(0.5)
      expect(voice.from).toBeGreaterThan(0)
      expect(voice.to).toBeGreaterThan(0)
    }
  })

  test('a bigger clear lasts longer and is louder', () => {
    const [, one] = recipe('clear', 1)
    const [, four] = recipe('clear', 4)
    expect(four?.seconds).toBeGreaterThan(one?.seconds ?? 0)
    expect(four?.volume).toBeGreaterThan(one?.volume ?? 0)
  })
})

describe('effects', () => {
  const playing = async (position = 0.1) => {
    const made = setup()
    made.state.position = position
    made.sound.start()
    await settle()
    return made
  }

  test('lock and clear wait for the beat of the current track', async () => {
    const { sound, state } = await playing(0.1)
    const wait = untilGrid(0.1, TRACKS[0]?.bpm ?? 0)
    sound.effect('lock')
    expect(state.voices.map(voice => voice.kind)).toEqual(['sine', 'noise'])
    for (const voice of state.voices) expect(voice.start).toBeCloseTo(3 + wait, 9)
    state.voices.length = 0
    sound.effect('clear', 3)
    expect(state.voices).toHaveLength(2)
    expect(state.voices[0]?.start).toBeCloseTo(3 + wait, 9)
  })

  test('move and rotate play at once, and every voice stops after it starts', async () => {
    const { sound, state } = await playing(0.1)
    sound.effect('move')
    sound.effect('rotate')
    expect(state.voices.map(voice => voice.start)).toEqual([3, 3])
    expect(state.voices.every(voice => voice.stop > voice.start)).toBe(true)
  })

  test('the beat follows the track that plays now', async () => {
    const { sound, state, ended } = await playing(0.1)
    ended()
    await settle()
    sound.effect('lock')
    expect(state.voices[0]?.start).toBeCloseTo(3 + untilGrid(0.1, TRACKS[1]?.bpm ?? 0), 9)
  })

  test('makes no sound before the music started, or when muted', async () => {
    const early = setup()
    early.sound.effect('lock')
    expect(early.state.voices).toEqual([])
    const { sound, state } = await playing()
    sound.setMuted(true)
    sound.effect('lock')
    expect(state.voices).toEqual([])
  })
})

describe('nextEighths', () => {
  test('lists the eighth notes inside the window, after the last one played', () => {
    expect(nextEighths(0.1, 0.5, 120, -1)).toEqual([1, 2])
    expect(nextEighths(0.1, 0.5, 120, 1)).toEqual([2])
    expect(nextEighths(0.1, 0.5, 120, 2)).toEqual([])
  })

  test('is empty when the window holds no note', () => {
    expect(nextEighths(0.13, 0.2, 120, -1)).toEqual([])
  })
})

describe('music in the Zone', () => {
  test('is muffled while the Zone lasts, then opens to the stack height', async () => {
    const { sound, state } = setup()
    sound.start()
    await settle()
    sound.height(10)
    sound.zone(true)
    sound.zone(true)
    sound.height(15)
    sound.zone(false)
    expect(state.cutoffs).toEqual([[cutoff(10), 3, 0.3], [ZONE_CUTOFF_HZ, 3, 0.15], [cutoff(15), 3, 0.3]])
  })

  test('a Zone that starts before the music is the first cutoff', async () => {
    const { sound, filter } = setup()
    sound.zone(true)
    sound.start()
    await settle()
    expect(filter.frequency.value).toBe(ZONE_CUTOFF_HZ)
  })

  test('the release waits for the beat, like a lock', async () => {
    const made = setup()
    made.state.position = 0.1
    made.sound.start()
    await settle()
    made.sound.effect('zoneEnd')
    expect(made.state.voices[0]?.start).toBeCloseTo(3 + untilGrid(0.1, TRACKS[0]?.bpm ?? 0), 9)
  })
})

describe('beat of a stage', () => {
  afterEach(() => void vi.useRealTimers())

  const running = async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const made = setup()
    made.sound.start()
    await settle()
    return made
  }

  const eighth = 30 / (TRACKS[0]?.bpm ?? 1)

  test('stage 0 has no beat and no timer', async () => {
    const { state } = await running()
    state.position = 0.4
    vi.advanceTimersByTime(500)
    expect(state.voices).toEqual([])
    expect(vi.getTimerCount()).toBe(0)
  })

  test('stage 1 plays a kick on the beat, once, and no hat', async () => {
    const { sound, state } = await running()
    sound.stage(1)
    state.position = 0.4
    vi.advanceTimersByTime(50)
    vi.advanceTimersByTime(50)
    expect(state.voices.map(voice => voice.kind)).toEqual(['sine'])
    expect(state.voices[0]?.start).toBeCloseTo(3 + 2 * eighth - 0.4, 9)
  })

  test('stage 2 adds a hat on the off beat', async () => {
    const { sound, state } = await running()
    sound.stage(2)
    state.position = 0.1
    vi.advanceTimersByTime(50)
    expect(state.voices.map(voice => voice.kind)).toEqual(['noise'])
    expect(state.voices[0]?.start).toBeCloseTo(3 + eighth - 0.1, 9)
  })

  test('going back in the track plays the notes again', async () => {
    const { sound, state } = await running()
    sound.stage(1)
    state.position = 0.4
    vi.advanceTimersByTime(50)
    state.position = 0
    vi.advanceTimersByTime(50)
    expect(state.voices).toHaveLength(2)
  })

  test('stop and a return to stage 0 end the timer', async () => {
    const { sound } = await running()
    sound.stage(1)
    expect(vi.getTimerCount()).toBe(1)
    sound.stage(0)
    expect(vi.getTimerCount()).toBe(0)
    sound.stage(1)
    sound.stop()
    expect(vi.getTimerCount()).toBe(0)
  })

  test('muted, it plays nothing', async () => {
    const { sound, state } = await running()
    sound.stage(1)
    sound.setMuted(true)
    state.position = 0.4
    vi.advanceTimersByTime(50)
    expect(state.voices).toEqual([])
  })
})

describe('beatPhase', () => {
  test('is how far we are into the current beat', () => {
    expect(beatPhase(0.1, 120)).toBeCloseTo(0.1, 9)
    expect(beatPhase(0.6, 120)).toBeCloseTo(0.1, 9)
    expect(beatPhase(60, 120)).toBeCloseTo(0, 9)
  })

  test('is 0 for a bad position', () => {
    expect([beatPhase(0, 120), beatPhase(-2, 120), beatPhase(Number.NaN, 120)]).toEqual([0, 0, 0])
  })
})

describe('beat for the particles', () => {
  test('the page gets the beat length and where we are in the beat', async () => {
    const made = setup()
    made.state.position = 0.1
    made.sound.start()
    await settle()
    expect(made.state.css.get('--beat-s')).toBe(`${60 / (TRACKS[0]?.bpm ?? 1)}s`)
    expect(made.state.css.get('--beat-delay')).toBe(`${-beatPhase(0.1, TRACKS[0]?.bpm ?? 1)}s`)
  })

  test('the next track brings its own beat', async () => {
    const { sound, state, ended } = setup()
    sound.start()
    await settle()
    ended()
    await settle()
    expect(state.css.get('--beat-s')).toBe(`${60 / (TRACKS[1]?.bpm ?? 1)}s`)
  })

  test('stop takes the beat away, and blocked music never sets it', async () => {
    const blocked = setup({ blocked: true })
    blocked.sound.start()
    await settle()
    expect(blocked.state.css.size).toBe(0)
    const { sound, state } = setup()
    sound.start()
    await settle()
    sound.stop()
    expect(state.css.size).toBe(0)
  })
})
