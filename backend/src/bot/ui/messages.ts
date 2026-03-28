import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ASSETS = {
  DASHBOARD_BANNER: path.join(__dirname, '../../../assets/nClaw.png')
};

export const UI_MESSAGES = {
  GREETING: (name: string) => `🤖 <b>NewtonClaw: Newton in your claws</b>\n\nWelcome back, <b>${name}</b>! I'm ready to assist you today. What would you like to focus on?\n\nYou can interact with me using the dashboard below, or simply ask me a question in plain English.`,
  
  ONBOARDING_START: `🫴 <b>Welcome to NewtonClaw!</b>\n\nI’m an AI-powered companion designed to supercharge your Newton School experience. Let's get you set up in less than 60 seconds.\n\n<b>Step 1:</b> Please select your preferred AI Brain:`,
  
  SELECT_LLM: (provider: string) => `✅ <b>Selected: ${provider.toUpperCase()} Brain</b>\n\nTo ensure your privacy and data security, NewtonClaw runs in your personal cloud. Please provide your API Key below.\n\n<i>(Note: This key is used locally and never stored on our central servers)</i>`,
  
  SELECT_CUSTOM: `⚙️ <b>Advanced Setup: Custom Endpoint</b>\n\nYou've chosen to use a custom or self-hosted AI provider. This is perfect for local LLMs or specific model providers.\n\n<b>Please reply with your Endpoint Base URL:</b>\n(e.g., <code>https://api.together.xyz/v1</code>)`,
  
  ONBOARDING_DONE: `⚙️ <b>Setup Complete!</b>\n\nYour AI Brain is now firing on all cylinders. \n\n<b>Next Step:</b> Type /login to securely connect your Newton School portal and synchronize your schedule.`,
  
  ERROR_GENERIC: `⚠️ <b>Something went sideways!</b>\n\nI encountered an unexpected error. Please try again or check your configuration settings.`,
  
  ERROR_RATE_LIMIT: `🚫 <b>Rate Limit Reached</b>\n\nYour API key has hit its daily token limit.\n\n<b>Options:</b>\n• Upgrade your plan at your provider's billing page\n• Or swap in a fresh API key below`,

  ERROR_INVALID_KEY: `🔴 <b>Broken API Key</b>\n\nYour API key was rejected by the provider. Please update it to continue.`,

  ERROR_CONTEXT_SIZE: `🧠 <b>Model Context Too Small</b>\n\nYour model doesn't have enough context window to handle this request.\n\n<b>Fix:</b> Switch to a larger model (e.g. <code>llama3.2:3b</code> or higher) and update your setup below.`,
  
  THINKING: `🧠 <b>Thinking...</b>`,
};

export const DASHBOARD_ACTIONS = {
  action_today: {
    loading: "🗓️ <b>Preparing your daily schedule...</b>",
    prompt: "Use get_upcoming_schedule, get_assignments, and get_question_of_the_day to give me a full briefing for today."
  },
  action_catchup: {
    loading: "📻 <b>Summarizing recent lectures...</b>",
    prompt: "Use get_upcoming_schedule and get_assignments to catch me up on recent lectures and missed deadlines."
  },
  action_drill: {
    loading: "⚔️ <b>Crafting your next challenge...</b>",
    prompt: "Use get_question_of_the_day or generate a quiz based on course data to challenge me."
  },
  action_snipe: {
    loading: "🔭 <b>Calculating rank opportunities...</b>",
    prompt: "Use get_leaderboard logic to show my rank and climb strategy."
  }
};
