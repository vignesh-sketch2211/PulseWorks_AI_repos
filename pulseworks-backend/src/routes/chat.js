import { Router } from 'express'
import { query } from 'express-validator'
import ChatMessage from '../models/chat-message.js'
import { requireAuth } from '../middleware/auth.js'
import { handleValidation } from '../middleware/validate.js'

const router = Router()
router.use(requireAuth)

router.get('/', [
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  handleValidation,
], async (req, res, next) => {
  try {
    const limit = req.query.limit ?? 50
    const recent = await ChatMessage.find().sort({ createdAt: -1 }).limit(limit)
    res.json({ messages: recent.reverse() })
  } catch (error) { next(error) }
})

export default router
