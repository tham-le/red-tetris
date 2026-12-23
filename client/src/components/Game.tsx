import { useGravity, useKeys } from '../hooks.ts'
import { Field } from './Field.tsx'

export const Game = () => {
  useKeys()
  useGravity()
  return (
    <section aria-label="Game" className="game">
      <Field />
      <p>Left and right move, up turns, down drops one row, space drops all the way.</p>
    </section>
  )
}
