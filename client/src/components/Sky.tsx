import { useMemo } from 'react'
import { driftLayers, seeded } from '../particles.ts'

export const Sky = () => {
  const layers = useMemo(() => driftLayers(seeded(7)), [])
  return (
    <div className="sky" aria-hidden="true">
      {layers.map((side, group) => (
        <div key={group} className="dots drift">
          {side.map(({ size, color, shadow }, index) => (
            <i key={index} style={{ width: size, height: size, color, boxShadow: shadow }} />
          ))}
        </div>
      ))}
    </div>
  )
}
