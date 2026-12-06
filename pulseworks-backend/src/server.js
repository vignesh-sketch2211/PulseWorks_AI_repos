import 'dotenv/config'
import http from 'node:http'
import app from './app.js'
import { connectDatabase } from './config/database.js'
import { attachSocketServer } from './socket.js'

const port = Number(process.env.PORT) || 4000

async function start() {
  await connectDatabase()
  const server = http.createServer(app)
  const io = attachSocketServer(server)
  app.set('io', io)

  server.listen(port, () => {
    console.log(`PulseWorks API listening on http://localhost:${port}`)
  })
}

start().catch((error) => {
  console.error('Failed to start PulseWorks API:', error.message)
  process.exit(1)
})
