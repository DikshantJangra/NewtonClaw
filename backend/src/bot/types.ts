import { Context } from 'telegraf';
import { Document } from 'mongoose';

export interface IUser extends Document {
  telegramId: string;
  newtonEmail?: string | null;
  newtonUsername?: string | null;
  firstName?: string;
  accessToken?: string | null;
  expiresAt?: number | null;
  isConfigured: boolean;
  llmProvider: 'gemini' | 'claude' | 'openai' | 'groq' | 'custom' | null;
  llmBaseUrl?: string | null;
  llmModelName?: string | null;
  llmApiKey?: string | null;
  onboardingStep: string;
  cronPendingAssignments: {
    enabled: boolean;
    hoursBefore: number;
  };
}

export interface MyContext extends Context {
  user?: IUser;
}
