import { Telegraf } from 'telegraf';
import { getLocalUser, updateLocalUser } from '../config/store.js';
import { processUserMessage } from '../core/agent.js';
import { UI_MESSAGES } from '../bot/ui/messages.js';
import { setupStartCommand } from '../bot/commands/start.js';
import { setupLoginCommand } from '../bot/commands/login.js';
import { setupMenuCommand } from '../bot/commands/menu.js';
import { setupScheduleCommand } from '../bot/commands/schedule.js';
import { userMiddleware } from '../bot/middlewares/user.js';
import { MyContext } from '../bot/types.js';
import { runPendingAssignmentsCron, checkAndSendBootupBriefing } from '../jobs/pendingAssignments.js';
import { runZombieHunter } from '../jobs/zombieHunter.js';
import { McpPool } from '../services/mcp/pool.js';
import { sanitizeForTelegram } from '../bot/ui/formatters.js';

export const startTelegramDaemon = async () => {
  let token = process.env.TELEGRAM_BOT_TOKEN;
  const user = getLocalUser();

  if (!token && user.telegramBotToken) {
    token = user.telegramBotToken;
  }

  if (!token) {
    console.error("❌ TELEGRAM_BOT_TOKEN not found in environment or local store.");
    console.log("👉 Run `newtonclaw` in your terminal to set it up.");
    return;
  }

  // console.log("-> 🚀 NewtonClaw Telegram Daemon Booting Up...");

  await runZombieHunter();

  const bot = new Telegraf<MyContext>(token);

  // Middlewares
  bot.use(userMiddleware);

  // Command Adapters
  setupStartCommand(bot);
  setupLoginCommand(bot);
  setupMenuCommand(bot);
  setupScheduleCommand(bot);

  // Commands
  bot.command('login', async (ctx) => {
    await ctx.reply("🔗 <b>NEWTON SESSION LINK</b>\n\nTo link your Newton session, please run <code>npx newtonclaw</code> in your terminal and complete the authentication wizard.", { parse_mode: 'HTML' });
  });

  bot.command('menu', async (ctx) => {
    const user = getLocalUser();
    if (!user.isConfigured) {
        return await ctx.reply("💬 <b>NEURAL UPLINK NOT CONFIGURED</b>\n\nPlease finish terminal setup first!", { parse_mode: 'HTML' });
    }
    await ctx.reply(sanitizeForTelegram(UI_MESSAGES.GREETING(user.firstName || 'Student')), { parse_mode: 'HTML' });
  });

  // Catch-all processor (Unified Brain)
  bot.on('message', async (ctx, next) => {
    if (ctx.message && 'text' in ctx.message) {
      if (ctx.message.text.startsWith('/')) return next();
      
      const user = getLocalUser();
      if (!user.isConfigured) {
        return await ctx.reply("💬 <b>NEURAL UPLINK NOT CONFIGURED</b>\n\nPlease run terminal setup first!", { parse_mode: 'HTML' });
      }

      await ctx.sendChatAction('typing');
      const response = await processUserMessage(user, ctx.message.text, 'telegram');
      
      try {
        await ctx.reply(sanitizeForTelegram(response), { parse_mode: 'HTML' });
      } catch (e) {
        // Fallback to plain text if HTML parsing still fails
        await ctx.reply(response.replace(/<[^>]*>/g, ''));
      }
    }
  });

  // Local Jobs (Silenced)
  runPendingAssignmentsCron(bot);
  await checkAndSendBootupBriefing(bot);

  bot.launch();
  // console.log("📡 Telegram Daemon Active. Chat on your phone!");

  const shutdown = async (signal: string) => {
    bot.stop(signal);
    await McpPool.getInstance().shutdownAll();
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  // Global Error Handler (Anti-Crash)
  bot.catch((err, ctx) => {
    console.error(`🔴 CRITICAL TELEGRAM ERROR for user ${ctx.from?.id}:`, err);
    try {
        ctx.reply("⚠️ **SYSTEM FRICTION DETECTED**\n\nSomething went sideways in the neural uplink. This is usually transient — if it persists, please check your terminal for status lights.", { parse_mode: 'HTML' }).catch(() => {});
    } catch(e) {}
  });
};
