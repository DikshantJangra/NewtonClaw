import { Telegraf } from 'telegraf';
import { getLocalUser, updateLocalUser } from '../config/store.js';
import { processUserMessage } from '../core/agent.js';
import { UI_MESSAGES } from '../bot/ui/messages.js';
import { setupStartCommand } from '../bot/commands/start.js';
import { setupLoginCommand } from '../bot/commands/login.js';
import { setupMenuCommand } from '../bot/commands/menu.js';
import { setupScheduleCommand } from '../bot/commands/schedule.js';
import { setupSyncCommand } from '../bot/commands/sync.js';
import { setupWatchCommand } from '../bot/commands/watch.js';
import { setupCompeteCommand } from '../bot/commands/compete.js';
import { setupWatchlistCommand } from '../bot/commands/watchlist.js';
import { setupPowerCommand } from '../bot/commands/power.js';
import { setupRoastCommand } from '../bot/commands/roast.js';
import { setupReviewCommand } from '../bot/commands/review.js';
import { userMiddleware } from '../bot/middlewares/user.js';
import { MyContext } from '../bot/types.js';
import { runPendingAssignmentsCron, checkAndSendBootupBriefing } from '../jobs/pendingAssignments.js';
import { runZombieHunter } from '../jobs/zombieHunter.js';
import { startOvertakeMonitor } from '../bot/cron/overtake-monitor.js';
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
  setupSyncCommand(bot);
  setupWatchCommand(bot);
  setupCompeteCommand(bot);
  setupWatchlistCommand(bot);
  setupPowerCommand(bot);
  setupRoastCommand(bot);
  setupReviewCommand(bot);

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

  // 4. Register Telegram System Commands (The '/' menu)
  const { setupSystemMenu } = await import('../bot/setupMenu.js');
  await setupSystemMenu(bot);

  // Local Jobs (Silenced)
  runPendingAssignmentsCron(bot);
  startOvertakeMonitor(bot);
  
  // Non-blocking bootup briefing
  checkAndSendBootupBriefing(bot).catch(err => {
    console.error("-> ⚠️ Boot briefing failed:", err);
  });

  const launchWithRetry = async (attempt = 1): Promise<void> => {
    try {
      await bot.launch();
      console.log('-> 🤖 NewtonClaw Bot is Listening on Mobile! (Daemon Mode)');
      console.log('-> 🚦 Use /menu to interact with the dashboard.');
    } catch (err: any) {
      if ((err?.response?.error_code === 409 || err.message?.includes('409')) && attempt <= 3) {
        const delay = attempt * 5000;
        console.warn(`-> ⚠️ Bot conflict, retrying in ${delay / 1000}s (attempt ${attempt}/3)...`);
        await new Promise(res => setTimeout(res, delay));
        return launchWithRetry(attempt + 1);
      }
      throw err;
    }
  };

  await launchWithRetry();

  const shutdown = async (signal: string) => {
    bot.stop(signal);
    await McpPool.getInstance().shutdownAll();
    console.log(`-> 🛑 Daemon stopped (${signal})`);
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  // Global Error Handler (Anti-Crash)
  bot.catch((err, ctx) => {
    console.error(`🔴 CRITICAL TELEGRAM ERROR for user ${ctx.from?.id}:`, err);
    try {
        ctx.reply("⚠️ **SYSTEM FRICTION DETECTED**\n\nSomething went sideways in the neural uplink. If this persists, please check your terminal status or re-run `npm run cli` / /bot setup.", { parse_mode: 'HTML' }).catch(() => {});
    } catch(e) {}
  });
};
