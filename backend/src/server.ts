import 'dotenv/config';
import { startTelegramDaemon } from './interfaces/telegram.js';

startTelegramDaemon().catch(err => {
    console.error("-> ❌ Daemon Launch Failure:", err);
    process.exit(1);
});
