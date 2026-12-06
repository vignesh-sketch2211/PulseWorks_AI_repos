import mongoose from 'mongoose'

const chatMessageSchema = new mongoose.Schema({
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  senderName: { type: String, required: true, trim: true, maxlength: 100 },
  text: { type: String, required: true, trim: true, minlength: 1, maxlength: 1000 },
}, { timestamps: true })

chatMessageSchema.index({ createdAt: -1 })

chatMessageSchema.set('toJSON', {
  transform: (_document, returned) => {
    returned.id = returned._id.toString()
    returned.senderId = returned.senderId?.toString?.() ?? returned.senderId
    returned.timestamp = returned.createdAt?.toISOString?.() ?? returned.createdAt
    delete returned._id
    delete returned.__v
    return returned
  },
})

export default mongoose.model('ChatMessage', chatMessageSchema)
