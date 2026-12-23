import { describe, expect, test } from 'vitest'
import { MUTE_KEY, TRACKS, createSound, nextTrack, type SoundEnv } from './sound.ts'

const settle = () => new Promise(done => setTimeout(done, 0))

const setup = (options: { stored?: string; blocked?: boolean } = {}) => {
  const state = {
    blocked: options.blocked ?? false,
    plays: [] as string[],
    pauses: 0,
    resumed: 0,
    gains: [] as [number, number][],
    store: new Map<string, string>(options.stored === undefined ? [] : [[MUTE_KEY, options.stored]]),
    listening: new Set<string>(),
  }
  let ended = () => {}
  const audio = {
    src: '',
    play: async () => {
      if (state.blocked) throw new Error('blocked')
      state.plays.push(audio.src)
    },
    pause: () => void state.pauses++,
    addEventListener: (_type: 'ended', listener: () => void) => void (ended = listener),
  }
  const master = {
    gain: { value: -1, setTargetAtTime: (value: number, at: number) => void state.gains.push([value, at]) },
    connect: () => undefined,
  }
  const context = {
    currentTime: 3,
    destination: {},
    resume: async () => void state.resumed++,
    createMediaElementSource: () => ({ connect: () => undefined }),
    createGain: () => master,
  }
  const env = {
    createAudio: () => audio,
    createContext: () => context,
    storage: {
      getItem: (key: string) => state.store.get(key) ?? null,
      setItem: (key: string, value: string) => void state.store.set(key, value),
    },
    events: {
      addEventListener: (type: string) => void state.listening.add(type),
      removeEventListener: (type: string) => void state.listening.delete(type),
    },
  } as unknown as SoundEnv
  return { state, master, sound: createSound(env), ended: () => ended(), fire: () => [...state.listening][0] }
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
