import { Telegraf } from 'telegraf';
import { processAgenticQuery, RateLimitError, InvalidApiKeyError, ContextSizeError } from '../../services/llm/agent.js';
import { MyContext } from '../types.js';
import { UI_MESSAGES } from '../ui/messages.js';

export const setupTextEvents = (bot: Telegraf<MyContext>) => {
  bot.on('text', async (ctx) => {
    if (ctx.message.text.startsWith('/')) return;

    if (!ctx.user || !ctx.user.isConfigured) {
      return ctx.reply("⚠️ <b>Account not configured.</b> Please type /start to set up your AI Brain.", { parse_mode: 'HTML' });
    }

    await ctx.sendChatAction('typing');
    const statusMsg = await ctx.reply(UI_MESSAGES.THINKING, { parse_mode: 'HTML' });

    try {
      const answer = await processAgenticQuery(ctx.user, ctx.message.text);
      await ctx.telegram.editMessageText(ctx.chat.id, statusMsg.message_id, undefined, answer, { parse_mode: 'HTML' });
    } catch (error) {
      if (error instanceof RateLimitError) {
        await ctx.telegram.editMessageText(
          ctx.chat.id, statusMsg.message_id, undefined,
          UI_MESSAGES.ERROR_RATE_LIMIT,
          { parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: '🔑 Update API Key', callback_data: 'update_api_key' }]] } }
        );
        return;
      }
      if (error instanceof InvalidApiKeyError) {
        await ctx.telegram.editMessageText(
          ctx.chat.id, statusMsg.message_id, undefined,
          UI_MESSAGES.ERROR_INVALID_KEY,
          { parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: '🔑 Update API Key', callback_data: 'update_api_key' }]] } }
        );
        return;
      }
      if (error instanceof ContextSizeError) {
        await ctx.telegram.editMessageText(
          ctx.chat.id, statusMsg.message_id, undefined,
          UI_MESSAGES.ERROR_CONTEXT_SIZE,
          { parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: '⚙️ Update Setup', callback_data: 'update_api_key' }]] } }
        );
        return;
      }
      console.error("Agentic Brain Error:", error);
      await ctx.telegram.editMessageText(ctx.chat.id, statusMsg.message_id, undefined, UI_MESSAGES.ERROR_GENERIC, { parse_mode: 'HTML' });
    }
  });
};
