import cron from 'node-cron';
import { getLocalUser, getRivals, updateWatchlistXp } from '../../config/store.js';
import { fetchRivalApi } from '../../interfaces/newton-scraper.js';

export function startOvertakeMonitor(bot: any) {
  cron.schedule('0 9,21 * * *', async () => {
    console.log('[CRON] Running Overtake Monitor...');
    
    const user = getLocalUser();
    if (!user.newtonUsername) {
      console.log('[CRON] No newton username found, skipping overtake monitor.');
      return;
    }

    if (!user.telegramId) {
      return; // No telegram linked
    }

    try {
      // 1. Fetch user's own stats
      const myData = await fetchRivalApi(user.newtonUsername);
      if (!myData || myData.courses.length === 0) return;
      
      // Select best active course
      const myCourse = myData.courses.reduce((prev, current) => (prev.xp > current.xp) ? prev : current);
      const myXp = myCourse.xp;
      const myCourseHash = myCourse.hash;

      const rivals = getRivals();

      for (const rival of rivals) {
        try {
          const rivalData = await fetchRivalApi(rival.username);
          if (!rivalData || rivalData.courses.length === 0) continue;

          // Find the matching course
          const rivalCourse = rivalData.courses.find(c => c.hash === myCourseHash) || rivalData.courses[0];
          const currentRivalXp = rivalCourse.xp;

          // Condition: If rival crossed our XP recently.
          if (currentRivalXp > myXp && rival.lastKnownXp <= myXp) {
            const message = `🚨 *Alert:* ${rivalData.name} just overtook you!\n\nThey are now at *${currentRivalXp.toLocaleString()} XP* in ${rivalCourse.title}. Get back to the grind!`;
            bot.sendMessage(user.telegramId, message, { parse_mode: 'Markdown' });
            
            // Update to avoid spamming
            updateWatchlistXp(rival.username, currentRivalXp);
          } else if (currentRivalXp !== rival.lastKnownXp) {
             // Just update their xp quietly
             updateWatchlistXp(rival.username, currentRivalXp);
          }
        } catch (e: any) {
          console.error(`[CRON] Failed to fetch rival ${rival.username}:`, e.message);
        }
      }
    } catch (e: any) {
      console.error('[CRON] Failed to run overtake monitor:', e.message);
    }
  });

  // console.log('[CRON] Overtake Monitor scheduled (9 AM & 9 PM daily).');
}
