import path from 'path';
import { fileURLToPath } from 'url';
import { LLM_PROVIDERS, LlmProvider } from '../../services/llm/constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const ASSETS = {
  DASHBOARD_BANNER: path.join(__dirname, '../../../assets/nClaw.png')
};

export const UI_MESSAGES = {
  GREETING: (name: string) => {
    const WITTY_QUIPS = [
        "Claws online... claws > laws.",
        "NewtonClaw is clawing into action... hide your apples.",
        "Force = mass × CLAWceleration.",
        "Calculating forces... reality is being gently scratched.",
        "Sharpening claws... obeying physics (mostly)."
    ];
    const quip = WITTY_QUIPS[Math.floor(Math.random() * WITTY_QUIPS.length)];
    return `<b>NewtonClaw: Newton in your claws</b>\n\n<i>"${quip}"</i>\n\nWelcome back, <b>${name}</b>. I am ready to assist you today. What would you like to focus on?\n\nYou can interact with me using the dashboard below, or simply ask me a question in plain English. Type /menu to open your dashboard.`;
  },
  
  ONBOARDING_START: `<b>Welcome to NewtonClaw!</b>\n\nI am an AI-powered companion designed to assist your Newton School experience. Let's get you set up.\n\n<b>Step 1:</b> Please select your preferred AI Brain:`,
  
  SELECT_LLM: (providerId: LlmProvider) => {
    const info = LLM_PROVIDERS[providerId];
    return `✅ <b>Selected: ${info.name}</b>\n\n${info.description}\n\nTo ensure your privacy, NewtonClaw uses your personal API key. Please provide it below.\n\n<i>(Note: This key is used locally for your requests and never shared)</i>`;
  },
  
  SELECT_CUSTOM: `<b>Advanced Setup: Custom Endpoint</b>\n\nYou have chosen to use a custom or self-hosted AI provider.\n\n<b>Please reply with your Endpoint Base URL:</b>\n(e.g., <code>https://api.together.xyz/v1</code>)`,
  
  ONBOARDING_DONE: `<b>Setup Complete!</b>\n\nYour AI Brain is now firing on all cylinders.\n\n<b>Next Step:</b> Type /login to securely connect your Newton School portal and synchronize your schedule.`,
  
  ERROR_GENERIC: `[!] <b>Something went sideways!</b>\n\nI encountered an unexpected error. Please try again or check your configuration settings.`,
  
  ERROR_RATE_LIMIT: (providerName: string, detail?: string) => `[!] <b>${providerName} Rate Limit Reached</b>\n\n${detail || 'Your API key has hit its daily token limit.'}\n\n<b>Options:</b>\n• Switch to another provider (Ollama is free!)\n• Or swap in a fresh API key below`,
  
  ERROR_INVALID_KEY: (providerName: string) => `[!] <b>Broken ${providerName} Key</b>\n\nYour API key was rejected. Please update it to continue.`,
  
  ERROR_CONTEXT_SIZE: `[!] <b>Model Context Too Small</b>\n\nYour model doesn't have enough context window to handle this request.`,
  
  THINKING: `<b>Thinking...</b>`,
  
  CRON_SETUP: (enabled: boolean, hours: number) => `<b>NewtonClaw Proactive Suite</b>\n\nI can proactively monitor your portal and alert you before deadlines hit.\n\n<b>Status:</b> ${enabled ? '[ENABLED]' : '[DISABLED]'}\n<b>Threshold:</b> ${hours} hours before deadline\n\nConfigure your background alerts below:`,
  CRON_UPDATED: `<b>Settings Saved!</b>\n\nYour background monitor has been updated.`,
  
  LOGOUT_CONFIRM: `<b>Logout Confirmation</b>\n\nAre you sure you want to logout? This will wipe your Newton School access tokens from our session.\n\n<b>Note:</b> Your AI Provider settings (API Keys) will remain saved.`,
  LOGOUT_SUCCESS: `<b>Logged Out Successfully</b>\n\nYour Newton School session has been wiped. Type /login when you're ready to sync again.`,
};

export const DASHBOARD_ACTIONS = {
  action_today: {
    loading: "<b>Preparing your daily schedule...</b>",
    prompt: "Use get_upcoming_schedule, get_assignments, and get_question_of_the_day to give me a full briefing for today."
  },
  action_catchup: {
    loading: "<b>Summarizing recent lectures...</b>",
    prompt: "Use get_upcoming_schedule and get_assignments to catch me up on recent lectures and missed deadlines."
  },
  action_drill: {
    loading: "<b>Crafting your next challenge...</b>",
    prompt: "Use get_question_of_the_day or generate a quiz based on course data to challenge me."
  },
  action_snipe: {
    loading: "<b>Calculating rank opportunities...</b>",
    prompt: "Use get_leaderboard logic to show my rank and climb strategy."
  }
};
