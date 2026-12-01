import mongoose from 'mongoose'

const taskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 1000, default: '' },
  priority: { type: String, enum: ['Low', 'Medium', 'High'], required: true, default: 'Medium' },
  status: { type: String, enum: ['To Do', 'In Progress', 'Done'], required: true, default: 'To Do' },
  dueDate: { type: Date, default: null },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true })

taskSchema.index({ status: 1, priority: 1 })
taskSchema.index({ owner: 1 })

export default mongoose.model('Task', taskSchema)
