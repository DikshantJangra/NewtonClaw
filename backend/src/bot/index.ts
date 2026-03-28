import { bot } from './setup.js';
import { userMiddleware } from './middlewares/user.js';

// Setup Commands
import { setupStartCommand } from './commands/start.js';
import { setupLoginCommand } from './commands/login.js';
import { setupScheduleCommand } from './commands/schedule.js';
import { setupMenuCommand } from './commands/menu.js';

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

  // 3. Register Event Handlers
  setupTextEvents(bot);

  // 4. Register Telegram System Commands (The '/' menu)
  await setupSystemMenu(bot);

  // 5. Start Polling
  bot.catch((err: unknown, ctx) => {
    console.error(`Unhandled bot error for update ${ctx?.update?.update_id}:`, err);
  });

  bot.launch();
  console.log('-> 🤖 NewtonClaw Bot is awake and listening...');
  
  return bot;
};

export { bot };
