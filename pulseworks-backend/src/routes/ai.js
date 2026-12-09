import { Router } from 'express'
import { body } from 'express-validator'
import { requireAuth } from '../middleware/auth.js'
import { handleValidation } from '../middleware/validate.js'

const router = Router()
const requestsByUser = new Map()

const maxRequests = Number(process.env.AI_RATE_LIMIT_MAX) || 10
const windowMs = Number(process.env.AI_RATE_LIMIT_WINDOW_MS) || 60 * 60 * 1000

function rateLimit(req, res, next) {
  const now = Date.now()
  const key = req.user.sub

  for (const [entryKey, timestamps] of requestsByUser.entries()) {
    const valid = timestamps.filter((timestamp) => timestamp > now - windowMs)
    if (valid.length === 0) requestsByUser.delete(entryKey)
    else if (valid.length !== timestamps.length) requestsByUser.set(entryKey, valid)
  }

  const active = requestsByUser.get(key) || []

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
    const apiKey = (process.env.AI_API_KEY || process.env.OPENROUTER_API_KEY || '').trim()
    if (!apiKey) return res.status(503).json({ error: 'AI summarization is not configured on the server.' })

    const usingOpenRouter = (!process.env.AI_API_KEY && Boolean(process.env.OPENROUTER_API_KEY)) || apiKey.startsWith('sk-or-')
    const endpoint = (process.env.AI_API_URL || (usingOpenRouter ? 'https://openrouter.ai/api/v1/chat/completions' : 'https://api.openai.com/v1/chat/completions')).trim()
    const model = (process.env.AI_MODEL || (usingOpenRouter ? 'openai/gpt-4o-mini' : 'gpt-4o-mini')).trim()
    const { title, description = '', priority = 'Not set', status = 'To Do', dueDate } = req.body

    const taskContext = [
      `Title: ${title}`,
      `Description: ${description || 'No description provided.'}`,
      `Priority: ${priority}`,
      `Status: ${status}`,
      dueDate ? `Due date: ${dueDate}` : 'Due date: Not set',
    ].join('\n')

    const headers = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    }
    if (endpoint.includes('openrouter.ai')) {
      headers['HTTP-Referer'] = 'https://pulseworks-ai-repos-pulsework-main.vercel.app'
      headers['X-Title'] = 'PulseWorks AI'
    }

    const providerResponse = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 180,
        messages: [
          { role: 'system', content: 'You summarize work tasks for a team dashboard. Return exactly a short 1-2 sentence summary, followed by 2-4 concise action-oriented bullet points. Do not invent details.' },
          { role: 'user', content: `Summarize this task:\n${taskContext}` },
        ],
      }),
      signal: AbortSignal.timeout(30_000),
    })

    const data = await providerResponse.json().catch(() => null)
    if (!providerResponse.ok) {
      const detail = data?.error?.message || data?.message
      return res.status(502).json({ error: detail ? `AI provider error: ${detail}` : 'The AI provider request failed.' })
    }

    const summary = data?.choices?.[0]?.message?.content?.trim()
    if (!summary) return res.status(502).json({ error: 'The AI provider returned an empty summary.' })

    res.json({ summary, model })
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return res.status(504).json({ error: 'The AI provider timed out.' })
    }
    next(error)
  }
})

export default router
