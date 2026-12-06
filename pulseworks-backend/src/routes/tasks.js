import { Router } from 'express'
import { body, param, query } from 'express-validator'
import multer from 'multer'
import { v2 as cloudinary } from 'cloudinary'
import Task from '../models/task.js'
import User from '../models/user.js'
import Activity from '../models/activity.js'
import { handleValidation } from '../middleware/validate.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(_req, file, callback) {
    if (!file.mimetype.startsWith('image/')) return callback(Object.assign(new Error('Only image attachments are allowed'), { status: 400 }))
    callback(null, true)
  },
})

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
})

function uploadToCloudinary(file) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: 'pulseworks/tasks', resource_type: 'image' },
      (error, result) => error ? reject(error) : resolve(result),
    )
    stream.end(file.buffer)
  })
}

async function destroyFromCloudinary(publicId) {
  if (!publicId) return
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: 'image' })
  } catch {
    // Best-effort cleanup; do not block primary task/attachment operation if remote asset is already missing.
  }
}

function canManageTask(task, user) {
  if (user.role === 'Admin') return true
  const ownerId = task.owner?._id?.toString?.() ?? task.owner?.toString?.()
  return ownerId === user.sub
}

async function recordActivity({ req, action, task, details = '' }) {
  try {
    const created = await Activity.create({
      actorId: req.user.sub,
      actorName: req.user.name,
      action,
      taskId: task._id ?? task.id ?? null,
      taskTitle: task.title,
      details,
    })
    const activity = created.toJSON()
    req.app.get('io')?.to('workspace').emit('activity:new', activity)
  } catch (error) {
    console.error('Failed to record workspace activity:', error.message)
  }
}

const objectId = param('id').isMongoId().withMessage('Invalid task identifier')
const attachmentObjectId = param('attachmentId').isMongoId().withMessage('Invalid attachment identifier')
const optionalOwner = body('owner').optional({ nullable: true }).isMongoId().withMessage('Invalid owner identifier')

router.get('/', [
  query('status').optional().isIn(['To Do', 'In Progress', 'Done']),
  query('priority').optional().isIn(['Low', 'Medium', 'High']),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  handleValidation,
], async (req, res, next) => {
  try {
    const filter = {}
    if (req.query.status) filter.status = req.query.status
    if (req.query.priority) filter.priority = req.query.priority

    const page = req.query.page ?? 1
    const limit = req.query.limit ?? 20
    const [tasks, total] = await Promise.all([
      Task.find(filter).populate('owner', 'name email').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Task.countDocuments(filter),
    ])

    res.json({ tasks, pagination: { page, limit, total, pages: Math.ceil(total / limit) } })
  } catch (error) { next(error) }
})

router.get('/:id', [objectId, handleValidation], async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id).populate('owner', 'name email')
    if (!task) return res.status(404).json({ error: 'Task not found' })
    res.json({ task })
  } catch (error) { next(error) }
})

router.post('/', upload.single('attachment'), [
  body('title').isString().trim().isLength({ min: 1, max: 120 }),
  body('description').optional({ nullable: true }).isString().trim().isLength({ max: 1000 }),
  body('priority').optional().isIn(['Low', 'Medium', 'High']),
  body('status').optional().isIn(['To Do', 'In Progress', 'Done']),
  body('dueDate').optional({ values: 'falsy' }).isISO8601().toDate(),
  optionalOwner,
  handleValidation,
], async (req, res, next) => {
  let uploadedPublicId = null
  try {
    const allowed = (({ title, description, priority, status, dueDate, owner }) => ({ title, description, priority, status, dueDate, owner }))(req.body)
    if (allowed.dueDate === '') allowed.dueDate = null

    if (req.user.role !== 'Admin' || !allowed.owner) {
      allowed.owner = req.user.sub
    } else {
      const ownerExists = await User.exists({ _id: allowed.owner, isActive: true })
      if (!ownerExists) return res.status(400).json({ error: 'Owner not found' })
    }

    if (req.file) {
      const uploaded = await uploadToCloudinary(req.file)
      if (!uploaded.secure_url?.startsWith('https://')) {
        return res.status(502).json({ error: 'Cloudinary did not return a secure HTTPS URL' })
      }
      uploadedPublicId = uploaded.public_id
      allowed.attachment = {
        url: uploaded.secure_url,
        publicId: uploaded.public_id,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
      }
    }

    const created = await Task.create(allowed)
    const task = await created.populate('owner', 'name email')
    await recordActivity({
      req,
      action: 'created',
      task,
      details: `${task.priority} priority · ${task.status}`,
    })
    res.status(201).json({ task })
  } catch (error) {
    if (uploadedPublicId) await destroyFromCloudinary(uploadedPublicId)
    next(error)
  }
})

router.patch('/:id', [
  objectId,
  body().custom((value) => typeof value === 'object' && value !== null && Object.keys(value).length > 0).withMessage('At least one field is required'),
  body('title').optional().isString().trim().isLength({ min: 1, max: 120 }),
  body('description').optional({ nullable: true }).isString().trim().isLength({ max: 1000 }),
  body('priority').optional().isIn(['Low', 'Medium', 'High']),
  body('status').optional().isIn(['To Do', 'In Progress', 'Done']),
  body('dueDate').optional({ values: 'falsy' }).isISO8601().toDate(),
  optionalOwner,
  handleValidation,
], async (req, res, next) => {
  try {
    const existing = await Task.findById(req.params.id)
    if (!existing) return res.status(404).json({ error: 'Task not found' })
    if (!canManageTask(existing, req.user)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action' })
    }

    const allowed = (({ title, description, priority, status, dueDate, owner }) => {
      const fields = { title, description, priority, status, dueDate, owner }
      return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined))
    })(req.body)

    if (allowed.dueDate === '') allowed.dueDate = null

    if (allowed.owner !== undefined) {
      if (req.user.role !== 'Admin') {
        delete allowed.owner
      } else if (allowed.owner) {
        const ownerExists = await User.exists({ _id: allowed.owner, isActive: true })
        if (!ownerExists) return res.status(400).json({ error: 'Owner not found' })
      }
    }

    const task = await Task.findByIdAndUpdate(req.params.id, allowed, { new: true, runValidators: true, context: 'query' })
      .populate('owner', 'name email')

    const detailParts = []
    if (allowed.status && allowed.status !== existing.status) {
      detailParts.push(`${existing.status} → ${allowed.status}`)
    }
    if (allowed.priority && allowed.priority !== existing.priority) {
      detailParts.push(`Priority: ${allowed.priority}`)
    }
    if (allowed.title && allowed.title !== existing.title) {
      detailParts.push('Title updated')
    }
    await recordActivity({
      req,
      action: 'updated',
      task,
      details: detailParts.join(' · ') || 'Details updated',
    })
    res.json({ task })
  } catch (error) { next(error) }
})

router.delete('/:id', [objectId, handleValidation], async (req, res, next) => {
  try {
    const existing = await Task.findById(req.params.id)
    if (!existing) return res.status(404).json({ error: 'Task not found' })
    if (!canManageTask(existing, req.user)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action' })
    }

    if (existing.attachment?.publicId) {
      await destroyFromCloudinary(existing.attachment.publicId)
    }
    await existing.deleteOne()
    await recordActivity({
      req,
      action: 'deleted',
      task: existing,
      details: `Removed from ${existing.status}`,
    })
    res.status(204).send()
  } catch (error) { next(error) }
})

router.post('/:id/attachments', [objectId, handleValidation], upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Image file is required' })

    const task = await Task.findById(req.params.id)
    if (!task) return res.status(404).json({ error: 'Task not found' })
    if (!canManageTask(task, req.user)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action' })
    }

    const uploaded = await uploadToCloudinary(req.file)
    if (!uploaded.secure_url?.startsWith('https://')) {
      return res.status(502).json({ error: 'Cloudinary did not return a secure HTTPS URL' })
    }

    const previousPublicId = task.attachment?.publicId
    task.attachment = {
      url: uploaded.secure_url,
      publicId: uploaded.public_id,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
    }
    await task.save()
    if (previousPublicId) await destroyFromCloudinary(previousPublicId)

    await task.populate('owner', 'name email')
    res.status(201).json({ task })
  } catch (error) { next(error) }
})

router.delete('/:id/attachments/:attachmentId', [objectId, attachmentObjectId, handleValidation], async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id)
    if (!task) return res.status(404).json({ error: 'Task not found' })
    if (!canManageTask(task, req.user)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action' })
    }

    if (!task.attachment || task.attachment._id?.toString() !== req.params.attachmentId) {
      return res.status(404).json({ error: 'Attachment not found' })
    }

    await destroyFromCloudinary(task.attachment.publicId)
    task.attachment = null
    await task.save()

    res.status(204).send()
  } catch (error) { next(error) }
})

export default router
