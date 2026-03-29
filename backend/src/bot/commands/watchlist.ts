import { Telegraf } from 'telegraf';
import { MyContext } from '../types.js';
import { getRivals } from '../../config/store.js';

/**
 * 📋 /watchlist
 * Shows the user's current hitlist / watch list of rivals.
 */
export const setupWatchlistCommand = (bot: Telegraf<MyContext>) => {
  bot.command('watchlist', async (ctx) => {
    try {
      const rivals = getRivals();
      
      if (!rivals || rivals.length === 0) {
        return ctx.replyWithHTML(
          "📋 <b>YOUR HITLIST IS EMPTY</b>\n\nYou aren't watching any rivals. Use <code>/watch username</code> to add someone to your list!"
        );
      }

      let message = "📋 <b>YOUR HITLIST</b>\n━━━━━━━━━━━━━━━━━━\n";
      
      // Sort rivals by XP descending if possible, or just list them
      [...rivals].sort((a, b) => (b.lastKnownXp || 0) - (a.lastKnownXp || 0)).forEach((rival, index) => {
        const xpStr = rival.lastKnownXp ? `<code>${rival.lastKnownXp.toLocaleString()} XP</code>` : '<i>Tracking...</i>';
        message += `<b>${index + 1}.</b> ${rival.name} (@${rival.username})\n       ${xpStr}\n`;
      });
      
      message += "━━━━━━━━━━━━━━━━━━\n<i>Tip: Use /compete to calculate the grind!</i>";

      return ctx.replyWithHTML(message);
    } catch (error: any) {
      return ctx.replyWithHTML(`❌ <b>Failed to fetch watchlist:</b> ${error.message}`);
    }
  });
};
