import { Telegraf } from 'telegraf';
import { MyContext } from '../types.js';
import { calculatePowerLevel } from '../../core/power-level.js';

/**
 * ⚡ /power <username>
 * Calculates the True Dev Power Level over Telegram.
 */
export const setupPowerCommand = (bot: Telegraf<MyContext>) => {
  bot.command('power', async (ctx) => {
    const text = ctx.message.text.split(' ');
    
    if (text.length < 2) {
      return ctx.replyWithHTML(
        "⚠️ <b>Usage:</b> <code>/power username</code>\n\nExample: <code>/power VikrantYadav</code>"
      );
    }

    const username = text[1].replace('@', '').trim();

    const loadingMsg = await ctx.replyWithHTML("⚡ <b>Calculating True Dev Power Level...</b>\n<i>Scouting external APIs...</i>");

    try {
      const power = await calculatePowerLevel(username);

      const message = `
      ⚡ <b>DEV POWER LEVEL</b> ⚡
━━━━━━━━━━━━━━━━━━
👤 <b>${power.name}</b> (@${power.username})

🍎 Newton XP:       <code>${power.newtonXp.toLocaleString()}</code>
💻 LeetCode Solved: <code>${power.leetcodeSolved.toLocaleString()}</code>
🐙 GitHub Repos:    <code>${power.githubRepos.toLocaleString()}</code>
----------------------------------
💥 <b>POWER SCORE:</b>     🔥 <code>${power.powerScore.toLocaleString()}</code> 🔥
━━━━━━━━━━━━━━━━━━`;

      await ctx.telegram.editMessageText(
        ctx.chat.id,
        loadingMsg.message_id,
        undefined,
        message.trim(),
        { parse_mode: 'HTML' }
      );
    } catch (error: any) {
      await ctx.telegram.editMessageText(
        ctx.chat.id,
        loadingMsg.message_id,
        undefined,
        `❌ <b>Scan Failed:</b> ${error.message}`,
        { parse_mode: 'HTML' }
      );
    }
  });
};
