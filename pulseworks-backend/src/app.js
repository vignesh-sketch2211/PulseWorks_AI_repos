import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import taskRoutes from './routes/tasks.js'
import userRoutes from './routes/users.js'
import aiRoutes from './routes/ai.js'
import { errorHandler, notFound } from './middleware/error.js'

const app = express()

const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

app.disable('x-powered-by')
app.use(helmet())
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true)
    return callback(new Error('Origin is not allowed by CORS policy'))
  },
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type'],
}))
app.use(cookieParser())
app.use(express.json({ limit: '100kb' }))
app.use(express.urlencoded({ extended: false, limit: '100kb' }))

app.get('/health', (_req, res) => res.json({ status: 'ok' }))
app.use('/api/tasks', taskRoutes)
app.use('/api/users', userRoutes)
app.use('/api/ai', aiRoutes)
app.use(notFound)
app.use(errorHandler)

export default app
