import { useMemo } from 'react'
import { CREATURES } from '../creatures.ts'
import { creatureLayers, seeded } from '../particles.ts'

export const Creature = ({ kind }: { kind: number }) => {
  const layers = useMemo(() => creatureLayers(seeded(kind + 1), CREATURES[kind] ?? []), [kind])
  return (
    <div className="creature" aria-hidden="true">
      <div className="dots drift">
        {layers.map(({ size, color, shadow }, index) => (
          <i key={index} style={{ width: size, height: size, color, boxShadow: shadow }} />
        ))}
      </div>
    </div>
  )
}
