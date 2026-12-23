import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit'

export type Connection = 'connecting' | 'online' | 'offline'

const connection = createSlice({
  name: 'connection',
  initialState: 'connecting' as Connection,
  reducers: {
    connectionChanged: (_, action: PayloadAction<Connection>) => action.payload,
  },
})

export const { connectionChanged } = connection.actions

export const createStore = () => configureStore({ reducer: { connection: connection.reducer } })

export type Store = ReturnType<typeof createStore>
export type RootState = ReturnType<Store['getState']>
