import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import mongoose from 'mongoose'
import taskRoutes from './routes/tasks.js'
import userRoutes from './routes/users.js'
import aiRoutes from './routes/ai.js'
import { errorHandler, notFound } from './middleware/error.js'

const app = express()

const defaultOrigins = process.env.NODE_ENV === 'production'
  ? 'https://pulseworks-ai-repos-pulsework-main.vercel.app'
  : 'http://localhost:5173,https://pulseworks-ai-repos-pulsework-main.vercel.app'

const allowedOrigins = (process.env.ALLOWED_ORIGINS || defaultOrigins)
  .split(',')
  .map((origin) => origin.trim().replace(/\/$/, ''))
  .filter(Boolean)

app.set('trust proxy', 1)
app.disable('x-powered-by')
app.use(helmet())
app.use(cors({
  origin(origin, callback) {
    if (!origin) return callback(null, true)
    const normalized = origin.replace(/\/$/, '')
    if (allowedOrigins.includes(normalized)) return callback(null, true)
    return callback(Object.assign(new Error('Origin is not allowed by CORS policy'), { status: 403 }))
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}))
app.use(cookieParser())
app.use(express.json({ limit: '100kb' }))
app.use(express.urlencoded({ extended: false, limit: '100kb' }))

app.get('/', (_req, res) => res.json({ service: 'PulseWorks API', status: 'ok' }))
app.get('/health', (_req, res) => res.json({
  status: 'ok',
  database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
}))
app.use('/api/tasks', taskRoutes)
app.use('/api/users', userRoutes)
app.use('/api/ai', aiRoutes)
app.use(notFound)
app.use(errorHandler)

export default app
