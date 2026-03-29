import { bot } from './setup.js';
import { userMiddleware } from './middlewares/user.js';

// Setup Commands
import { setupStartCommand } from './commands/start.js';
import { setupLoginCommand } from './commands/login.js';
import { setupScheduleCommand } from './commands/schedule.js';
import { setupMenuCommand } from './commands/menu.js';
import { setupWatchCommand } from './commands/watch.js';
import { setupCompeteCommand } from './commands/compete.js';

// Setup Events
import { setupTextEvents } from './events/text.js';

// Setup System Menu
import { setupSystemMenu } from './setupMenu.js';

export const initializeBot = async () => {
  // 1. Attach Global Middlewares
  bot.use(userMiddleware);

  // 2. Register Commands
  setupStartCommand(bot);
  setupLoginCommand(bot);
  setupScheduleCommand(bot);
  setupMenuCommand(bot);
  setupWatchCommand(bot);
  setupCompeteCommand(bot);

  // 3. Register Event Handlers
  setupTextEvents(bot);

  // 4. Register Telegram System Commands (The '/' menu)
  await setupSystemMenu(bot);

  // 5. Start Polling
  bot.catch((err: unknown, ctx) => {
    console.error(`Unhandled bot error for update ${ctx?.update?.update_id}:`, err);
  });

  // Drop any lingering polling session from a previous instance (e.g. Render restart)
  await bot.telegram.deleteWebhook({ drop_pending_updates: false });

  const launchWithRetry = async (attempt = 1): Promise<void> => {
    try {
      bot.launch();
      console.log('-> 🤖 NewtonClaw Bot is awake and listening...');
    } catch (err: any) {
      if (err?.response?.error_code === 409 && attempt <= 3) {
        const delay = attempt * 5000;
        console.warn(`-> ⚠️ Bot 409 conflict, retrying in ${delay / 1000}s (attempt ${attempt}/3)...`);
        await new Promise(res => setTimeout(res, delay));
        return launchWithRetry(attempt + 1);
      }
      throw err;
    }
  };

  await launchWithRetry();
  
  return bot;
};

export { bot };
