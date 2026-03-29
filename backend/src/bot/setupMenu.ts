import { Telegraf } from 'telegraf';

export const setupSystemMenu = async (bot: Telegraf) => {
  try {
    await bot.telegram.setMyCommands([
      { command: 'menu', description: '🎛️ Dashboard' },
      { command: 'compete', description: '⚔️ Calculate Grind' },
      { command: 'watch', description: '👀 Watch Rival' },
      { command: 'watchlist', description: '📋 Your Hitlist' },
      { command: 'power', description: '⚡ Dev Power Check' },
      { command: 'roast', description: '🔥 Brutal AI Roast' },
      { command: 'review', description: '📚 AI Profile Review' },
      { command: 'sync', description: '📅 Calendar Sync' },
      { command: 'today', description: '🗓️ Your Daily Plan' },
      { command: 'settings', description: '🛠️ Preferences' }
    ]);
    // console.log("-> 📋 Telegram System Menu Registered Successfully");
  } catch (error) {
    console.error("-> ❌ Failed to set system menu:", error);
  }
};
