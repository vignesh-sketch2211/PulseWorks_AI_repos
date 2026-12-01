import { Router } from 'express'
import { body, param, query } from 'express-validator'
import mongoose from 'mongoose'
import Task from '../models/task.js'
import { handleValidation } from '../middleware/validate.js'

const router = Router()

const objectId = param('id').isMongoId().withMessage('Invalid task identifier')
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
      Task.find(filter).populate('owner', 'name email').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Task.countDocuments(filter),
    ])

    res.json({ tasks, pagination: { page, limit, total, pages: Math.ceil(total / limit) } })
  } catch (error) { next(error) }
})

router.get('/:id', [objectId, handleValidation], async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id).populate('owner', 'name email')
    if (!task) return res.status(404).json({ error: 'Task not found' })
    res.json(task)
  } catch (error) { next(error) }
})

router.post('/', [
  body('title').isString().trim().isLength({ min: 1, max: 120 }).escape(),
  body('description').optional({ nullable: true }).isString().trim().isLength({ max: 1000 }).escape(),
  body('priority').optional().isIn(['Low', 'Medium', 'High']),
  body('status').optional().isIn(['To Do', 'In Progress', 'Done']),
  body('dueDate').optional({ nullable: true }).isISO8601().toDate(),
  optionalOwner,
  handleValidation,
], async (req, res, next) => {
  try {
    const allowed = (({ title, description, priority, status, dueDate, owner }) => ({ title, description, priority, status, dueDate, owner }))(req.body)
    if (allowed.owner) {
      const ownerExists = await mongoose.connection.collection('users').findOne({ _id: new mongoose.Types.ObjectId(allowed.owner) })
      if (!ownerExists) return res.status(400).json({ error: 'Owner not found' })
    }
    const task = await Task.create(allowed)
    res.status(201).json(task)
  } catch (error) { next(error) }
})

router.patch('/:id', [
  objectId,
  body().custom((value) => typeof value === 'object' && value !== null && Object.keys(value).length > 0).withMessage('At least one field is required'),
  body('title').optional().isString().trim().isLength({ min: 1, max: 120 }).escape(),
  body('description').optional({ nullable: true }).isString().trim().isLength({ max: 1000 }).escape(),
  body('priority').optional().isIn(['Low', 'Medium', 'High']),
  body('status').optional().isIn(['To Do', 'In Progress', 'Done']),
  body('dueDate').optional({ nullable: true }).isISO8601().toDate(),
  optionalOwner,
  handleValidation,
], async (req, res, next) => {
  try {
    const allowed = (({ title, description, priority, status, dueDate, owner }) => {
      const fields = { title, description, priority, status, dueDate, owner }
      return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined))
    })(req.body)

    if (allowed.owner) {
      const ownerExists = await mongoose.connection.collection('users').findOne({ _id: new mongoose.Types.ObjectId(allowed.owner) })
      if (!ownerExists) return res.status(400).json({ error: 'Owner not found' })
    }

    const task = await Task.findByIdAndUpdate(req.params.id, allowed, { new: true, runValidators: true, context: 'query' })
    if (!task) return res.status(404).json({ error: 'Task not found' })
    res.json(task)
  } catch (error) { next(error) }
})

router.delete('/:id', [objectId, handleValidation], async (req, res, next) => {
  try {
    const task = await Task.findByIdAndDelete(req.params.id)
    if (!task) return res.status(404).json({ error: 'Task not found' })
    res.status(204).send()
  } catch (error) { next(error) }
})

export default router
