import { Telegraf } from 'telegraf';
import { executeToolForUser } from '../../services/mcp/clientFactory.js';
import { summarizeSchedule } from '../../services/llm/provider.js';
import { MyContext } from '../types.js';
import { UI_MESSAGES } from '../ui/messages.js';

export const setupScheduleCommand = (bot: Telegraf<MyContext>) => {
  bot.command('schedule', async (ctx) => {
    if (!ctx.user || !ctx.user.isConfigured) {
      return ctx.reply("⚠️ <b>Account not configured.</b> Please type /start to set up your AI Brain.", { parse_mode: 'HTML' });
    }

    const processingMsg = await ctx.reply("🔍 <b>Digging into the Newton Portal...</b>", { parse_mode: 'HTML' });
    await ctx.sendChatAction('typing');

    try {
      // 1. Fetch raw data securely via Multi-Tenant Factory
      const rawData = await executeToolForUser(ctx.user, "get_upcoming_schedule");
      
      await ctx.telegram.editMessageText(ctx.chat!.id, processingMsg.message_id, undefined, "🧠 <b>AI is formatting your schedule...</b>", { parse_mode: 'HTML' });

      // 2. LLM summarizing
      const formattedMessage = await summarizeSchedule(ctx.user, JSON.stringify(rawData));

      // 3. Final polished message
      await ctx.telegram.editMessageText(
        ctx.chat!.id, 
        processingMsg.message_id, 
        undefined, 
        formattedMessage, 
        { parse_mode: 'HTML' }
      );

    } catch (error: any) {
      console.error("Schedule Error:", error);
      const msg: string = error?.error?.message ?? error?.message ?? JSON.stringify(error).slice(0, 300);
      
      let errorResponse = UI_MESSAGES.ERROR_GENERIC;
      
      if (error?.code === 'invalid_api_key' || msg.includes('Invalid API Key')) {
          errorResponse = "❌ <b>Invalid API Key.</b> Please run /start to set a new one.";
      } else if (msg.includes("Authentication required") || msg.includes("401")) {
          errorResponse = "❌ <b>Your session expired.</b> Please type /login to reconnect.";
      } else if (error?.status === 429 || msg.includes("429") || msg.includes("Too Many Requests") || msg.includes("quota")) {
          errorResponse = "⚠️ <b>API Rate Limit!</b> Your AI key has hit its limit. Please wait or use /start to set a new key.";
      }

      await ctx.telegram.editMessageText(ctx.chat!.id, processingMsg.message_id, undefined, errorResponse, { parse_mode: 'HTML' });
    }
  });
};
