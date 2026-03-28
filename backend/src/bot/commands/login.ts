import { Telegraf } from 'telegraf';
import User from '../../models/User.js';
import { generateAuthCode, verifyAuthAndGetTokens } from '../../services/mcp/auth.js';
import { MyContext } from '../types.js';

export const setupLoginCommand = (bot: Telegraf<MyContext>) => {
  bot.command('login', async (ctx) => {
    // Check for existing valid session
    if (ctx.user?.accessToken && ctx.user?.expiresAt && ctx.user.expiresAt > Date.now() / 1000) {
      return ctx.reply(
        `✅ <b>Already Logged In!</b>\n\nYour session is active and valid. Type /menu to get started.\n\n<i>Session expires: ${new Date(ctx.user.expiresAt * 1000).toLocaleString()}</i>`,
        { parse_mode: 'HTML' }
      );
    }

    const msg = await ctx.reply('⏳ <b>Generating secure login link...</b>', { parse_mode: 'HTML' });

    try {
      const telegramId = ctx.from!.id.toString();
      const { code, url } = await generateAuthCode(telegramId);

      await ctx.telegram.editMessageText(ctx.chat!.id, msg.message_id, undefined,
        `🔒 <b>NewtonClaw Authentication</b>\n\n1. Go to: ${url}\n2. Enter Code: <code>${code}</code>\n\nClick the button below <b>ONLY AFTER</b> you have confirmed it on the website.`,
        {
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [[{ text: '✅ I have Authorized', callback_data: 'verify_login' }]]
          }
        }
      );
    } catch (error: any) {
      console.error("Login Link Error:", error);
      await ctx.telegram.editMessageText(ctx.chat!.id, msg.message_id, undefined, `❌ <b>Failed to generate login code.</b>\n\n<i>Error: ${error.message || 'Unknown error'}</i>`, { parse_mode: 'HTML' });
    }
  });

  bot.action('verify_login', async (ctx) => {
    const telegramId = ctx.from!.id.toString();

    await ctx.answerCbQuery();
    const statusMsg = await ctx.editMessageText('⏳ <b>Verifying...</b>\n\nPolling Newton for confirmation (up to 90s).', { parse_mode: 'HTML' });

    try {
      const credentials = await verifyAuthAndGetTokens(telegramId);

      if (credentials?.access_token) {
        // Fetch user profile from Newton via MCP
        const { McpPool } = await import('../../services/mcp/pool.js');
        const pool = McpPool.getInstance();
        const client = await pool.getClientForUser({ 
          telegramId, 
          accessToken: credentials.access_token, 
          expiresAt: credentials.expires_at 
        });
        const meRes = await client.callTool({ name: 'get_me', arguments: {} }) as any;
        let profile: any = {};
        if (!meRes.isError && meRes.content && meRes.content[0]?.type === 'text') {
            try { 
                profile = JSON.parse(meRes.content[0].text);
            } catch (e) {
                console.error('-> ⚠️ get_me parse failed:', meRes.content[0].text);
            }
        } else if (meRes.isError) {
            console.error('-> ⚠️ get_me returned error:', JSON.stringify(meRes.content));
        }

        console.log("-> 🔑 Newton Profile Captured:", profile);

        await User.findOneAndUpdate(
          { telegramId },
          { 
            accessToken: credentials.access_token, 
            expiresAt: credentials.expires_at, 
            firstName: credentials.first_name || profile.first_name || ctx.from!.first_name,
            ...(profile.email ? { newtonEmail: profile.email.toLowerCase().trim() } : {}),
            ...(profile.username ? { newtonUsername: profile.username } : {}),
            isConfigured: true 
          },
          { upsert: true, new: true }
        );
        await ctx.editMessageText('🎉 <b>Login Successful!</b>\n\nYour account is connected. Type /menu to get started.', { parse_mode: 'HTML' });
      } else {
        await ctx.editMessageText('❌ <b>Verification Failed.</b>\n\nDid you complete the step on the website? Type /login to try again.', { parse_mode: 'HTML' });
      }
    } catch (error) {
      console.error("Verification Error:", error);
      await ctx.editMessageText('❌ <b>An error occurred.</b> Please type /login to try again.', { parse_mode: 'HTML' });
    }
  });
};
