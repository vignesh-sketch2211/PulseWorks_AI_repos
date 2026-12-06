import mongoose from 'mongoose'

const activitySchema = new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  actorName: { type: String, required: true, trim: true, maxlength: 100 },
  action: { type: String, enum: ['created', 'updated', 'deleted'], required: true },
  taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', default: null },
  taskTitle: { type: String, required: true, trim: true, maxlength: 120 },
  details: { type: String, trim: true, maxlength: 300, default: '' },
}, { timestamps: true })

activitySchema.index({ createdAt: -1 })

activitySchema.set('toJSON', {
  transform: (_document, returned) => {
    returned.id = returned._id.toString()
    returned.actorId = returned.actorId?.toString?.() ?? returned.actorId
    returned.taskId = returned.taskId?.toString?.() ?? null
    returned.timestamp = returned.createdAt?.toISOString?.() ?? returned.createdAt
    delete returned._id
    delete returned.__v
    return returned
  },
})

export default mongoose.model('Activity', activitySchema)
