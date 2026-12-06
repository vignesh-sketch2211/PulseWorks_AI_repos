import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import { corsOrigin } from './config/cors.js'
import taskRoutes from './routes/tasks.js'
import userRoutes from './routes/users.js'
import aiRoutes from './routes/ai.js'
import activityRoutes from './routes/activity.js'
import chatRoutes from './routes/chat.js'
import { errorHandler, notFound } from './middleware/error.js'

const app = express()

app.disable('x-powered-by')
app.use(helmet())
app.use(cors({
  origin: corsOrigin,
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}))
app.use(cookieParser())
app.use(express.json({ limit: '100kb' }))
app.use(express.urlencoded({ extended: false, limit: '100kb' }))

app.get('/health', (_req, res) => res.json({ status: 'ok' }))
app.use('/api/tasks', taskRoutes)
app.use('/api/users', userRoutes)
app.use('/api/ai', aiRoutes)
app.use('/api/activity', activityRoutes)
app.use('/api/chat', chatRoutes)
app.use(notFound)
app.use(errorHandler)

export default app
