import { Telegraf } from 'telegraf';
import { processAgenticQuery, RateLimitError, InvalidApiKeyError, ContextSizeError } from '../../services/llm/agent.js';
import { MyContext } from '../types.js';
import { UI_MESSAGES } from '../ui/messages.js';
import { LLM_PROVIDERS, LlmProvider } from '../../services/llm/constants.js';

export const setupTextEvents = (bot: Telegraf<MyContext>) => {
  bot.on('text', async (ctx) => {
    if (ctx.message.text.startsWith('/')) return;

    if (!ctx.user || !ctx.user.isConfigured) {
      return ctx.reply("⚠️ <b>Account not configured.</b> Please type /start to set up your AI Brain.", { parse_mode: 'HTML' });
    }

    if (!ctx.user.accessToken || (ctx.user.expiresAt && ctx.user.expiresAt < Date.now() / 1000)) {
      return ctx.reply("🔒 <b>Session Expired.</b>\n\nYour Newton session has expired. Please type /login to re-authenticate.", { parse_mode: 'HTML' });
    }

    await ctx.sendChatAction('typing');
    const statusMsg = await ctx.reply(UI_MESSAGES.THINKING, { parse_mode: 'HTML' });

    try {
      const raw = await processAgenticQuery(ctx.user, ctx.message.text);
      // Telegram HTML only supports: b, i, u, s, code, pre, a, tg-spoiler
      const answer = raw.replace(/<\/?(?!b|i|u|s|code|pre|a|tg-spoiler)(\w+)[^>]*>/gi, '');
      await ctx.telegram.editMessageText(ctx.chat.id, statusMsg.message_id, undefined, answer, { parse_mode: 'HTML' });
    } catch (error: any) {
      console.error("Agentic Brain Error:", error);

      const providerId = (ctx.user?.llmProvider || 'openai') as LlmProvider;
      const providerName = LLM_PROVIDERS[providerId]?.name || providerId;
      let errorMessage = UI_MESSAGES.ERROR_GENERIC;

      if (error instanceof RateLimitError || error.message?.includes('Rate limit')) {
        errorMessage = UI_MESSAGES.ERROR_RATE_LIMIT(providerName, error.message);
      } else if (error instanceof InvalidApiKeyError || error.message?.toLowerCase().includes('authentication') || error.message?.toLowerCase().includes('api key')) {
        errorMessage = UI_MESSAGES.ERROR_INVALID_KEY(providerName);
      } else if (error instanceof ContextSizeError) {
        errorMessage = UI_MESSAGES.ERROR_CONTEXT_SIZE;
      }

      const replyMarkup = (error instanceof InvalidApiKeyError || error instanceof RateLimitError || error instanceof ContextSizeError || error.message?.includes('Rate limit'))
        ? { inline_keyboard: [[{ text: error instanceof ContextSizeError ? '⚙️ Update Setup' : '🔑 Update API Key', callback_data: 'update_api_key' }]] }
        : undefined;

      await ctx.telegram.editMessageText(
        ctx.chat.id, 
        statusMsg.message_id, 
        undefined, 
        errorMessage, 
        { 
          parse_mode: 'HTML', 
          reply_markup: replyMarkup 
        }
      );
    }
  });
};
