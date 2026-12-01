import 'dotenv/config'
import app from './app.js'
import { connectDatabase } from './config/database.js'

const port = Number(process.env.PORT) || 4000

async function start() {
  await connectDatabase()
  app.listen(port, () => {
    console.log(`PulseWorks API listening on http://localhost:${port}`)
  })
}

start().catch((error) => {
  console.error('Failed to start PulseWorks API:', error.message)
  process.exit(1)
})
