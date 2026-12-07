import fs from 'node:fs'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'

let mongoServer

function resolveSystemMongoBinary() {
  if (process.env.MONGOMS_SYSTEM_BINARY) return process.env.MONGOMS_SYSTEM_BINARY
  const candidates = [
    'C:\\Program Files\\MongoDB\\Server\\8.3\\bin\\mongod.exe',
    'C:\\Program Files\\MongoDB\\Server\\9.0\\bin\\mongod.exe',
  ]
  return candidates.find((candidate) => fs.existsSync(candidate))
}

export async function setupTestDb() {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'pulseworks-test-jwt-secret-key'
  process.env.NODE_ENV = 'test'

  const systemBinary = resolveSystemMongoBinary()
  mongoServer = await MongoMemoryServer.create(
    systemBinary ? { binary: { systemBinary } } : undefined,
  )
  mongoose.set('strictQuery', true)
  await mongoose.connect(mongoServer.getUri())
}

export async function clearTestDb() {
  const collections = Object.values(mongoose.connection.collections)
  await Promise.all(collections.map((collection) => collection.deleteMany({})))
}

export async function teardownTestDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect()
  }
  if (mongoServer) {
    await mongoServer.stop()
    mongoServer = null
  }
}
