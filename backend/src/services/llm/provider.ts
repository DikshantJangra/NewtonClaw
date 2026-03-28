import { GoogleGenerativeAI } from '@google/generative-ai';
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';

export const summarizeSchedule = async (user: any, rawScheduleJson: string) => {
  if (!user.llmProvider || !user.llmApiKey) {
    throw new Error('LLM not configured. Please run /start again to set up your API key.');
  }

  const prompt = `
    You are NewtonClaw, a premium academic companion for a student named ${user.firstName || 'Student'}.
    Below is the raw JSON data of their upcoming college schedule.
    
    STRICT UI PROTOCOL (Telegram HTML):
    1. Separate sections with: ━━━━━━━━━━━━━━━━━━━
    2. Group by DATE (e.g., <b>📅 Monday, March 30</b>).
    3. Use monospaced font for times: <code>[09:00 - 10:30]</code>.
    4. Keep it punchy and efficiency-focused. Do not just spit back the JSON.

    
    Raw Data: ${rawScheduleJson}
  `;

  if (user.llmProvider === 'gemini') {
    const genAI = new GoogleGenerativeAI(user.llmApiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash-lite" });
    const result = await model.generateContent(prompt);
    return result.response.text();
  } 
  else if (user.llmProvider === 'claude') {
    const anthropic = new Anthropic({ apiKey: user.llmApiKey });
    const msg = await anthropic.messages.create({
      model: "claude-3-haiku-20240307",
      max_tokens: 1000,
      messages: [{ role: "user", content: prompt }]
    });
    // @ts-ignore
    return msg.content[0].text;
  }
  else if (user.llmProvider === 'openai') {
    const openai = new OpenAI({ apiKey: user.llmApiKey });
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
    });
    return completion.choices[0].message.content || '';
  }
  else if (user.llmProvider === 'groq') {
    const openai = new OpenAI({ apiKey: user.llmApiKey, baseURL: 'https://api.groq.com/openai/v1' });
    const completion = await openai.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [{ role: "user", content: prompt }],
    });
    return completion.choices[0].message.content || '';
  }
  else if (user.llmProvider === 'custom') {
    const openai = new OpenAI({ 
      apiKey: user.llmApiKey === 'none' ? 'dummy-key' : user.llmApiKey, 
      baseURL: user.llmBaseUrl 
    });
    const completion = await openai.chat.completions.create({
      model: user.llmModelName || "default-model",
      messages: [{ role: "user", content: prompt }],
    });
    return completion.choices[0].message.content || '';
  }

  throw new Error(`Unsupported LLM provider: ${user.llmProvider}`);
};

export const getLlmClientForUser = (user: any): any => {
  if (user.llmProvider === 'openai') {
    return new OpenAI({ apiKey: user.llmApiKey });
  } else if (user.llmProvider === 'groq') {
    return new OpenAI({ apiKey: user.llmApiKey, baseURL: 'https://api.groq.com/openai/v1' });
  } else if (user.llmProvider === 'custom') {
    return new OpenAI({ 
      apiKey: user.llmApiKey === 'none' ? 'dummy-key' : user.llmApiKey, 
      baseURL: user.llmBaseUrl 
    });
  } else if (user.llmProvider === 'gemini') {
    return new OpenAI({ apiKey: user.llmApiKey, baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/' });
  } else {
    throw new Error(`Agent tool calling is currently adapted to OpenAI formats. ${user.llmProvider} requires a native adapter.`);
  }
};

export const getModelForUser = (user: any): string => {
  if (user.llmModelName && user.llmModelName.trim() !== '') {
    return user.llmModelName;
  }
  
  if (user.llmProvider === 'openai') return 'gpt-4o-mini';
  if (user.llmProvider === 'groq') return 'llama-3.3-70b-versatile';
  if (user.llmProvider === 'gemini') return 'gemini-2.0-flash-lite';
  if (user.llmProvider === 'claude') return 'claude-3-haiku-20240307';
  
  return 'gpt-4o-mini';
};
