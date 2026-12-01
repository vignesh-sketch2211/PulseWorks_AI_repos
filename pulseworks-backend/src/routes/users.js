import { Router } from 'express'
import { body, param, query } from 'express-validator'
import User from '../models/user.js'
import { handleValidation } from '../middleware/validate.js'

const router = Router()
const objectId = param('id').isMongoId().withMessage('Invalid user identifier')

router.get('/', [
  query('role').optional().isIn(['Member', 'Admin']),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  handleValidation,
], async (req, res, next) => {
  try {
    const filter = {}
    if (req.query.role) filter.role = req.query.role
    const page = req.query.page ?? 1
    const limit = req.query.limit ?? 20
    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      User.countDocuments(filter),
    ])
    res.json({ users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } })
  } catch (error) { next(error) }
})

router.get('/:id', [objectId, handleValidation], async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id)
    if (!user) return res.status(404).json({ error: 'User not found' })
    res.json(user)
  } catch (error) { next(error) }
})

router.post('/', [
  body('name').isString().trim().isLength({ min: 1, max: 100 }).escape(),
  body('email').isEmail().normalizeEmail().isLength({ max: 254 }),
  body('role').optional().isIn(['Member', 'Admin']),
  body('isActive').optional().isBoolean().toBoolean(),
  handleValidation,
], async (req, res, next) => {
  try {
    const { name, email, role, isActive } = req.body
    const user = await User.create({ name, email, role, isActive })
    res.status(201).json(user)
  } catch (error) { next(error) }
})

router.patch('/:id', [
  objectId,
  body().custom((value) => typeof value === 'object' && value !== null && Object.keys(value).length > 0).withMessage('At least one field is required'),
  body('name').optional().isString().trim().isLength({ min: 1, max: 100 }).escape(),
  body('email').optional().isEmail().normalizeEmail().isLength({ max: 254 }),
  body('role').optional().isIn(['Member', 'Admin']),
  body('isActive').optional().isBoolean().toBoolean(),
  handleValidation,
], async (req, res, next) => {
  try {
    const allowed = (({ name, email, role, isActive }) => {
      const fields = { name, email, role, isActive }
      return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined))
    })(req.body)

    const user = await User.findByIdAndUpdate(req.params.id, allowed, { new: true, runValidators: true, context: 'query' })
    if (!user) return res.status(404).json({ error: 'User not found' })
    res.json(user)
  } catch (error) { next(error) }
})

router.delete('/:id', [objectId, handleValidation], async (req, res, next) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id)
    if (!user) return res.status(404).json({ error: 'User not found' })
    res.status(204).send()
  } catch (error) { next(error) }
})

export default router
