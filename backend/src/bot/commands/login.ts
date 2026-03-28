import { Telegraf } from 'telegraf';
import { getLocalUser, updateLocalUser } from '../../config/store.js';
import { generateAuthCode, verifyAuthAndGetTokens, PLATFORM_UNSUPPORTED } from '../../services/mcp/auth.js';
import { MyContext } from '../types.js';

const AWAITING_TOKEN = new Set<string>();

export const setupLoginCommand = (bot: Telegraf<MyContext>) => {
  bot.command('login', async (ctx) => {
    const user = getLocalUser();
    // Check for existing valid session
    if (user.accessToken && user.expiresAt && user.expiresAt > Date.now() / 1000) {
      return ctx.reply(
        `✅ <b>Already Logged In!</b>\n\nYour session is active and valid. Type /menu to get started.\n\n<i>Session expires: ${new Date(user.expiresAt * 1000).toLocaleString()}</i>`,
        { parse_mode: 'HTML' }
      );
    }

    if (PLATFORM_UNSUPPORTED) {
      const telegramId = ctx.from!.id.toString();
      AWAITING_TOKEN.add(telegramId);
      return ctx.reply(
        `🔒 <b>NewtonClaw Token Sync</b>\n\nThe bot server doesn't support the Newton auth binary directly.\n\n<b>To login, paste your token:</b>\n1. On your Mac, run <code>newtonclaw</code> (or <code>npx newtonclaw</code>) and complete login in the CLI.\n2. Open the file <code>~/.newton-mcp/credentials.json</code>\n3. Copy the value of <code>access_token</code>\n4. Paste it here as your next message.`,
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
    } catch (error) {
      console.error("Login Link Error:", error);
      await ctx.telegram.editMessageText(ctx.chat!.id, msg.message_id, undefined, '❌ <b>Failed to generate login code.</b> Please try again later.', { parse_mode: 'HTML' });
    }
  });

  // Handle pasted token for non-Mac platforms
  bot.on('text', async (ctx, next) => {
    const telegramId = ctx.from!.id.toString();
    if (!AWAITING_TOKEN.has(telegramId)) return next();

    const token = ctx.message.text.trim();
    if (!token || token.startsWith('/')) return next();

    AWAITING_TOKEN.delete(telegramId);
    const spinner = await ctx.reply('⏳ <b>Verifying token...</b>', { parse_mode: 'HTML' });

    try {
      const { McpPool } = await import('../../services/mcp/pool.js');
      const pool = McpPool.getInstance();
      const client = await pool.getClientForUser({ telegramId, accessToken: token, expiresAt: 0 });
      const meRes = await client.callTool({ name: 'get_me', arguments: {} }) as any;

      if (meRes.isError) throw new Error('Token rejected by Newton MCP.');

      let profile: any = {};
      try { profile = JSON.parse(meRes.content[0].text); } catch (_) {}

      updateLocalUser({
        accessToken: token,
        expiresAt: 0,
        firstName: profile.first_name || ctx.from!.first_name,
        ...(profile.email ? { newtonEmail: profile.email.toLowerCase().trim() } : {}),
        ...(profile.username ? { newtonUsername: profile.username } : {}),
        isConfigured: true
      });

      await ctx.telegram.editMessageText(ctx.chat!.id, spinner.message_id, undefined,
        '🎉 <b>Login Successful!</b>\n\nYour account is connected. Type /menu to get started.',
        { parse_mode: 'HTML' }
      );
    } catch (error) {
      console.error('Token sync error:', error);
      AWAITING_TOKEN.add(telegramId);
      await ctx.telegram.editMessageText(ctx.chat!.id, spinner.message_id, undefined,
        '❌ <b>Invalid token.</b> Please copy the exact <code>access_token</code> value from <code>~/.newton-mcp/credentials.json</code> and try again.',
        { parse_mode: 'HTML' }
      );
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

        const diagCredentials = credentials as any;

        updateLocalUser({ 
          accessToken: diagCredentials.access_token, 
          expiresAt: diagCredentials.expires_at, 
          firstName: diagCredentials.first_name || profile.first_name || ctx.from!.first_name,
          ...(profile.email ? { newtonEmail: profile.email.toLowerCase().trim() } : {}),
          ...(profile.username ? { newtonUsername: profile.username } : {}),
          isConfigured: true 
        });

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
