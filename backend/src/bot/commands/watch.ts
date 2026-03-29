import { Telegraf } from 'telegraf';
import { MyContext } from '../types.js';
import { addRivalToWatchlist } from '../../config/store.js';

/**
 * 👁️ /watch <username>
 * Adds a rival to the local-first hitlist directly from Telegram.
 */
export const setupWatchCommand = (bot: Telegraf<MyContext>) => {
  bot.command('watch', async (ctx) => {
    const text = ctx.message.text.split(' ');
    
    if (text.length < 2) {
      return ctx.replyWithHTML(
        "⚠️ <b>Usage:</b> <code>/watch username</code>\n\nExample: <code>/watch VikrantYadav</code>"
      );
    }

    const username = text[1].replace(/^@+/g, '').trim();

    const loadingMsg = await ctx.replyWithHTML("👀 <b>Scouting Newton School...</b>\n<i>Verifying target profile...</i>");

    try {
      const { fetchRawProfile } = await import('../../interfaces/newton-scraper.js');
      const profile = await fetchRawProfile(username);
      const name = profile.first_name ? `${profile.first_name} ${profile.last_name || ''}`.trim() : username;
      
      addRivalToWatchlist(username, name);
      
      await ctx.telegram.editMessageText(
        ctx.chat.id,
        loadingMsg.message_id,
        undefined,
        `👀 <b>Target Locked!</b>\n\nAdded <b>${name}</b> (<code>@${username}</code>) to your HITLIST.\nUse /compete to calculate the grind!`,
        { parse_mode: 'HTML' }
      );
    } catch (error: any) {
      await ctx.telegram.editMessageText(
        ctx.chat.id,
        loadingMsg.message_id,
        undefined,
        `❌ <b>Target Not Found:</b> Could not locate <code>@${username}</code> on Newton School. Recheck the username.`,
        { parse_mode: 'HTML' }
      );
    }
  });
};
