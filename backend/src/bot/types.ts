import { Context } from 'telegraf';
import { Document } from 'mongoose';

export interface IUser extends Document {
  telegramId: string;
  firstName?: string;
  accessToken?: string | null;
  expiresAt?: number | null;
  isConfigured: boolean;
  llmProvider: 'gemini' | 'claude' | 'openai' | 'groq' | 'custom' | null;
  llmBaseUrl?: string | null;
  llmModelName?: string | null;
  llmApiKey?: string | null;
  onboardingStep: string;
}

export interface MyContext extends Context {
  user?: IUser;
}
