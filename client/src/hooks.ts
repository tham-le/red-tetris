import { useEffect } from 'react'
import { play } from './actions.ts'
import { useAppDispatch } from './store.ts'

export const TICK_MS = 800

type Key = 'left' | 'right' | 'rotate' | 'down' | 'hard'

const KEYS: Readonly<Record<string, Key>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'rotate',
  ArrowDown: 'down',
  ' ': 'hard',
}

export const useKeys = (): void => {
  const dispatch = useAppDispatch()
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const type = KEYS[event.key]
      if (type === undefined || event.ctrlKey || event.metaKey || event.altKey) return
      event.preventDefault()
      if (event.repeat && (type === 'hard' || type === 'rotate')) return
      dispatch(play({ type }))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dispatch])
}

export const useGravity = (): void => {
  const dispatch = useAppDispatch()
  useEffect(() => {
    const id = setInterval(() => dispatch(play({ type: 'tick' })), TICK_MS)
    return () => clearInterval(id)
  }, [dispatch])
}
