import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  telegramId:     { type: String, required: true, unique: true },
  firstName:      { type: String },
  accessToken:    { type: String, default: null },
  expiresAt:      { type: Number, default: null },
  isConfigured:   { type: Boolean, default: false },
  llmProvider:    { type: String, enum: ['gemini', 'claude', 'openai', 'groq', 'custom'], default: null },
  llmBaseUrl:     { type: String, default: null },
  llmModelName:   { type: String, default: null },
  llmApiKey:      { type: String, default: null },
  onboardingStep: { type: String, default: 'NONE' }
}, { timestamps: true });

export default mongoose.model('User', userSchema);
