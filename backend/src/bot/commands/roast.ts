import { Telegraf } from 'telegraf';
import { MyContext } from '../types.js';
import { generateProfileReview } from '../../core/ai-reviewer.js';
import { sanitizeForTelegram } from '../ui/formatters.js';

/**
 * 🔥 /roast <username>
 * Brutally roasts a student's profile utilizing LLM over Telegram.
 */
export const setupRoastCommand = (bot: Telegraf<MyContext>) => {
  bot.command('roast', async (ctx) => {
    const text = ctx.message.text.split(' ');
    
    if (text.length < 2) {
      return ctx.replyWithHTML(
        "⚠️ <b>Usage:</b> <code>/roast username</code>\n\nExample: <code>/roast VikrantYadav</code>"
      );
    }

    const username = text[1].replace('@', '').trim();

    const loadingMsg = await ctx.replyWithHTML("🔥 <b>Heating up the newton...</b>\n<i>Parsing profile...</i>");

    try {
      const roast = await generateProfileReview(username, 'roast');

      // Add flair and sanitize for HTML parse mode in Telegram
      const message = `🔥 <b>BRUTAL ROAST FOR @${username}</b> 🔥\n\n${sanitizeForTelegram(roast)}`;

      try {
          await ctx.telegram.editMessageText(
            ctx.chat.id,
            loadingMsg.message_id,
            undefined,
            message,
            { parse_mode: 'HTML' }
          );
      } catch (e: any) {
          // Fallback if HTML throws parsing errors in Telegram wrapper
          await ctx.telegram.editMessageText(
            ctx.chat.id,
            loadingMsg.message_id,
            undefined,
            `🔥 <b>BRUTAL ROAST FOR @${username}</b> 🔥\n\n${roast.replace(/<[^>]*>?/gm, '')}`
          );
      }
    } catch (error: any) {
      await ctx.telegram.editMessageText(
        ctx.chat.id,
        loadingMsg.message_id,
        undefined,
        `❌ <b>Roast Failed:</b> ${error.message}`,
        { parse_mode: 'HTML' }
      );
    }
  });
};
