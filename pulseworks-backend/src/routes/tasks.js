import { Router } from 'express'
import { body, param, query } from 'express-validator'
import mongoose from 'mongoose'
import multer from 'multer'
import { v2 as cloudinary } from 'cloudinary'
import Task from '../models/task.js'
import User from '../models/user.js'
import Activity from '../models/activity.js'
import DocumentChunk from '../models/documentChunk.js'
import { handleValidation } from '../middleware/validate.js'
import { requireAuth } from '../middleware/auth.js'
import { generateChatCompletion, generateEmbeddings, getChatConfig, getEmbeddingConfig } from '../services/aiClient.js'
import { MAX_DOCUMENT_SIZE, buildSnippet, chunkText, extractTextFromDocument, isSupportedDocumentFile } from '../services/documents.js'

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

const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DOCUMENT_SIZE },
  fileFilter(_req, file, callback) {
    if (!isSupportedDocumentFile(file)) {
      return callback(Object.assign(
        new Error('Unsupported file type. Only PDF (.pdf), plain text (.txt), and Markdown (.md) documents are allowed.'),
        { status: 400 },
      ))
    }
    callback(null, true)
  },
})

function handleDocumentUpload(req, res, next) {
  documentUpload.single('file')(req, res, (error) => {
    if (!error) return next()
    if (error.name === 'MulterError') {
      const message = error.code === 'LIMIT_FILE_SIZE'
        ? `File exceeds the ${Math.round(MAX_DOCUMENT_SIZE / (1024 * 1024))} MB upload limit`
        : error.message
      return res.status(400).json({ error: message })
    }
    return next(error)
  })
}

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

function getTaskOwnerId(task, fallbackUserId) {
  return task.owner?._id?.toString?.() ?? task.owner?.toString?.() ?? fallbackUserId
}

async function loadOwnedTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id)
    if (!task) return res.status(404).json({ error: 'Task not found' })
    if (!canManageTask(task, req.user)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action' })
    }
    req.task = task
    next()
  } catch (error) {
    next(error)
  }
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
    await DocumentChunk.deleteMany({ taskId: existing._id })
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

router.post('/:id/attachments', [objectId, handleValidation], loadOwnedTask, handleDocumentUpload, async (req, res, next) => {
  let createdAttachmentId = null
  try {
    if (!req.file) return res.status(400).json({ error: 'Document file (.pdf, .txt, or .md) is required' })

    const task = req.task
    const extractedText = await extractTextFromDocument(req.file)
    const chunks = chunkText(extractedText)
    if (chunks.length === 0) {
      return res.status(400).json({ error: 'Uploaded document contains no extractable text.' })
    }

    getEmbeddingConfig()
    const embeddings = await generateEmbeddings(chunks)

    const attachmentObjectIdValue = new mongoose.Types.ObjectId()
    createdAttachmentId = attachmentObjectIdValue.toString()
    const ownerObjectId = new mongoose.Types.ObjectId(getTaskOwnerId(task, req.user.sub))
    const taskObjectId = new mongoose.Types.ObjectId(task._id.toString())
    const safeFilename = req.file.originalname

    await DocumentChunk.insertMany(
      chunks.map((text, chunkIndex) => ({
        userId: ownerObjectId,
        taskId: taskObjectId,
        attachmentId: createdAttachmentId,
        filename: safeFilename,
        chunkIndex,
        text,
        embedding: embeddings[chunkIndex],
      })),
    )

    task.attachments.push({
      _id: attachmentObjectIdValue,
      filename: safeFilename,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
      chunkCount: chunks.length,
    })
    await task.save()
    await task.populate('owner', 'name email')

    await recordActivity({
      req,
      action: 'updated',
      task,
      details: `Attached document: ${safeFilename} (${chunks.length} chunks)`,
    })

    const savedAttachment = task.toJSON().attachments.find((item) => item.id === createdAttachmentId) ?? null
    res.status(201).json({ task, chunkCount: chunks.length, attachment: savedAttachment })
  } catch (error) {
    if (createdAttachmentId) {
      await DocumentChunk.deleteMany({ taskId: req.params.id, attachmentId: createdAttachmentId }).catch(() => {})
    }
    next(error)
  }
})

router.post('/:id/attachments/ask', [
  objectId,
  body('question').isString().trim().isLength({ min: 1, max: 1000 }).withMessage('Question is required (1-1000 characters)'),
  body('attachmentId').optional({ nullable: true, values: 'falsy' }).isMongoId().withMessage('Invalid attachment identifier'),
  handleValidation,
], loadOwnedTask, async (req, res, next) => {
  try {
    const task = req.task
    const { question, attachmentId } = req.body

    if (attachmentId) {
      const hasAttachment = task.attachments.some((item) => item._id?.toString() === attachmentId)
      if (!hasAttachment) {
        return res.status(404).json({ error: 'Attachment not found on this task' })
      }
    }

    getEmbeddingConfig()
    getChatConfig()

    const [queryVector] = await generateEmbeddings([question])
    const ownerObjectId = new mongoose.Types.ObjectId(getTaskOwnerId(task, req.user.sub))
    const taskObjectId = new mongoose.Types.ObjectId(task._id.toString())

    const filter = {
      userId: ownerObjectId,
      taskId: taskObjectId,
    }
    if (attachmentId) {
      filter.attachmentId = String(attachmentId)
    }

    const retrievedChunks = await DocumentChunk.aggregate([
      {
        $vectorSearch: {
          index: 'vector_index',
          path: 'embedding',
          queryVector,
          numCandidates: 50,
          limit: 5,
          filter,
        },
      },
      {
        $project: {
          _id: 0,
          attachmentId: 1,
          filename: 1,
          chunkIndex: 1,
          text: 1,
          score: { $meta: 'vectorSearchScore' },
        },
      },
    ])

    if (!Array.isArray(retrievedChunks) || retrievedChunks.length === 0) {
      return res.json({
        answer: 'The attached document does not contain information to answer this question.',
        citations: [],
      })
    }

    const contextBlocks = retrievedChunks
      .map((chunk, idx) => `[Source ${idx + 1} | File: ${chunk.filename} | Chunk #${chunk.chunkIndex + 1}]\n${chunk.text}`)
      .join('\n\n---\n\n')

    const { content: answer } = await generateChatCompletion({
      temperature: 0.1,
      maxTokens: 450,
      messages: [
        {
          role: 'system',
          content: [
            'You answer user questions strictly using the provided document excerpts.',
            'Do not use outside knowledge, do not extrapolate, and do not invent facts.',
            'If the provided excerpts do not contain the answer, explicitly state that the attached document does not contain the answer.',
            'Reference the source filename and chunk number inline when answering (e.g., [notes.md, chunk 1]).',
          ].join(' '),
        },
        {
          role: 'user',
          content: `Task: ${task.title}\n\nDocument excerpts:\n${contextBlocks}\n\nQuestion: ${question}`,
        },
      ],
    })

    res.json({
      answer,
      citations: retrievedChunks.map((chunk) => ({
        filename: chunk.filename,
        chunkIndex: chunk.chunkIndex,
        snippet: buildSnippet(chunk.text),
        score: typeof chunk.score === 'number' ? Number(chunk.score.toFixed(4)) : null,
      })),
    })
  } catch (error) {
    next(error)
  }
})

router.delete('/:id/attachments/:attachmentId', [objectId, attachmentObjectId, handleValidation], loadOwnedTask, async (req, res, next) => {
  try {
    const task = req.task
    const docAttachment = task.attachments.find((item) => item._id?.toString() === req.params.attachmentId)
    if (docAttachment) {
      task.attachments = task.attachments.filter((item) => item._id?.toString() !== req.params.attachmentId)
      await DocumentChunk.deleteMany({ taskId: task._id, attachmentId: req.params.attachmentId })
      await task.save()
      return res.status(204).send()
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
