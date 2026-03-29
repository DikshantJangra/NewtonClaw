import { Markup } from 'telegraf';
import { LLM_PROVIDERS } from '../../services/llm/constants.js';

export const KEYBOARDS = {
  PROVIDERS: Markup.inlineKeyboard(
    Object.entries(LLM_PROVIDERS).map(([id, info]) => [
      Markup.button.callback(`🤖 ${info.name}`, `select_llm_${id}`)
    ])
  ),

  DASHBOARD: Markup.inlineKeyboard([
    [
      Markup.button.callback('🗓️ My Day', 'action_today'),
      Markup.button.callback('📡 Briefing', 'action_catchup')
    ],
    [
      Markup.button.callback('⚔️ Training', 'action_drill'),
      Markup.button.callback('🎯 Strategy', 'action_snipe')
    ],
    [
      Markup.button.switchToCurrentChat('👀 Watch', '/watch '),
      Markup.button.switchToCurrentChat('⚔️ Compete', '/compete ')
    ],
    [
      Markup.button.switchToCurrentChat('⚡ Power', '/power '),
      Markup.button.switchToCurrentChat('🔥 Roast', '/roast '),
      Markup.button.switchToCurrentChat('📚 Review', '/review ')
    ],
    [
      Markup.button.callback('📋 Watchlist', 'action_watchlist'),
      Markup.button.callback('⏰ Alerts', 'action_cron_setup')
    ],
    [
      Markup.button.callback('⚙️ Reconfig', 'update_api_key'),
      Markup.button.callback('🔐 Wipe Session', 'action_logout')
    ]
  ]),

  LOGOUT_CONFIRM: Markup.inlineKeyboard([
    [
      Markup.button.callback('✅ Yes, Logout', 'confirm_logout'),
      Markup.button.callback('❌ Cancel', 'back_to_menu')
    ]
  ]),

  BACK_TO_PROVIDERS: Markup.inlineKeyboard([
    [Markup.button.callback('⬅️ Back to Providers', 'back_to_providers')]
  ]),

  BACK_TO_CUSTOM_URL: Markup.inlineKeyboard([
    [Markup.button.callback('⬅️ Back to Base URL', 'back_to_custom_url')]
  ]),

  BACK_TO_CUSTOM_MODEL: Markup.inlineKeyboard([
    [Markup.button.callback('⬅️ Back to Model Name', 'back_to_custom_model')]
  ]),
  CRON_MENU: (enabled: boolean) => Markup.inlineKeyboard([
    [Markup.button.callback(enabled ? '❌ Disable Alerts' : '✅ Enable Alerts', 'cron_toggle')],
    [Markup.button.callback('⚡ 2 Hours Before', 'cron_hour_2'), Markup.button.callback('⚡ 6 Hours Before', 'cron_hour_6')],
    [Markup.button.callback('⚡ 24 Hours Before', 'cron_hour_24'), Markup.button.callback('⚡ 5 Days Before', 'cron_hour_120')],
    [Markup.button.callback('⬅️ Back to Dashboard', 'back_to_menu')]
  ])
};
