import 'dotenv/config'
import app from './app.js'
import { connectDatabase, disconnectDatabase } from './config/database.js'

const port = Number(process.env.PORT) || 4000

function validateEnvironment() {
  if (!process.env.MONGODB_URI?.trim()) {
    throw new Error('MONGODB_URI environment variable is required')
  }
  if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET?.trim()) {
    throw new Error('JWT_SECRET environment variable is required in production')
  }
  if (!process.env.JWT_SECRET?.trim()) {
    console.warn('Warning: JWT_SECRET is not set; authentication endpoints will fail until configured')
  }
}

async function start() {
  validateEnvironment()
  await connectDatabase()

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`PulseWorks API listening on port ${port}`)
  })

  const shutdown = async (signal) => {
    console.log(`Received ${signal}, shutting down gracefully...`)
    server.close(async () => {
      await disconnectDatabase().catch(() => {})
      process.exit(0)
    })
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'))
  process.on('SIGINT', () => shutdown('SIGINT'))
}

start().catch((error) => {
  console.error('Failed to start PulseWorks API:', error.message)
  process.exit(1)
})
