import { Telegraf } from 'telegraf';
import { processAgenticQuery, RateLimitError, InvalidApiKeyError, ContextSizeError } from '../../services/llm/agent.js';
import { MyContext } from '../types.js';
import { UI_MESSAGES, DASHBOARD_ACTIONS, ASSETS } from '../ui/messages.js';
import { KEYBOARDS } from '../ui/keyboards.js';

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

      const isKeyError = error instanceof InvalidApiKeyError || error instanceof RateLimitError;
      const errorMsg = error instanceof InvalidApiKeyError ? UI_MESSAGES.ERROR_INVALID_KEY
        : error instanceof RateLimitError ? UI_MESSAGES.ERROR_RATE_LIMIT
        : error instanceof ContextSizeError ? UI_MESSAGES.ERROR_CONTEXT_SIZE
        : UI_MESSAGES.ERROR_GENERIC;
      const replyMarkup = (isKeyError || error instanceof ContextSizeError)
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
};
