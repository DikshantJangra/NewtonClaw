import { Telegraf } from 'telegraf';
import User from '../../models/User.js';
import { generateAuthCode, verifyAuthAndGetTokens } from '../../services/mcp/auth.js';

export const setupLoginCommand = (bot: Telegraf) => {
  bot.command('login', async (ctx) => {
    const telegramId = ctx.from.id.toString();
    const msg = await ctx.reply('⏳ Generating secure login link...');

    try {
      const { code, url } = await generateAuthCode(telegramId);

      await ctx.telegram.editMessageText(ctx.chat.id, msg.message_id, undefined,
        `🔒 <b>NewtonClaw Authentication</b>\n\n1. Go to: ${url}\n2. Enter Code: <code>${code}</code>\n\nClick the button below ONLY AFTER you have confirmed it on the website.`,
        {
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [[{ text: '✅ I have Authorized', callback_data: 'verify_login' }]]
          }
        }
      );
    } catch (error) {
      await ctx.reply('❌ Failed to generate login code. Try again later.');
      console.error(error);
    }
  });

  bot.action('verify_login', async (ctx) => {
    const telegramId = ctx.from!.id.toString();

    await ctx.answerCbQuery();
    await ctx.editMessageText('⏳ <b>Verifying...</b>\n\nPolling Newton for confirmation (up to 90s).', { parse_mode: 'HTML' });

    try {
      const credentials = await verifyAuthAndGetTokens(telegramId);

      if (credentials?.access_token) {
        await User.findOneAndUpdate(
          { telegramId },
          { telegramId, firstName: ctx.from!.first_name, accessToken: credentials.access_token, expiresAt: credentials.expires_at, isConfigured: true },
          { upsert: true, new: true }
        );
        await ctx.editMessageText('🎉 <b>Login Successful!</b>\n\nYour account is connected. Type /schedule to test it out.', { parse_mode: 'HTML' });
      } else {
        await ctx.editMessageText('❌ <b>Verification Failed.</b>\n\nDid you complete the step on the website? Type /login to try again.', { parse_mode: 'HTML' });
      }
    } catch (error) {
      console.error(error);
      await ctx.editMessageText('❌ An error occurred. Type /login to try again.', { parse_mode: 'HTML' });
    }
  });
};
