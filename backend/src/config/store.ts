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
  course_hash?: string | null;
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
  googleAuth?: {
    access_token?: string | null;
    refresh_token?: string | null;
    expiry_date?: number | null;
    calendar_id: string;
  };
  watchlist: {
    username: string;
    name: string;
    lastKnownXp: number;
    addedAt: string;
  }[];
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
  course_hash: null,
  llmProvider: null,
  llmApiKey: null,
  onboardingStep: 'NONE',
  cronPendingAssignments: {
    enabled: false,
    hoursBefore: 2
  },
  googleAuth: {
    calendar_id: 'primary'
  },
  watchlist: []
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

export const isGoogleAuthenticated = (): boolean => {
  const user = getLocalUser();
  return !!(user.googleAuth && user.googleAuth.refresh_token);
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

  // Handle nested update for googleAuth
  if (updates.googleAuth) {
    next.googleAuth = {
      ...(current.googleAuth || { calendar_id: 'primary' }),
      ...updates.googleAuth
    };
  }
  
  fs.writeFileSync(DB_PATH, JSON.stringify(next, null, 2));
  return next;
};

export const addRivalToWatchlist = (username: string, name: string): IUser => {
  const current = getLocalUser();
  const watchlist = current.watchlist || [];
  
  const cleanDbUsername = username.replace(/^@+/g, '').trim();
  const normalizedKey = cleanDbUsername.toLowerCase();

  // Check if already in watchlist
  if (watchlist.some(rival => rival.username.toLowerCase() === normalizedKey)) {
    return current;
  }

  const updatedWatchlist = [
    ...watchlist,
    {
      username: cleanDbUsername,
      name,
      lastKnownXp: 0,
      addedAt: new Date().toISOString()
    }
  ];

  return updateLocalUser({ watchlist: updatedWatchlist });
};

export const getRivals = (): IUser['watchlist'] => {
  return getLocalUser().watchlist || [];
};

export const updateWatchlistXp = (username: string, newXp: number): IUser => {
  const current = getLocalUser();
  const watchlist = current.watchlist || [];
  
  const updatedWatchlist = watchlist.map(rival => {
    if (rival.username === username) {
      return { ...rival, lastKnownXp: newXp };
    }
    return rival;
  });

  return updateLocalUser({ watchlist: updatedWatchlist });
};
export const removeRivalFromWatchlist = (username: string): IUser => {
  const current = getLocalUser();
  const watchlist = current.watchlist || [];
  const normalizedKey = username.replace(/^@+/g, '').trim().toLowerCase();
  
  const updatedWatchlist = watchlist.filter(rival => rival.username.toLowerCase() !== normalizedKey);
  return updateLocalUser({ watchlist: updatedWatchlist });
};
