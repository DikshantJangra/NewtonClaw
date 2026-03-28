import { Telegraf } from 'telegraf';
import User from '../../models/User.js';
import { processAgenticQuery } from '../../services/llm/agent.js';

export const setupTextEvents = (bot: Telegraf) => {
  bot.on('text', async (ctx) => {
    // Ignore commands (they are handled by their specific files)
    if (ctx.message.text.startsWith('/')) return;

    const telegramId = ctx.from.id.toString();
    const user = await User.findOne({ telegramId });

    if (!user || !user.isConfigured) {
      return ctx.reply("⚠️ You need to set up your account first. Type /start");
    }

    // Give the user visual feedback that the AI is "thinking"
    await ctx.sendChatAction('typing');
    const statusMsg = await ctx.reply("🧠 Thinking...");

    try {
      // Pass the text to our Agentic Brain
      const answer = await processAgenticQuery(user, ctx.message.text);
      
      // Replace the "Thinking..." message with the final answer
      await ctx.telegram.editMessageText(ctx.chat.id, statusMsg.message_id, undefined, answer, { parse_mode: 'Markdown' });
    } catch (error) {
      console.error("Agent Error:", error);
      await ctx.telegram.editMessageText(ctx.chat.id, statusMsg.message_id, undefined, "❌ My brain hit an error processing that. Please check your API keys or try again.");
    }
  });
};
