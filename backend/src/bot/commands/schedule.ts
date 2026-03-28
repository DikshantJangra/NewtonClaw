import { Telegraf } from 'telegraf';
import User from '../../models/User.js';
import { executeToolForUser } from '../../services/mcp/clientFactory.js';
import { summarizeSchedule } from '../../services/llm/provider.js';

export const setupScheduleCommand = (bot: Telegraf) => {
  bot.command('schedule', async (ctx) => {
    const telegramId = ctx.from.id.toString();
    
    // 1. Fetch user from DB
    const user = await User.findOne({ telegramId });
    if (!user || !user.isConfigured) {
      return ctx.reply("⚠️ You need to log in first! Type /login");
    }

    const processingMsg = await ctx.reply("🔍 Digging into the Newton Portal...");

    try {
      // 2. Fetch raw data securely via our new Multi-Tenant Factory
      const rawData = await executeToolForUser(user, "get_upcoming_schedule");
      
      await ctx.telegram.editMessageText(ctx.chat.id, processingMsg.message_id, undefined, "🧠 AI is formatting your schedule...");

      // 3. Make the LLM format it beautifully
      // The MCP returns an array of content blocks, we stringify it for the LLM
      const formattedMessage = await summarizeSchedule(user, JSON.stringify(rawData));

      // 4. Send the final polished message
      await ctx.telegram.editMessageText(ctx.chat.id, processingMsg.message_id, undefined, formattedMessage, { parse_mode: 'HTML' });

    } catch (error: any) {
      console.error("Schedule Error:", error);
      const msg: string = error?.error?.message ?? error?.message ?? JSON.stringify(error).slice(0, 300);
      if (error?.code === 'invalid_api_key' || msg.includes('Invalid API Key')) {
          await ctx.telegram.editMessageText(ctx.chat.id, processingMsg.message_id, undefined, "❌ Invalid API Key. Please run /start to set a new one.");
      } else if (msg.includes("Authentication required") || msg.includes("401")) {
          await ctx.telegram.editMessageText(ctx.chat.id, processingMsg.message_id, undefined, "❌ Your session expired. Please type /login to reconnect.");
      } else if (error?.status === 429 || msg.includes("429") || msg.includes("Too Many Requests") || msg.includes("quota")) {
          await ctx.telegram.editMessageText(ctx.chat.id, processingMsg.message_id, undefined, "⚠️ Your AI API key has hit its rate limit or daily quota.\n\nPlease wait a while and try again, or use /start to set a new API key.");
      } else {
          await ctx.telegram.editMessageText(ctx.chat.id, processingMsg.message_id, undefined, `❌ Something went wrong:\n\n<code>${msg.slice(0, 300)}</code>`, { parse_mode: 'HTML' });
      }
    }
  });
};
