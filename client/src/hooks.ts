import { useEffect } from 'react'
import { play } from './actions.ts'
import { useAppDispatch, useAppSelector } from './store.ts'

export const TICK_MS = 800
const STAGE_TICK_MS = [TICK_MS, 600, 450]

export const tickMs = (stage: number): number => STAGE_TICK_MS[stage] ?? TICK_MS

type Key = 'left' | 'right' | 'rotate' | 'down' | 'hard' | 'hold' | 'zone'

const KEYS: Readonly<Record<string, Key>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'rotate',
  ArrowDown: 'down',
  ' ': 'hard',
  c: 'hold',
  z: 'zone',
}

export const useKeys = (): void => {
  const dispatch = useAppDispatch()
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const type = KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key]
      if (type === undefined || event.ctrlKey || event.metaKey || event.altKey) return
      event.preventDefault()
      if (event.repeat && (type === 'hard' || type === 'rotate' || type === 'hold' || type === 'zone')) return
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

export const ZONE_STEP_MS = 100

export const useZoneTimer = (): void => {
  const dispatch = useAppDispatch()
  const active = useAppSelector(state => (state.game.state?.zoneLeft ?? 0) > 0)
  useEffect(() => {
    if (!active) return
    let last = Date.now()
    const id = setInterval(() => {
      const now = Date.now()
      dispatch(play({ type: 'time', dt: now - last }))
      last = now
    }, ZONE_STEP_MS)
    return () => clearInterval(id)
  }, [dispatch, active])
}
