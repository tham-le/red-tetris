import { useAppSelector } from '../store.ts'

export const Stats = () => {
  const game = useAppSelector(state => state.game.state)
  if (game === null || game.mode !== 'zone') return null
  return (
    <dl className="stats" aria-label="Score">
      <div>
        <dt>LINES</dt>
        <dd>{game.lines}</dd>
      </div>
      <div>
        <dt>SCORE</dt>
        <dd>{game.score}</dd>
      </div>
      <div>
        <dt>STAGE</dt>
        <dd>{game.stage + 1}</dd>
      </div>
    </dl>
  )
}
