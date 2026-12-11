import { Router } from 'express'
import { body } from 'express-validator'
import { requireAuth } from '../middleware/auth.js'
import { handleValidation } from '../middleware/validate.js'
import { generateChatCompletion } from '../services/aiClient.js'

const router = Router()
const requestsByUser = new Map()

const maxRequests = Number(process.env.AI_RATE_LIMIT_MAX) || 10
const windowMs = Number(process.env.AI_RATE_LIMIT_WINDOW_MS) || 60 * 60 * 1000

function rateLimit(req, res, next) {
  const now = Date.now()
  const key = req.user.sub
  const existing = requestsByUser.get(key) || []
  const active = existing.filter((timestamp) => timestamp > now - windowMs)

  if (active.length >= maxRequests) {
    const resetAt = active[0] + windowMs
    res.set('Retry-After', String(Math.max(1, Math.ceil((resetAt - now) / 1000))))
    res.set('RateLimit-Limit', String(maxRequests))
    res.set('RateLimit-Remaining', '0')
    res.set('RateLimit-Reset', String(Math.ceil(resetAt / 1000)))
    return res.status(429).json({ error: 'AI summarization limit reached. Try again later.' })
  }

  active.push(now)
  requestsByUser.set(key, active)
  res.set('RateLimit-Limit', String(maxRequests))
  res.set('RateLimit-Remaining', String(Math.max(0, maxRequests - active.length)))
  res.set('RateLimit-Reset', String(Math.ceil((now + windowMs) / 1000)))
  next()
}

router.use(requireAuth)

router.post('/summarize', rateLimit, [
  body('title').isString().trim().isLength({ min: 1, max: 120 }),
  body('description').optional({ nullable: true }).isString().trim().isLength({ max: 1000 }),
  body('priority').optional().isIn(['Low', 'Medium', 'High']),
  body('status').optional().isIn(['To Do', 'In Progress', 'Done']),
  body('dueDate').optional({ nullable: true }).isString().isLength({ max: 40 }),
  handleValidation,
], async (req, res, next) => {
  try {
    const { title, description = '', priority = 'Not set', status = 'To Do', dueDate } = req.body

    const taskContext = [
      `Title: ${title}`,
      `Description: ${description || 'No description provided.'}`,
      `Priority: ${priority}`,
      `Status: ${status}`,
      dueDate ? `Due date: ${dueDate}` : 'Due date: Not set',
    ].join('\n')

    const { content: summary, model } = await generateChatCompletion({
      temperature: 0.2,
      maxTokens: 180,
      messages: [
        { role: 'system', content: 'You summarize work tasks for a team dashboard. Return exactly a short 1-2 sentence summary, followed by 2-4 concise action-oriented bullet points. Do not invent details.' },
        { role: 'user', content: `Summarize this task:\n${taskContext}` },
      ],
    })

    res.json({ summary, model })
  } catch (error) {
    next(error)
  }
})

export default router
