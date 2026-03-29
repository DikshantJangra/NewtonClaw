import { Telegraf } from 'telegraf';
import { isGoogleAuthenticated } from '../../config/store.js';
import { performSync } from '../../core/calendar-sync.js';
import { MyContext } from '../types.js';

export const setupSyncCommand = (bot: Telegraf<MyContext>) => {
  bot.command('sync', async (ctx) => {
    if (!ctx.user || !ctx.user.isConfigured) {
      return ctx.reply("⚠️ <b>Account not configured.</b> Please run `npm run cli` to set up.", { parse_mode: 'HTML' });
    }

    if (!isGoogleAuthenticated()) {
      return ctx.reply("⚠️ <b>Google Calendar Not Linked</b>\n\nPlease open your laptop terminal, run <code>newtonclaw</code>, and type <code>/sync</code> to securely link your Google Account first.", { parse_mode: 'HTML' });
    }

    const processingMsg = await ctx.reply("🔄 <b>Syncing Newton Schedule to Google Calendar...</b>", { parse_mode: 'HTML' });
    await ctx.sendChatAction('typing');

    try {
      const stats = await performSync();
      const successMsg = `✅ <b>Sync Complete!</b>\n\n<b>Added/Updated:</b> ${stats.synced}\n<b>Skipped:</b> ${stats.skipped}\n<b>Errors:</b> ${stats.errors}\n\n<i>Check your Google Calendar!</i>`;
      
      await ctx.telegram.editMessageText(
        ctx.chat!.id, 
        processingMsg.message_id, 
        undefined, 
        successMsg, 
        { parse_mode: 'HTML' }
      );
    } catch (error: any) {
      console.error("Sync Error:", error);
      const msg: string = error?.message || "Unknown error occurred during sync.";
      
      await ctx.telegram.editMessageText(
        ctx.chat!.id, 
        processingMsg.message_id, 
        undefined, 
        `❌ <b>Sync Failed!</b>\n\n<code>${msg}</code>\n\nTry running /sync in the terminal for more details.`, 
        { parse_mode: 'HTML' }
      );
    }
  });
};
