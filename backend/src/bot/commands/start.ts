import { Telegraf } from 'telegraf';
import User from '../../models/User.js';

export const setupStartCommand = (bot: Telegraf) => {
  const getProvidersKeyboard = () => ({
    inline_keyboard: [
      [{ text: 'Google Gemini (Free/Pro)', callback_data: 'select_llm_gemini' }],
      [{ text: 'Anthropic Claude', callback_data: 'select_llm_claude' }],
      [{ text: 'OpenAI (ChatGPT)', callback_data: 'select_llm_openai' }],
      [{ text: 'Groq', callback_data: 'select_llm_groq' }],
      [{ text: 'Custom / Self-Hosted', callback_data: 'select_llm_custom' }]
    ]
  });

  bot.command('start', async (ctx) => {
    const telegramId = ctx.from.id.toString();
    
    await User.findOneAndUpdate(
      { telegramId },
      { telegramId, firstName: ctx.from.first_name, onboardingStep: 'WAITING_FOR_PROVIDER' },
      { upsert: true }
    );
    
    await ctx.reply('Welcome to NewtonClaw! 🦅\n\nBefore we connect your college account, please choose your preferred AI Brain:', {
      reply_markup: getProvidersKeyboard()
    });
  });

  bot.action('back_to_providers', async (ctx) => {
    const telegramId = ctx.from!.id.toString();
    await User.findOneAndUpdate(
      { telegramId },
      { onboardingStep: 'WAITING_FOR_PROVIDER', llmProvider: null, llmBaseUrl: null, llmModelName: null, llmApiKey: null }
    );
    await ctx.answerCbQuery();
    await ctx.editMessageText('Welcome to NewtonClaw! 🦅\n\nBefore we connect your college account, please choose your preferred AI Brain:', {
      reply_markup: getProvidersKeyboard()
    });
  });

  bot.action('back_to_custom_url', async (ctx) => {
    const telegramId = ctx.from!.id.toString();
    await User.findOneAndUpdate(
      { telegramId },
      { onboardingStep: 'WAITING_FOR_CUSTOM_URL', llmModelName: null, llmApiKey: null }
    );
    await ctx.answerCbQuery();
    await ctx.editMessageText(`You selected CUSTOM.\n\nPlease reply with your Endpoint Base URL\n(e.g., http://localhost:11434/v1 or https://api.together.xyz/v1):`, {
      reply_markup: { inline_keyboard: [[{ text: '⬅️ Back to Providers', callback_data: 'back_to_providers' }]] }
    });
  });

  bot.action('back_to_custom_model', async (ctx) => {
    const telegramId = ctx.from!.id.toString();
    await User.findOneAndUpdate(
      { telegramId },
      { onboardingStep: 'WAITING_FOR_CUSTOM_MODEL', llmApiKey: null }
    );
    await ctx.answerCbQuery();
    await ctx.editMessageText('✅ Base URL saved.\n\nNow, please reply with the exact Model Name you want to use\n(e.g., "llama-3.1-8b" or "mixtral-8x7b"):', {
      reply_markup: { inline_keyboard: [[{ text: '⬅️ Back to Base URL', callback_data: 'back_to_custom_url' }]] }
    });
  });

  bot.action(/select_llm_(.+)/, async (ctx) => {
    const provider = ctx.match[1];
    const telegramId = ctx.from!.id.toString();
    
    if (provider === 'custom') {
      await User.findOneAndUpdate(
        { telegramId },
        { llmProvider: provider, onboardingStep: 'WAITING_FOR_CUSTOM_URL' }
      );
      await ctx.answerCbQuery();
      await ctx.editMessageText(`You selected CUSTOM.\n\nPlease reply with your Endpoint Base URL\n(e.g., http://localhost:11434/v1 or https://api.together.xyz/v1):`, {
        reply_markup: { inline_keyboard: [[{ text: '⬅️ Back to Providers', callback_data: 'back_to_providers' }]] }
      });
    } else {
      await User.findOneAndUpdate(
        { telegramId },
        { llmProvider: provider, onboardingStep: 'WAITING_FOR_KEY' }
      );
      await ctx.answerCbQuery();
      await ctx.editMessageText(`You selected ${provider.toUpperCase()}.\n\nPlease reply to this message with your API Key.\n\n(We do not store this on our servers, it runs locally in your personal bot instance)`, {
        reply_markup: { inline_keyboard: [[{ text: '⬅️ Back to Providers', callback_data: 'back_to_providers' }]] }
      });
    }
  });

  // Catch all text messages to act as the global state machine input
  bot.on('text', async (ctx, next) => {
    const telegramId = ctx.from.id.toString();
    const user = await User.findOne({ telegramId });

    if (user && user.onboardingStep === 'WAITING_FOR_CUSTOM_URL') {
      user.llmBaseUrl = ctx.message.text.trim();
      user.onboardingStep = 'WAITING_FOR_CUSTOM_MODEL';
      await user.save();
      await ctx.reply('✅ Base URL saved.\n\nNow, please reply with the exact Model Name you want to use\n(e.g., "llama-3.1-8b" or "mixtral-8x7b"):', {
        reply_markup: { inline_keyboard: [[{ text: '⬅️ Back to Base URL', callback_data: 'back_to_custom_url' }]] }
      });
      return;
    }

    if (user && user.onboardingStep === 'WAITING_FOR_CUSTOM_MODEL') {
      user.llmModelName = ctx.message.text.trim();
      user.onboardingStep = 'WAITING_FOR_KEY';
      await user.save();
      await ctx.reply('✅ Model Name saved.\n\nLastly, reply with your API Key.\n(If your local/custom endpoint doesn\'t require one, just reply with "none")', {
        reply_markup: { inline_keyboard: [[{ text: '⬅️ Back to Model Name', callback_data: 'back_to_custom_model' }]] }
      });
      return;
    }

    if (user && user.onboardingStep === 'WAITING_FOR_KEY') {
      const apiKey = ctx.message.text.trim();
      
      user.llmApiKey = apiKey;
      user.onboardingStep = 'DONE';
      await user.save();

      // Ensure the key is not left hanging in chat history if possible
      try {
        await ctx.deleteMessage();
      } catch(e) {}

      await ctx.reply('✅ Setup Complete!\n\nYour AI Brain is securely configured. Type /login to connect your Newton School account and start using NewtonClaw.');
      return;
    }
    
    return next();
  });
};
