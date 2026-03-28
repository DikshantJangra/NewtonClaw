import 'dotenv/config';
import express from 'express';
import cron from 'node-cron';
import { connectDB } from './config/db.js';
import { bot } from './bot/setup.js';
import { setupLoginCommand } from './bot/commands/login.js';
import { setupScheduleCommand } from './bot/commands/schedule.js';
import { setupStartCommand } from './bot/commands/start.js';
import { runZombieHunter } from './jobs/zombieHunter.js';
import { McpPool } from './services/mcp/pool.js';

const startServer = async () => {
  await connectDB();

  await runZombieHunter();

  setupStartCommand(bot);
  setupLoginCommand(bot);
  setupScheduleCommand(bot);

  bot.launch();
  console.log('-> 🤖 Telegram Bot is awake and listening...');

  // HTTP server so Render has a port to bind to
  const app = express();
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`-> 🌐 Health server on port ${PORT}`));

  // Self-ping every 10 minutes to prevent Render free tier spin-down
  const RENDER_URL = process.env.RENDER_EXTERNAL_URL;
  if (RENDER_URL) {
    cron.schedule('*/10 * * * *', async () => {
      try {
        await fetch(`${RENDER_URL}/health`);
        console.log('-> 🏓 Self-ping OK');
      } catch (error) {
        console.error('-> ⚠️ Self-ping failed:', error);
      }
    });
    console.log(`-> ⏰ Self-ping scheduled every 10 minutes`);
  }

  const shutdown = async (signal: string) => {
    console.log(`\nReceived ${signal}. Shutting down gracefully...`);
    bot.stop(signal);
    await McpPool.getInstance().shutdownAll();
    process.exit(0);
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
};

startServer();
