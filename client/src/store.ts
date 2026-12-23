import {
  configureStore,
  createSlice,
  type PayloadAction,
  type ThunkAction,
  type UnknownAction,
} from '@reduxjs/toolkit'
import { useDispatch, useSelector } from 'react-redux'
import type { RoomState } from '../../shared/protocol.ts'
import type { GameState } from './engine.ts'
import type { GameSocket } from './socket.ts'
import { silentSound, type Sound } from './sound.ts'

export type Connection = 'connecting' | 'online' | 'offline'

const connection = createSlice({
  name: 'connection',
  initialState: 'offline' as Connection,
  reducers: {
    connectionChanged: (_, action: PayloadAction<Connection>) => action.payload,
  },
})

interface Room {
  state: RoomState | null
  error: string | null
  winner: string | null
}

const room = createSlice({
  name: 'room',
  initialState: { state: null, error: null, winner: null } as Room,
  reducers: {
    roomUpdated: (room, action: PayloadAction<RoomState>) => ({
      state: action.payload,
      error: null,
      winner: action.payload.status === 'over' ? room.winner : null,
    }),
    joinFailed: (_, action: PayloadAction<string>) => ({ state: null, error: action.payload, winner: null }),
    roomLeft: () => ({ state: null, error: null, winner: null }),
    gameOver: (room, action: PayloadAction<string | null>) => ({ ...room, winner: action.payload }),
  },
})

interface Game {
  state: GameState | null
  spectrums: Record<string, number[]>
}

const game = createSlice({
  name: 'game',
  initialState: { state: null, spectrums: {} } as Game,
  reducers: {
    gameStarted: (_, action: PayloadAction<GameState>) => ({ state: action.payload, spectrums: {} }),
    gameChanged: (game, action: PayloadAction<GameState>) => ({ ...game, state: action.payload }),
    spectrumChanged: (game, action: PayloadAction<{ player: string; heights: number[] }>) => ({
      ...game,
      spectrums: { ...game.spectrums, [action.payload.player]: action.payload.heights },
    }),
  },
  extraReducers: builder => {
    builder.addCase(roomLeft, () => ({ state: null, spectrums: {} }))
  },
})

export interface Burst {
  id: number
  row: number
  count: number
  wide: number
}

interface Effects {
  nextId: number
  bursts: Burst[]
}

const effects = createSlice({
  name: 'effects',
  initialState: { nextId: 0, bursts: [] } as Effects,
  reducers: {
    burstsAdded: (state, action: PayloadAction<Omit<Burst, 'id'>[]>) => ({
      nextId: state.nextId + action.payload.length,
      bursts: [...state.bursts, ...action.payload.map((burst, index) => ({ ...burst, id: state.nextId + index }))],
    }),
    burstsEnded: (state, action: PayloadAction<number[]>) => ({
      ...state,
      bursts: state.bursts.filter(burst => !action.payload.includes(burst.id)),
    }),
  },
  extraReducers: builder => {
    builder.addCase(roomLeft, state => ({ ...state, bursts: [] }))
  },
})

export const { connectionChanged } = connection.actions
export const { roomUpdated, joinFailed, roomLeft, gameOver } = room.actions
export const { gameStarted, gameChanged, spectrumChanged } = game.actions
export const { burstsAdded, burstsEnded } = effects.actions

const sound = createSlice({
  name: 'sound',
  initialState: { muted: false },
  reducers: {
    muteChanged: (_, action: PayloadAction<boolean>) => ({ muted: action.payload }),
  },
})

export const { muteChanged } = sound.actions

export const createStore = (socket: GameSocket, audio: Sound = silentSound) =>
  configureStore({
    reducer: {
      connection: connection.reducer,
      room: room.reducer,
      game: game.reducer,
      effects: effects.reducer,
      sound: sound.reducer,
    },
    preloadedState: { sound: { muted: audio.isMuted() } },
    middleware: getDefault => getDefault({ thunk: { extraArgument: { socket, sound: audio } } }),
  })

export type Store = ReturnType<typeof createStore>
export type RootState = ReturnType<Store['getState']>
export type AppDispatch = Store['dispatch']
export type AppThunk<Result = void> = ThunkAction<Result, RootState, { socket: GameSocket; sound: Sound }, UnknownAction>

export const useAppDispatch = useDispatch.withTypes<AppDispatch>()
export const useAppSelector = useSelector.withTypes<RootState>()
