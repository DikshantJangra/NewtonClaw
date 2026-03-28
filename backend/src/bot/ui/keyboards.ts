import { Markup } from 'telegraf';

export const KEYBOARDS = {
  PROVIDERS: Markup.inlineKeyboard([
    [Markup.button.callback('🤖 Google Gemini', 'select_llm_gemini')],
    [Markup.button.callback('🤖 Anthropic Claude', 'select_llm_claude')],
    [Markup.button.callback('🤖 OpenAI (ChatGPT)', 'select_llm_openai')],
    [Markup.button.callback('🤖 Groq (Fast)', 'select_llm_groq')],
    [Markup.button.callback('🤖 Custom / Self-Hosted', 'select_llm_custom')]
  ]),

  DASHBOARD: Markup.inlineKeyboard([
    [
      Markup.button.callback('🗓️ My Day', 'action_today'),
      Markup.button.callback('📻 Catch Up', 'action_catchup')
    ],
    [
      Markup.button.callback('⚔️ Drill', 'action_drill'),
      Markup.button.callback('🔭 Snipe', 'action_snipe')
    ],
    [
      Markup.button.callback('🛠️ Settings', 'action_settings')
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
  ])
};
