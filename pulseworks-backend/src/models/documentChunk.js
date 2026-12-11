import mongoose from 'mongoose'

const documentChunkSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', required: true, index: true },
  attachmentId: { type: String, required: true, index: true },
  filename: { type: String, required: true, trim: true },
  chunkIndex: { type: Number, required: true, min: 0 },
  text: { type: String, required: true },
  embedding: { type: [Number], required: true },
}, {
  timestamps: true,
  collection: 'document_chunks',
})

documentChunkSchema.index({ userId: 1, taskId: 1, attachmentId: 1, chunkIndex: 1 })

documentChunkSchema.set('toJSON', {
  transform: (_document, returned) => {
    returned.id = returned._id.toString()
    delete returned._id
    delete returned.__v
    return returned
  },
})

export default mongoose.model('DocumentChunk', documentChunkSchema)
