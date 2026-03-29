import { Telegraf } from 'telegraf';
import { MyContext } from '../types.js';
import { generateCompeteReport } from '../../core/compete.js';

/**
 * ⚔️ /compete [username]
 * Calculates the grind and compares XP in a beautiful mobile stat screen.
 */
export const setupCompeteCommand = (bot: Telegraf<MyContext>) => {
  bot.command('compete', async (ctx) => {
    const text = ctx.message.text.split(' ');
    let targetUsername = text.length > 1 ? text[1].trim() : undefined;
    if (targetUsername) {
      targetUsername = targetUsername.replace('@', '');
    }


    const loadingMsg = await ctx.replyWithHTML("⚔️ <b>Scouting your rivals...</b>\n<i>Connecting to Newton Neural Uplink...</i>");

    try {
      const report = await generateCompeteReport(targetUsername);

      const drawProgressBar = (myXp: number, targetXp: number) => {
        const percent = Math.min(100, Math.floor((myXp / targetXp) * 100));
        const filled = Math.floor(percent / 10); // 10-character bar for mobile narrow screens
        const bar = '█'.repeat(filled) + '░'.repeat(10 - filled);
        return `<code>[${bar}] ${percent}%</code>`;
      };

      const myXpStr = report.myStats.xp.toLocaleString();
      const targetXpStr = report.targetStats.xp.toLocaleString();
      const gapStr = Math.abs(report.grindReport.gap).toLocaleString();

      let grindText = '';
      if (report.grindReport.status === 'grinding') {
        grindText = `🔥 <b>THE GRIND:</b>\n` +
          `You are exactly <b>${gapStr} XP</b> behind.\n` +
          `Solve approx. <b>${report.grindReport.assignmentsNeeded} Assignments</b> to crush them!`;
      } else {
        grindText = `👑 <b>Legendary!</b>\n` +
          `You are currently destroying <b>${report.targetStats.name}</b> by <b>${gapStr} XP</b>! Keep it up!`;
      }

      const mobileReport = `
⚔️ <b>COMPETITION DEXTERITY</b> ⚔️
━━━━━━━━━━━━━━━━━━
<b>[ YOU ]</b> ${report.myStats.name}: <code>${myXpStr} XP</code>
<b>[ TGT ]</b> ${report.targetStats.name}: <code>${targetXpStr} XP</code>

📊 <b>PROGRESS:</b>
${drawProgressBar(report.myStats.xp, report.targetStats.xp)}

${grindText}
━━━━━━━━━━━━━━━━━━
      `;

      await ctx.telegram.editMessageText(
        ctx.chat.id,
        loadingMsg.message_id,
        undefined,
        mobileReport.trim(),
        { parse_mode: 'HTML' }
      );
    } catch (error: any) {
      await ctx.telegram.editMessageText(
        ctx.chat.id,
        loadingMsg.message_id,
        undefined,
        `❌ <b>Friction Detected:</b>\n${error.message}\n\n<i>Tip: Double-check the username or your session.</i>`,
        { parse_mode: 'HTML' }
      );
    }
  });
};
