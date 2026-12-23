import { useMemo } from 'react'
import { burstLayers, seeded } from '../particles.ts'
import { useAppSelector, type Burst } from '../store.ts'

const BurstView = ({ id, row, count, wide }: Burst) => {
  const layers = useMemo(() => burstLayers(seeded(id), count, wide), [id, count, wide])
  return (
    <div className="burst" aria-hidden="true" style={{ top: `${(row + 0.5) * 5}%` }}>
      {layers.map(({ size, color, shadow }, index) => (
        <i key={index} style={{ width: size, height: size, color, boxShadow: shadow, animationDuration: `${900 + index * 350}ms` }} />
      ))}
    </div>
  )
}

export const Bursts = () => {
  const bursts = useAppSelector(state => state.effects.bursts)
  return bursts.map(burst => <BurstView key={burst.id} {...burst} />)
}
