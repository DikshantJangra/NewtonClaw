import { Telegraf } from 'telegraf';
import User from '../../models/User.js';
import { MyContext } from '../types.js';
import { UI_MESSAGES } from '../ui/messages.js';
import { KEYBOARDS } from '../ui/keyboards.js';
import { LLM_PROVIDERS, LlmProvider } from '../../services/llm/constants.js';

export const setupStartCommand = (bot: Telegraf<MyContext>) => {
  bot.command('start', async (ctx) => {
    const telegramId = ctx.from.id.toString();
    
    await User.findOneAndUpdate(
      { telegramId },
      { telegramId, firstName: ctx.from.first_name, onboardingStep: 'WAITING_FOR_PROVIDER', isConfigured: false },
      { upsert: true }
    );
    
    await ctx.reply(UI_MESSAGES.ONBOARDING_START, {
      parse_mode: 'HTML',
      reply_markup: KEYBOARDS.PROVIDERS.reply_markup
    });
  });

  bot.action('update_api_key', async (ctx) => {
    await User.findOneAndUpdate(
      { telegramId: ctx.from!.id.toString() },
      { onboardingStep: 'WAITING_FOR_PROVIDER', llmProvider: null, llmBaseUrl: null, llmModelName: null, llmApiKey: null, isConfigured: false }
    );
    await ctx.answerCbQuery();
    await ctx.reply(UI_MESSAGES.ONBOARDING_START, {
      parse_mode: 'HTML',
      reply_markup: KEYBOARDS.PROVIDERS.reply_markup
    });
  });

  bot.action('back_to_providers', async (ctx) => {
    await User.findOneAndUpdate(
      { telegramId: ctx.from!.id.toString() },
      { onboardingStep: 'WAITING_FOR_PROVIDER', llmProvider: null, llmBaseUrl: null, llmModelName: null, llmApiKey: null, isConfigured: false }
    );
    await ctx.answerCbQuery();
    await ctx.editMessageText(UI_MESSAGES.ONBOARDING_START, {
      parse_mode: 'HTML',
      reply_markup: KEYBOARDS.PROVIDERS.reply_markup
    });
  });

  bot.action('back_to_custom_url', async (ctx) => {
    await User.findOneAndUpdate(
      { telegramId: ctx.from!.id.toString() },
      { onboardingStep: 'WAITING_FOR_CUSTOM_URL', llmModelName: null, llmApiKey: null, isConfigured: false }
    );
    await ctx.answerCbQuery();
    await ctx.editMessageText(UI_MESSAGES.SELECT_CUSTOM, {
      parse_mode: 'HTML',
      reply_markup: KEYBOARDS.BACK_TO_PROVIDERS.reply_markup
    });
  });

  bot.action('back_to_custom_model', async (ctx) => {
    await User.findOneAndUpdate(
      { telegramId: ctx.from!.id.toString() },
      { onboardingStep: 'WAITING_FOR_CUSTOM_MODEL', llmApiKey: null, isConfigured: false }
    );
    await ctx.answerCbQuery();
    await ctx.editMessageText('✅ <b>Base URL saved.</b>\n\nNow, please reply with the exact <b>Model Name</b> you want to use\n(e.g., "llama-3.1-8b" or "mixtral-8x7b"):', {
      parse_mode: 'HTML',
      reply_markup: KEYBOARDS.BACK_TO_CUSTOM_URL.reply_markup
    });
  });

  bot.action(/select_llm_(.+)/, async (ctx) => {
    const providerId = ctx.match[1] as LlmProvider;
    const provider = LLM_PROVIDERS[providerId];
    const telegramId = ctx.from!.id.toString();
    
    if (!provider) return ctx.answerCbQuery('❌ Unsupported provider.');

    if (providerId === 'custom') {
      await User.findOneAndUpdate(
        { telegramId },
        { llmProvider: providerId, onboardingStep: 'WAITING_FOR_CUSTOM_URL', isConfigured: false }
      );
      await ctx.answerCbQuery();
      await ctx.editMessageText(UI_MESSAGES.SELECT_CUSTOM, {
        parse_mode: 'HTML',
        reply_markup: KEYBOARDS.BACK_TO_PROVIDERS.reply_markup
      });
    } else if (providerId === 'ollama') {
      // Ollama usually uses a default local URL and doesn't explicitly need an API key for the bot
      await User.findOneAndUpdate(
        { telegramId },
        { 
          llmProvider: providerId, 
          llmModelName: provider.defaultModel, 
          llmBaseUrl: provider.baseUrl, 
          llmApiKey: 'none', 
          onboardingStep: 'DONE', 
          isConfigured: true 
        }
      );
      await ctx.answerCbQuery('✅ Local Ollama selected');
      await ctx.editMessageText(UI_MESSAGES.ONBOARDING_DONE, { parse_mode: 'HTML' });
    } else {
      await User.findOneAndUpdate(
        { telegramId },
        { llmProvider: providerId, onboardingStep: 'WAITING_FOR_KEY', isConfigured: false }
      );
      await ctx.answerCbQuery();
      await ctx.editMessageText(UI_MESSAGES.SELECT_LLM(providerId), {
        parse_mode: 'HTML',
        reply_markup: KEYBOARDS.BACK_TO_PROVIDERS.reply_markup
      });
    }
  });

  // Catch all text messages for onboarding steps
  bot.on('text', async (ctx, next) => {
    const user = ctx.user; // Using middleware provided user
    if (!user) return next();

    if (user.onboardingStep === 'WAITING_FOR_CUSTOM_URL') {
      user.llmBaseUrl = ctx.message.text.trim();
      user.onboardingStep = 'WAITING_FOR_CUSTOM_MODEL';
      await user.save();
      await ctx.reply('✅ <b>Base URL saved.</b>\n\nNow, please reply with the exact <b>Model Name</b> you want to use\n(e.g., "llama-3.1-8b" or "mixtral-8x7b"):', {
        parse_mode: 'HTML',
        reply_markup: KEYBOARDS.BACK_TO_CUSTOM_URL.reply_markup
      });
      return;
    }

    if (user.onboardingStep === 'WAITING_FOR_CUSTOM_MODEL') {
      user.llmModelName = ctx.message.text.trim();
      user.onboardingStep = 'WAITING_FOR_KEY';
      await user.save();
      await ctx.reply('✅ <b>Model Name saved.</b>\n\nLastly, reply with your <b>API Key</b>.\n(If your local/custom endpoint doesn\'t require one, just reply with <code>none</code>)', {
        parse_mode: 'HTML',
        reply_markup: KEYBOARDS.BACK_TO_CUSTOM_MODEL.reply_markup
      });
      return;
    }

    if (user.onboardingStep === 'WAITING_FOR_KEY') {
      const apiKey = ctx.message.text.trim();
      
      user.llmApiKey = apiKey;
      user.onboardingStep = 'DONE';
      user.isConfigured = true;
      await user.save();

      try {
        await ctx.deleteMessage();
      } catch(e) {}

      await ctx.reply(UI_MESSAGES.ONBOARDING_DONE, { parse_mode: 'HTML' });
      return;
    }
    
    return next();
  });
};

