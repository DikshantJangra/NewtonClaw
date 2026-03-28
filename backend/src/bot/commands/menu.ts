import { Telegraf } from 'telegraf';
import { processAgenticQuery, RateLimitError, InvalidApiKeyError, ContextSizeError } from '../../services/llm/agent.js';
import { MyContext } from '../types.js';
import { UI_MESSAGES, DASHBOARD_ACTIONS, ASSETS } from '../ui/messages.js';
import { KEYBOARDS } from '../ui/keyboards.js';
import { LLM_PROVIDERS, LlmProvider } from '../../services/llm/constants.js';

export const setupMenuCommand = (bot: Telegraf<MyContext>) => {
  bot.command('menu', async (ctx) => {
    if (!ctx.user || !ctx.user.isConfigured) {
      return ctx.reply("⚠️ You need to set up your account first. Type /start");
    }

    const name = ctx.user.firstName || 'Student';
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

    if (!ctx.user || !ctx.user.isConfigured) {
        return ctx.reply("⚠️ Session not found. Type /start to set up.");
    }

    const { loading, prompt } = DASHBOARD_ACTIONS[actionKey];
    let statusMsg: any;

    try {
      statusMsg = await ctx.reply(loading, { parse_mode: 'HTML' });
      await ctx.sendChatAction('typing');

      const answer = await processAgenticQuery(ctx.user, prompt);
      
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

      const providerId = (ctx.user?.llmProvider || 'openai') as LlmProvider;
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

  bot.action('action_settings', async (ctx) => {
    await ctx.answerCbQuery();
    await ctx.reply("⚙️ To update your AI provider or API key, run /start again.");
  });

  bot.action('action_cron_setup', async (ctx) => {
    await ctx.answerCbQuery();
    if (!ctx.user) return;

    const cron = ctx.user.cronPendingAssignments || { enabled: false, hoursBefore: 2 };
    await ctx.editMessageCaption(UI_MESSAGES.CRON_SETUP(cron.enabled, cron.hoursBefore), { 
        parse_mode: 'HTML', 
        ...KEYBOARDS.CRON_MENU(cron.enabled) 
    });
  });

  bot.action('cron_toggle', async (ctx) => {
    if (!ctx.user) return;
    ctx.user.cronPendingAssignments.enabled = !ctx.user.cronPendingAssignments.enabled;
    await (ctx.user as any).save();
    
    await ctx.answerCbQuery(ctx.user.cronPendingAssignments.enabled ? "✅ Alerts Enabled" : "❌ Alerts Disabled");
    const cron = ctx.user.cronPendingAssignments;
    await ctx.editMessageCaption(UI_MESSAGES.CRON_SETUP(cron.enabled, cron.hoursBefore), { 
        parse_mode: 'HTML', 
        ...KEYBOARDS.CRON_MENU(cron.enabled) 
    });
  });

  const handleHourChange = async (ctx: MyContext, hours: number) => {
    if (!ctx.user) return;
    ctx.user.cronPendingAssignments.hoursBefore = hours;
    await (ctx.user as any).save();
    
    await ctx.answerCbQuery(`⚡ Threshold set to ${hours} hours`);
    const cron = ctx.user.cronPendingAssignments;
    await ctx.editMessageCaption(UI_MESSAGES.CRON_SETUP(cron.enabled, cron.hoursBefore), { 
        parse_mode: 'HTML', 
        ...KEYBOARDS.CRON_MENU(cron.enabled) 
    });
  };

  bot.action('cron_hour_2',  (ctx) => handleHourChange(ctx, 2));
  bot.action('cron_hour_6',  (ctx) => handleHourChange(ctx, 6));
  bot.action('cron_hour_24', (ctx) => handleHourChange(ctx, 24));

  bot.action('back_to_menu', async (ctx) => {
    await ctx.answerCbQuery();
    if (!ctx.user) return;
    const name = ctx.user.firstName || 'Student';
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
    if (!ctx.user) return;

    const telegramId = ctx.user.telegramId;

    // Wipe session from DB
    ctx.user.accessToken = null;
    ctx.user.expiresAt = null;
    ctx.user.newtonEmail = null;
    ctx.user.newtonUsername = null;
    ctx.user.isConfigured = false;
    await (ctx.user as any).save();

    // Clean up MCP session if active
    const { McpPool } = await import('../../services/mcp/pool.js');
    await McpPool.getInstance().cleanupUser(telegramId);

    await ctx.editMessageCaption(UI_MESSAGES.LOGOUT_SUCCESS, {
      parse_mode: 'HTML'
    });
  });
};
