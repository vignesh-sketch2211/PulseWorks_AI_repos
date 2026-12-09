import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { body, param, query } from 'express-validator'
import User from '../models/user.js'
import { handleValidation } from '../middleware/validate.js'
import { requireAuth, requireRole } from '../middleware/auth.js'

const router = Router()
const objectId = param('id').isMongoId().withMessage('Invalid user identifier')

function publicUser(user) {
  const value = typeof user.toJSON === 'function' ? user.toJSON() : user
  return { id: value._id?.toString?.() ?? value.id, name: value.name, email: value.email, role: value.role, isActive: value.isActive }
}

function jwtSecret() {
  if (!process.env.JWT_SECRET) throw Object.assign(new Error('JWT_SECRET is not configured'), { status: 500 })
  return process.env.JWT_SECRET
}

function sessionCookieOptions() {
  const isProduction = process.env.NODE_ENV === 'production'
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    path: '/',
  }
}

function setSessionCookie(res, user) {
  const token = jwt.sign({ sub: user._id.toString(), role: user.role, name: user.name }, jwtSecret(), { expiresIn: '7d' })
  res.cookie('access_token', token, {
    ...sessionCookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  })
}

router.post('/register', [
  body('name').isString().trim().isLength({ min: 1, max: 100 }).escape(),
  body('email').isEmail().normalizeEmail().isLength({ max: 254 }),
  body('password').isLength({ min: 8, max: 72 }).withMessage('Password must be 8–72 characters'),
  handleValidation,
], async (req, res, next) => {
  try {
    const { name, email, password } = req.body
    const existing = await User.findOne({ email })
    if (existing) return res.status(409).json({ error: 'An account with that email already exists' })
    const passwordHash = await bcrypt.hash(password, 12)
    const user = await User.create({ name, email, passwordHash, role: 'Member' })
    setSessionCookie(res, user)
    res.status(201).json({ user: publicUser(user) })
  } catch (error) { next(error) }
})

router.post('/login', [
  body('email').isEmail().normalizeEmail().isLength({ max: 254 }),
  body('password').isString().isLength({ min: 1, max: 72 }),
  handleValidation,
], async (req, res, next) => {
  try {
    const { email, password } = req.body
    const user = await User.findOne({ email }).select('+passwordHash')
    if (!user || !user.isActive || !await bcrypt.compare(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password' })
    }
    setSessionCookie(res, user)
    res.json({ user: publicUser(user) })
  } catch (error) { next(error) }
})

router.post('/logout', (_req, res) => {
  res.clearCookie('access_token', sessionCookieOptions())
  res.status(204).send()
})

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.sub)
    if (!user || !user.isActive) return res.status(401).json({ error: 'Account is unavailable' })
    res.json({ user: publicUser(user) })
  } catch (error) { next(error) }
})

router.get('/', requireAuth, requireRole('Admin'), [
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
    res.json({ users: users.map(publicUser), pagination: { page, limit, total, pages: Math.ceil(total / limit) } })
  } catch (error) { next(error) }
})

router.get('/:id', requireAuth, requireRole('Admin'), [objectId, handleValidation], async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id)
    if (!user) return res.status(404).json({ error: 'User not found' })
    res.json({ user: publicUser(user) })
  } catch (error) { next(error) }
})

router.patch('/:id', requireAuth, requireRole('Admin'), [
  objectId,
  body().custom((value) => typeof value === 'object' && value !== null && Object.keys(value).length > 0).withMessage('At least one field is required'),
  body('name').optional().isString().trim().isLength({ min: 1, max: 100 }).escape(),
  body('role').optional().isIn(['Member', 'Admin']),
  body('isActive').optional().isBoolean().toBoolean(),
  handleValidation,
], async (req, res, next) => {
  try {
    const allowed = (({ name, role, isActive }) => {
      const fields = { name, role, isActive }
      return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined))
    })(req.body)
    const user = await User.findByIdAndUpdate(req.params.id, allowed, { new: true, runValidators: true, context: 'query' })
    if (!user) return res.status(404).json({ error: 'User not found' })
    res.json({ user: publicUser(user) })
  } catch (error) { next(error) }
})

router.delete('/:id', requireAuth, requireRole('Admin'), [objectId, handleValidation], async (req, res, next) => {
  try {
    if (req.params.id === req.user.sub) return res.status(400).json({ error: 'You cannot delete your own account' })
    const user = await User.findByIdAndDelete(req.params.id)
    if (!user) return res.status(404).json({ error: 'User not found' })
    res.status(204).send()
  } catch (error) { next(error) }
})

export default router
