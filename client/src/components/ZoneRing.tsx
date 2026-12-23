import type { CSSProperties } from 'react'
import { ZONE_MS } from '../engine.ts'
import { useAppSelector } from '../store.ts'

export const ZoneRing = () => {
  const game = useAppSelector(state => state.game.state)
  if (game === null || game.mode !== 'zone') return null
  const active = game.zoneLeft > 0
  const full = game.meter >= 1
  const progress = active ? game.zoneLeft / ZONE_MS : game.meter
  const label = active ? String(Math.ceil(game.zoneLeft / 1000)) : full ? 'MAX' : 'ZONE'
  return (
    <div
      className={active || full ? 'ring max' : 'ring'}
      role="meter"
      aria-label="Zone meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      style={{ '--p': progress } as CSSProperties}
    >
      {label}
    </div>
  )
}
