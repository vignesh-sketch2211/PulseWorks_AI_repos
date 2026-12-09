import mongoose from 'mongoose'

function isLocalhostUri(uri) {
  return /^mongodb(?:\+srv)?:\/\/(?:[^/@]+@)?(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|\?|$)/i.test(uri)
}

export async function connectDatabase() {
  const uri = process.env.MONGODB_URI?.trim()
  if (!uri) throw new Error('MONGODB_URI is required')

  if (process.env.NODE_ENV === 'production' && isLocalhostUri(uri)) {
    throw new Error('MONGODB_URI cannot point to localhost or 127.0.0.1 in production; configure a MongoDB Atlas URI')
  }

  mongoose.set('strictQuery', true)
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10_000,
    socketTimeoutMS: 45_000,
  })
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close()
  }
}
