import { Telegraf } from 'telegraf';
import { processAgenticQuery, RateLimitError, InvalidApiKeyError, ContextSizeError } from '../../services/llm/agent.js';
import { MyContext } from '../types.js';
import { UI_MESSAGES, DASHBOARD_ACTIONS, ASSETS } from '../ui/messages.js';
import { KEYBOARDS } from '../ui/keyboards.js';
import { LLM_PROVIDERS, LlmProvider } from '../../services/llm/constants.js';
import { getLocalUser, updateLocalUser } from '../../config/store.js';

export const setupMenuCommand = (bot: Telegraf<MyContext>) => {
  bot.command('menu', async (ctx) => {
    const user = getLocalUser();
    if (!user || !user.isConfigured) {
      return ctx.reply("⚠️ You need to set up your account first. Type /start");
    }

    const name = user.firstName || 'Student';
    await ctx.replyWithPhoto(
      { source: ASSETS.DASHBOARD_BANNER },
      { 
        caption: UI_MESSAGES.GREETING(name),
        parse_mode: 'HTML', 
        ...KEYBOARDS.DASHBOARD 
      }
    );

  });

  const handleAction = async (ctx: MyContext, actionKey: keyof typeof DASHBOARD_ACTIONS) => {
    await ctx.answerCbQuery();
    const user = getLocalUser();

    if (!user || !user.isConfigured) {
        return ctx.reply("⚠️ Session not found. Type /start to set up.");
    }

    const { loading, prompt } = DASHBOARD_ACTIONS[actionKey];
    let statusMsg: any;

    try {
      statusMsg = await ctx.reply(loading, { parse_mode: 'HTML' });
      await ctx.sendChatAction('typing');

      const answer = await processAgenticQuery(user, prompt);
      
      // Professional edit with final response
      await ctx.telegram.editMessageText(
        ctx.chat!.id, 
        statusMsg.message_id, 
        undefined, 
        answer, 
        { parse_mode: 'HTML' }
      );
    } catch (error: any) {
      console.error(`Menu action error [${actionKey}]:`, error);

      const providerId = (user?.llmProvider || 'openai') as LlmProvider;
      const providerName = LLM_PROVIDERS[providerId]?.name || providerId;
      let errorMsg = UI_MESSAGES.ERROR_GENERIC;

      if (error instanceof RateLimitError || error.message?.includes('Rate limit')) {
        errorMsg = UI_MESSAGES.ERROR_RATE_LIMIT(providerName, error.message);
      } else if (error instanceof InvalidApiKeyError || error.message?.toLowerCase().includes('authentication') || error.message?.toLowerCase().includes('api key')) {
        errorMsg = UI_MESSAGES.ERROR_INVALID_KEY(providerName);
      } else if (error instanceof ContextSizeError) {
        errorMsg = UI_MESSAGES.ERROR_CONTEXT_SIZE;
      }

      const replyMarkup = (error instanceof InvalidApiKeyError || error instanceof RateLimitError || error instanceof ContextSizeError || error.message?.includes('Rate limit'))
        ? { inline_keyboard: [[{ text: error instanceof ContextSizeError ? '⚙️ Update Setup' : '🔑 Update API Key', callback_data: 'update_api_key' }]] }
        : undefined;

      if (statusMsg) {
        await ctx.telegram.editMessageText(ctx.chat!.id, statusMsg.message_id, undefined, errorMsg, { parse_mode: 'HTML', reply_markup: replyMarkup });
      } else {
        await ctx.reply(errorMsg, { parse_mode: 'HTML', reply_markup: replyMarkup });
      }
    }
  };

  bot.action('action_today',   (ctx) => handleAction(ctx, 'action_today'));
  bot.action('action_catchup', (ctx) => handleAction(ctx, 'action_catchup'));
  bot.action('action_drill',   (ctx) => handleAction(ctx, 'action_drill'));
  bot.action('action_snipe',   (ctx) => handleAction(ctx, 'action_snipe'));

  bot.action('action_watchlist', async (ctx) => {
    await ctx.answerCbQuery();
    const { getRivals } = await import('../../config/store.js');
    const rivals = getRivals();
    
    if (!rivals || rivals.length === 0) {
      return ctx.replyWithHTML(
        "📋 <b>YOUR HITLIST IS EMPTY</b>\n\nYou aren't watching any rivals. Use <code>/watch username</code> to add someone to your list!"
      );
    }

    let message = "📋 <b>YOUR HITLIST</b>\n━━━━━━━━━━━━━━━━━━\n";
    
    [...rivals].sort((a, b) => (b.lastKnownXp || 0) - (a.lastKnownXp || 0)).forEach((rival, index) => {
      const xpStr = rival.lastKnownXp ? `<code>${rival.lastKnownXp.toLocaleString()} XP</code>` : '<i>Tracking...</i>';
      message += `<b>${index + 1}.</b> ${rival.name} (@${rival.username})\n       ${xpStr}\n`;
    });
    
    message += "━━━━━━━━━━━━━━━━━━\n<i>Tip: Click /compete to calculate the grind!</i>";

    return ctx.replyWithHTML(message);
  });


  bot.action('action_cron_setup', async (ctx) => {
    await ctx.answerCbQuery();
    const user = getLocalUser();
    if (!user) return;

    const cron = user.cronPendingAssignments || { enabled: false, hoursBefore: 2 };
    await ctx.editMessageCaption(UI_MESSAGES.CRON_SETUP(cron.enabled, cron.hoursBefore), { 
        parse_mode: 'HTML', 
        ...KEYBOARDS.CRON_MENU(cron.enabled) 
    });
  });

  bot.action('cron_toggle', async (ctx) => {
    const user = getLocalUser();
    if (!user) return;

    const nextEnabled = !user.cronPendingAssignments.enabled;
    const updated = updateLocalUser({ 
        cronPendingAssignments: { 
            ...user.cronPendingAssignments,
            enabled: nextEnabled 
        } 
    });
    
    await ctx.answerCbQuery(nextEnabled ? "✅ Alerts Enabled" : "❌ Alerts Disabled");
    const cron = updated.cronPendingAssignments;
    await ctx.editMessageCaption(UI_MESSAGES.CRON_SETUP(cron.enabled, cron.hoursBefore), { 
        parse_mode: 'HTML', 
        ...KEYBOARDS.CRON_MENU(cron.enabled) 
    });
  });

  const handleHourChange = async (ctx: MyContext, hours: number) => {
    const user = getLocalUser();
    if (!user) return;

    const updated = updateLocalUser({ 
        cronPendingAssignments: { 
            ...user.cronPendingAssignments,
            hoursBefore: hours 
        } 
    });
    
    await ctx.answerCbQuery(`⚡ Threshold set to ${hours} hours`);
    const cron = updated.cronPendingAssignments;
    await ctx.editMessageCaption(UI_MESSAGES.CRON_SETUP(cron.enabled, cron.hoursBefore), { 
        parse_mode: 'HTML', 
        ...KEYBOARDS.CRON_MENU(cron.enabled) 
    });
  };

  bot.action('cron_hour_2',  (ctx) => handleHourChange(ctx, 2));
  bot.action('cron_hour_6',  (ctx) => handleHourChange(ctx, 6));
  bot.action('cron_hour_24', (ctx) => handleHourChange(ctx, 24));
  bot.action('cron_hour_120',(ctx) => handleHourChange(ctx, 120));

  bot.action('back_to_menu', async (ctx) => {
    await ctx.answerCbQuery();
    const user = getLocalUser();
    if (!user) return;
    const name = user.firstName || 'Student';
    await ctx.editMessageCaption(UI_MESSAGES.GREETING(name), { 
        parse_mode: 'HTML', 
        ...KEYBOARDS.DASHBOARD 
    });
  });

  bot.action('action_logout', async (ctx) => {
    await ctx.answerCbQuery();
    await ctx.editMessageCaption(UI_MESSAGES.LOGOUT_CONFIRM, {
      parse_mode: 'HTML',
      ...KEYBOARDS.LOGOUT_CONFIRM
    });
  });

  bot.action('confirm_logout', async (ctx) => {
    await ctx.answerCbQuery();
    const user = getLocalUser();
    if (!user) return;

    const telegramId = user.telegramId;

    // Wipe session from Store
    updateLocalUser({
        accessToken: null,
        expiresAt: null,
        newtonEmail: null,
        newtonUsername: null,
        isConfigured: false
    });

    // Clean up MCP session if active
    const { McpPool } = await import('../../services/mcp/pool.js');
    await McpPool.getInstance().cleanupUser(telegramId);

    await ctx.editMessageCaption(UI_MESSAGES.LOGOUT_SUCCESS, {
      parse_mode: 'HTML'
    });
  });
};
