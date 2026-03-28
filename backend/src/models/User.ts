import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  telegramId:   { type: String, required: true, unique: true },
  firstName:    { type: String },
  accessToken:  { type: String, default: null },
  expiresAt:    { type: Number, default: null },
  isConfigured: { type: Boolean, default: false }
}, { timestamps: true });

export default mongoose.model('User', userSchema);
