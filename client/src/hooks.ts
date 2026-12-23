import { useEffect } from 'react'
import { play } from './actions.ts'
import { useAppDispatch, useAppSelector } from './store.ts'

export const TICK_MS = 800
const STAGE_TICK_MS = [TICK_MS, 600, 450]

export const tickMs = (stage: number): number => STAGE_TICK_MS[stage] ?? TICK_MS

type Key = 'left' | 'right' | 'rotate' | 'down' | 'hard' | 'hold'

const KEYS: Readonly<Record<string, Key>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'rotate',
  ArrowDown: 'down',
  ' ': 'hard',
  c: 'hold',
}

export const useKeys = (): void => {
  const dispatch = useAppDispatch()
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const type = KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key]
      if (type === undefined || event.ctrlKey || event.metaKey || event.altKey) return
      event.preventDefault()
      if (event.repeat && (type === 'hard' || type === 'rotate' || type === 'hold')) return
      dispatch(play({ type }))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dispatch])
}

export const useGravity = (): void => {
  const dispatch = useAppDispatch()
  const stage = useAppSelector(state => state.game.state?.stage ?? 0)
  useEffect(() => {
    const id = setInterval(() => dispatch(play({ type: 'tick' })), tickMs(stage))
    return () => clearInterval(id)
  }, [dispatch, stage])
}
