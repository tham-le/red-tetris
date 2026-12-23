import { join } from 'node:path'
import { createApp } from './app.ts'

const port = Number(process.env.PORT ?? 3000)
const { http } = createApp(join(import.meta.dirname, '../dist'))

http.listen(port, () => console.log(`Red Tetris on http://localhost:${port}`))
