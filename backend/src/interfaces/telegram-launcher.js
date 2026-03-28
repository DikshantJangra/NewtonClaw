import { startTelegramDaemon } from './telegram.js';

// This is a simple detached wrapper to start the bot
startTelegramDaemon().catch(err => {
    // Silent fail in background
});
