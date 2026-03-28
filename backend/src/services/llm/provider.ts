import { askBrain } from './brain.js';
import { LLM_PROVIDERS } from './constants.js';

/** Telegram schedule summarizer — uses the unified brain. */
export const summarizeSchedule = async (user: any, rawScheduleJson: string): Promise<string> => {
  if (!user.llmProvider || (!user.llmApiKey && user.llmProvider !== 'ollama')) {
    throw new Error('LLM not configured. Please run /start again to set up your AI key.');
  }

  const prompt = `
You are NewtonClaw, a premium academic companion for ${user.firstName || 'Student'}.
Below is the raw JSON data of their upcoming college schedule.

STRICT UI PROTOCOL (Telegram HTML):
1. Separate sections with: ━━━━━━━━━━━━━━━━━━━
2. Group by DATE (e.g., <b>📅 Monday, March 30</b>).
3. Use monospaced font for times: <code>[09:00 - 10:30]</code>.
4. Keep it punchy and efficiency-focused.

Raw Data: ${rawScheduleJson}
`.trim();

  const brainConfig = {
    provider: user.llmProvider,
    model: user.llmModelName || LLM_PROVIDERS[user.llmProvider as keyof typeof LLM_PROVIDERS]?.defaultModel || 'gpt-4o-mini',
    apiKey: user.llmApiKey,
    baseUrl: user.llmBaseUrl
  };

  const response = await askBrain(
    [{ role: 'user', content: prompt }], 
    [], 
    brainConfig, 
    user.llmProvider !== 'ollama'
  );

  return response.content || '';
};

