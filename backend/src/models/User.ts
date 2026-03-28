import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  telegramId:     { type: String, required: true, unique: true },
  newtonEmail:    { type: String, unique: true, sparse: true },
  newtonUsername: { type: String, unique: true, sparse: true },
  firstName:      { type: String },
  accessToken:    { type: String, default: null },
  expiresAt:      { type: Number, default: null },
  isConfigured:   { type: Boolean, default: false },
  llmProvider:    { type: String, enum: ['ollama', 'openai', 'anthropic', 'gemini', 'groq', 'openrouter', 'nvidia', 'custom'], default: null },
  llmBaseUrl:     { type: String, default: null },
  llmModelName:   { type: String, default: null },
  llmApiKey:      { type: String, default: null },
  onboardingStep: { type: String, default: 'NONE' },
  cronPendingAssignments: {
    enabled: { type: Boolean, default: false },
    hoursBefore: { type: Number, default: 2 }
  }
}, { timestamps: true });

export default mongoose.model('User', userSchema);
