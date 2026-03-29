import { Telegraf } from 'telegraf';
import { MyContext } from '../types.js';
import { generateProfileReview } from '../../core/ai-reviewer.js';
import { sanitizeForTelegram } from '../ui/formatters.js';

/**
 * 📚 /review <username>
 * Constructive, deep-dive AI profile review of a student over Telegram.
 */
export const setupReviewCommand = (bot: Telegraf<MyContext>) => {
  bot.command('review', async (ctx) => {
    const text = ctx.message.text.split(' ');
    
    if (text.length < 2) {
      return ctx.replyWithHTML(
        "⚠️ <b>Usage:</b> <code>/review username</code>\n\nExample: <code>/review VikrantYadav</code>"
      );
    }

    const username = text[1].replace('@', '').trim();

    const loadingMsg = await ctx.replyWithHTML("📚 <b>Newton is reviewing your profile...</b>\n<i>Parsing data...</i>");

    try {
      const review = await generateProfileReview(username, 'review');

      // Add flair and sanitize for HTML parse mode in Telegram
      const message = `📚 <b>AI PROFILE REVIEW FOR @${username}</b>\n\n${sanitizeForTelegram(review)}`;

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
            `📚 <b>AI PROFILE REVIEW FOR @${username}</b>\n\n${review.replace(/<[^>]*>?/gm, '')}`
          );
      }
    } catch (error: any) {
      await ctx.telegram.editMessageText(
        ctx.chat.id,
        loadingMsg.message_id,
        undefined,
        `❌ <b>Review Failed:</b> ${error.message}`,
        { parse_mode: 'HTML' }
      );
    }
  });
};
