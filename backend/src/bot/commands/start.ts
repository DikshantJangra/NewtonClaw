import { Telegraf } from 'telegraf';
import { getLocalUser, updateLocalUser } from '../../config/store.js';
import { MyContext } from '../types.js';
import { UI_MESSAGES } from '../ui/messages.js';
import { KEYBOARDS } from '../ui/keyboards.js';
import { LLM_PROVIDERS, LlmProvider } from '../../services/llm/constants.js';

export const setupStartCommand = (bot: Telegraf<MyContext>) => {
  bot.command('start', async (ctx) => {
    const telegramId = ctx.from.id.toString();
    const user = getLocalUser();

    if (user.isConfigured && user.llmProvider) {
        // If already configured in CLI, just link the ID and welcome!
        updateLocalUser({ 
            telegramId, 
            firstName: ctx.from.first_name,
            onboardingStep: 'DONE'
        });
        
        await ctx.reply(`<b>NEURAL UPLINK SYNC SUCCESSFUL</b>\n\nWelcome back, <b>${ctx.from.first_name}</b>. I have synchronized your terminal configuration.\n\nI am ready to assist you here on mobile. Type /menu to open your dashboard or just ask me a question.`, {
            parse_mode: 'HTML'
        });
        return;
    }
    
    updateLocalUser({ 
        telegramId, 
        firstName: ctx.from.first_name, 
        onboardingStep: 'WAITING_FOR_PROVIDER', 
        isConfigured: false 
    });
    
    await ctx.reply(UI_MESSAGES.ONBOARDING_START, {
      parse_mode: 'HTML',
      reply_markup: KEYBOARDS.PROVIDERS.reply_markup
    });
  });

  bot.action('update_api_key', async (ctx) => {
    updateLocalUser({ 
        onboardingStep: 'WAITING_FOR_PROVIDER', 
        llmProvider: null, 
        llmBaseUrl: null, 
        llmModelName: null, 
        llmApiKey: null, 
        isConfigured: false 
    });
    await ctx.answerCbQuery();
    await ctx.reply(UI_MESSAGES.ONBOARDING_START, {
      parse_mode: 'HTML',
      reply_markup: KEYBOARDS.PROVIDERS.reply_markup
    });
  });

  bot.action('back_to_providers', async (ctx) => {
    updateLocalUser({ 
        onboardingStep: 'WAITING_FOR_PROVIDER', 
        llmProvider: null, 
        llmBaseUrl: null, 
        llmModelName: null, 
        llmApiKey: null, 
        isConfigured: false 
    });
    await ctx.answerCbQuery();
    await ctx.editMessageText(UI_MESSAGES.ONBOARDING_START, {
      parse_mode: 'HTML',
      reply_markup: KEYBOARDS.PROVIDERS.reply_markup
    });
  });

  bot.action('back_to_custom_url', async (ctx) => {
    updateLocalUser({ 
        onboardingStep: 'WAITING_FOR_CUSTOM_URL', 
        llmModelName: null, 
        llmApiKey: null, 
        isConfigured: false 
    });
    await ctx.answerCbQuery();
    await ctx.editMessageText(UI_MESSAGES.SELECT_CUSTOM, {
      parse_mode: 'HTML',
      reply_markup: KEYBOARDS.BACK_TO_PROVIDERS.reply_markup
    });
  });

  bot.action('back_to_custom_model', async (ctx) => {
    updateLocalUser({ 
        onboardingStep: 'WAITING_FOR_CUSTOM_MODEL', 
        llmApiKey: null, 
        isConfigured: false 
    });
    await ctx.answerCbQuery();
    await ctx.editMessageText('✅ <b>Base URL saved.</b>\n\nNow, please reply with the exact <b>Model Name</b> you want to use\n(e.g., "llama-3.1-8b" or "mixtral-8x7b"):', {
      parse_mode: 'HTML',
      reply_markup: KEYBOARDS.BACK_TO_CUSTOM_URL.reply_markup
    });
  });

  bot.action(/select_llm_(.+)/, async (ctx) => {
    const providerId = ctx.match[1] as LlmProvider;
    const provider = LLM_PROVIDERS[providerId];
    
    if (!provider) return ctx.answerCbQuery('❌ Unsupported provider.');

    if (providerId === 'custom') {
      updateLocalUser({ 
          llmProvider: providerId, 
          onboardingStep: 'WAITING_FOR_CUSTOM_URL', 
          isConfigured: false 
      });
      await ctx.answerCbQuery();
      await ctx.editMessageText(UI_MESSAGES.SELECT_CUSTOM, {
        parse_mode: 'HTML',
        reply_markup: KEYBOARDS.BACK_TO_PROVIDERS.reply_markup
      });
    } else if (providerId === 'ollama') {
      // Ollama usually uses a default local URL and doesn't explicitly need an API key for the bot
      updateLocalUser({ 
          llmProvider: providerId, 
          llmModelName: provider.defaultModel, 
          llmBaseUrl: provider.baseUrl, 
          llmApiKey: 'none', 
          onboardingStep: 'DONE', 
          isConfigured: true 
      });
      await ctx.answerCbQuery('✅ Local Ollama selected');
      await ctx.editMessageText(UI_MESSAGES.ONBOARDING_DONE, { parse_mode: 'HTML' });
    } else {
      updateLocalUser({ 
          llmProvider: providerId, 
          onboardingStep: 'WAITING_FOR_KEY', 
          isConfigured: false 
      });
      await ctx.answerCbQuery();
      await ctx.editMessageText(UI_MESSAGES.SELECT_LLM(providerId), {
        parse_mode: 'HTML',
        reply_markup: KEYBOARDS.BACK_TO_PROVIDERS.reply_markup
      });
    }
  });

  // Catch all text messages for onboarding steps
  bot.on('text', async (ctx, next) => {
    const user = getLocalUser(); // Always fetch fresh state
    if (!user || user.onboardingStep === 'NONE' || user.onboardingStep === 'DONE') return next();

    if (user.onboardingStep === 'WAITING_FOR_CUSTOM_URL') {
      const llmBaseUrl = ctx.message.text.trim();
      updateLocalUser({ 
          llmBaseUrl, 
          onboardingStep: 'WAITING_FOR_CUSTOM_MODEL' 
      });
      await ctx.reply('✅ <b>Base URL saved.</b>\n\nNow, please reply with the exact <b>Model Name</b> you want to use\n(e.g., "llama-3.1-8b" or "mixtral-8x7b"):', {
        parse_mode: 'HTML',
        reply_markup: KEYBOARDS.BACK_TO_CUSTOM_URL.reply_markup
      });
      return;
    }

    if (user.onboardingStep === 'WAITING_FOR_CUSTOM_MODEL') {
      const llmModelName = ctx.message.text.trim();
      updateLocalUser({ 
          llmModelName, 
          onboardingStep: 'WAITING_FOR_KEY' 
      });
      await ctx.reply('✅ <b>Model Name saved.</b>\n\nLastly, reply with your <b>API Key</b>.\n(If your local/custom endpoint doesn\'t require one, just reply with <code>none</code>)', {
        parse_mode: 'HTML',
        reply_markup: KEYBOARDS.BACK_TO_CUSTOM_MODEL.reply_markup
      });
      return;
    }

    if (user.onboardingStep === 'WAITING_FOR_KEY') {
      const apiKey = ctx.message.text.trim();
      
      updateLocalUser({ 
          llmApiKey: apiKey, 
          onboardingStep: 'DONE', 
          isConfigured: true 
      });

      try {
        await ctx.deleteMessage();
      } catch(e) {}

      await ctx.reply(UI_MESSAGES.ONBOARDING_DONE, { parse_mode: 'HTML' });
      return;
    }
    
    return next();
  });
};

