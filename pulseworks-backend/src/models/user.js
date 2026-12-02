import mongoose from 'mongoose'

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: 100 },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxlength: 254,
    unique: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address'],
  },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['Member', 'Admin'], default: 'Member' },
  isActive: { type: Boolean, default: true },
}, { timestamps: true })

userSchema.set('toJSON', {
  transform: (_document, returned) => {
    delete returned.passwordHash
    delete returned.__v
    return returned
  },
})

export default mongoose.model('User', userSchema)
