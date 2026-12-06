import jwt from 'jsonwebtoken'
import User from '../models/user.js'

export async function verifyUserToken(token) {
  if (!token) {
    throw Object.assign(new Error('Authentication required'), { status: 401 })
  }
  if (!process.env.JWT_SECRET) {
    throw Object.assign(new Error('JWT_SECRET is not configured'), { status: 500 })
  }

  let payload
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET)
  } catch {
    throw Object.assign(new Error('Invalid or expired session'), { status: 401 })
  }

  const user = await User.findById(payload.sub).select('role name isActive').lean()
  if (!user || !user.isActive) {
    throw Object.assign(new Error('Account is unavailable'), { status: 401 })
  }

  return { sub: user._id.toString(), role: user.role, name: user.name }
}

export async function requireAuth(req, res, next) {
  const bearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : null
  const token = req.cookies?.access_token || bearer

  try {
    req.user = await verifyUserToken(token)
    return next()
  } catch (error) {
    if (error.status === 500) return next(error)
    return res.status(401).json({ error: error.message || 'Authentication required' })
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action' })
    }
    next()
  }
}
