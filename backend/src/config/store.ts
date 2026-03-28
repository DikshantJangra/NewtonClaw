import fs from 'fs';
import os from 'os';
import path from 'path';

export interface IUser {
  telegramId: string;
  newtonEmail?: string | null;
  newtonUsername?: string | null;
  firstName?: string;
  accessToken?: string | null;
  expiresAt?: number | null;
  isConfigured: boolean;
  llmProvider: 'gemini' | 'claude' | 'openai' | 'groq' | 'custom' | 'ollama' | 'anthropic' | 'openrouter' | 'nvidia' | null;
  llmBaseUrl?: string | null;
  llmModelName?: string | null;
  llmApiKey?: string | null;
  telegramBotToken?: string | null;
  onboardingStep: string;
  cronPendingAssignments: {
    enabled: boolean;
    hoursBefore: number;
  };
}

const CONFIG_DIR = path.join(os.homedir(), '.newtonclaw');
const DB_PATH = path.join(CONFIG_DIR, 'config.json');

// Ensure the directory exists
if (!fs.existsSync(CONFIG_DIR)) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
}

const DEFAULT_USER: IUser = {
  telegramId: '',
  isConfigured: false,
  llmProvider: null,
  llmApiKey: null,
  onboardingStep: 'NONE',
  cronPendingAssignments: {
    enabled: false,
    hoursBefore: 2
  }
};

export const getLocalUser = (): IUser => {
  if (!fs.existsSync(DB_PATH)) {
    return { ...DEFAULT_USER };
  }
  try {
    const data = fs.readFileSync(DB_PATH, 'utf-8');
    return { ...DEFAULT_USER, ...JSON.parse(data) };
  } catch (error) {
    console.error('Error reading local user store:', error);
    return { ...DEFAULT_USER };
  }
};

export const updateLocalUser = (updates: Partial<IUser>): IUser => {
  const current = getLocalUser();
  const next = { ...current, ...updates };
  
  // Handle nested update for cronPendingAssignments
  if (updates.cronPendingAssignments) {
    next.cronPendingAssignments = {
      ...current.cronPendingAssignments,
      ...updates.cronPendingAssignments
    };
  }
  
  fs.writeFileSync(DB_PATH, JSON.stringify(next, null, 2));
  return next;
};
