import { useAppSelector } from '../store.ts'
import { fieldClasses } from '../view.ts'

export const Field = () => {
  const game = useAppSelector(state => state.game.state)
  if (game === null) return null
  return (
    <div className="field" role="img" aria-label="Your field">
      {fieldClasses(game).map((kind, index) => (
        <div key={index} className={`cell ${kind}`} />
      ))}
    </div>
  )
}
