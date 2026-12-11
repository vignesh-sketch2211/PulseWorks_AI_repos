import mongoose from 'mongoose'

const documentAttachmentSchema = new mongoose.Schema({
  filename: { type: String, required: true, trim: true },
  originalName: { type: String, required: true, trim: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true, max: 5 * 1024 * 1024 },
  chunkCount: { type: Number, required: true, min: 0 },
  uploadedAt: { type: Date, default: Date.now },
})

const taskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 1000, default: '' },
  priority: { type: String, enum: ['Low', 'Medium', 'High'], required: true, default: 'Medium' },
  status: { type: String, enum: ['To Do', 'In Progress', 'Done'], required: true, default: 'To Do' },
  dueDate: { type: Date, default: null },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  attachment: {
    type: {
      url: { type: String, required: true, match: /^https:\/\// },
      publicId: { type: String, required: true },
      originalName: { type: String, required: true },
      mimeType: { type: String, required: true },
      size: { type: Number, required: true, max: 5 * 1024 * 1024 },
    },
    default: null,
  },
  attachments: {
    type: [documentAttachmentSchema],
    default: [],
  },
}, { timestamps: true })

taskSchema.index({ status: 1, priority: 1 })
taskSchema.index({ owner: 1 })

taskSchema.set('toJSON', {
  transform: (_document, returned) => {
    returned.id = returned._id.toString()
    delete returned._id
    delete returned.__v
    if (returned.attachment && returned.attachment._id) {
      returned.attachment = {
        ...returned.attachment,
        id: returned.attachment._id.toString(),
      }
      delete returned.attachment._id
    }
    if (Array.isArray(returned.attachments)) {
      returned.attachments = returned.attachments.map((item) => {
        if (!item || !item._id) return item
        const normalized = { ...item, id: item._id.toString() }
        delete normalized._id
        return normalized
      })
    }
    return returned
  },
})

export default mongoose.model('Task', taskSchema)
