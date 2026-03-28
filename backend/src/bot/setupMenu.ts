import { Telegraf } from 'telegraf';

export const setupSystemMenu = async (bot: Telegraf) => {
  try {
    await bot.telegram.setMyCommands([
      { command: 'menu', description: '🎛️ Dashboard' },
      { command: 'today', description: '🗓️ Your Daily Plan' },
      { command: 'catchup', description: '📻 AI Lecture TL;DR' },
      { command: 'drill', description: '⚔️ 60-Second Quiz' },
      { command: 'snipe', description: '🔭 Rank Sniper' },
      { command: 'settings', description: '🛠️ Preferences' }
    ]);
    console.log("-> 📋 Telegram System Menu Registered Successfully");
  } catch (error) {
    console.error("-> ❌ Failed to set system menu:", error);
  }
};
