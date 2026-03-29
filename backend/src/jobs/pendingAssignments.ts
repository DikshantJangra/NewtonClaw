import cron from 'node-cron';
import { Telegraf } from 'telegraf';
import { getLocalUser, IUser } from '../config/store.js';
import { executeToolForUser } from '../services/mcp/clientFactory.js';
import { askBrain } from '../services/llm/brain.js';
import { LLM_PROVIDERS } from '../services/llm/constants.js';
import { sanitizeForTelegram } from '../bot/ui/formatters.js';

// API Bankruptcy Prevention: Cache last alert to prevent redundant calls
let lastAlertCache: {
  ids: string[];
  timestamp: number;
} | null = null;

const ALERT_COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 hours hard-coded cooldown for same data

const processUserBriefing = async (bot: Telegraf<any>, user: IUser) => {
  try {
    const content = await executeToolForUser(user, 'get_assignments');
    
    let assignments: any[] = [];
    if (content && Array.isArray(content) && content.length > 0) {
        const block = content[0];
        if (block.type === 'text' && block.text) {
            const parsed = JSON.parse(block.text);
            assignments = parsed.assignments || [];
        }
    }

    if (assignments.length === 0) return;
    
    const now = Date.now();
    const thresholdMs = user.cronPendingAssignments.hoursBefore * 60 * 60 * 1000;
    
    const urgentAssignments = assignments.filter((assignment: any) => {
      const dueTime = assignment.end_timestamp; 
      const timeRemaining = dueTime - now;
      return timeRemaining > 0 && timeRemaining <= thresholdMs;
    });

    if (urgentAssignments.length > 0) {
      const currentIds = urgentAssignments.map(a => a.id || a.title).sort().join('|');
      const lastIds = lastAlertCache?.ids?.sort().join('|') || '';
      const timeSinceLast = now - (lastAlertCache?.timestamp || 0);

      // Deduplication Logic: Send only if data changed OR cooldown expired
      if (currentIds === lastIds && timeSinceLast < ALERT_COOLDOWN_MS) {
        if (process.env.DEBUG) console.log(`-> ⏰ [COOLDOWN] Assignment IDs redundant. Skipping duplicate AI alert.`);
        return;
      }

      if (process.env.DEBUG) console.log(`-> 🚨 Found ${urgentAssignments.length} urgent assignments for local user.`);

      const brainConfig = {
        provider: user.llmProvider as any,
        model: user.llmModelName || LLM_PROVIDERS[user.llmProvider as keyof typeof LLM_PROVIDERS]?.defaultModel || 'gpt-4o-mini',
        apiKey: user.llmApiKey as string,
        baseUrl: user.llmBaseUrl as string
      };

      const prompt = `
You are NewtonClaw. Notify ${user.firstName} about ${urgentAssignments.length} assignment(s) due within ${user.cronPendingAssignments.hoursBefore} hours. 

STRICT UI PROTOCOL:
- Use ━━━━━━━━━━━━━━━━━━━ for sections.
- For each assignment, use:
<b>TITLE</b>
• Subject: <code>[SUBJECT]</code>
• Due: <b>[DATE/TIME]</b>
<a href="URL">Submit Now →</a>

Data: ${JSON.stringify(urgentAssignments)}
`.trim();
      
      const response = await askBrain(
        [{ role: "user", content: prompt }], 
        [], 
        brainConfig, 
        user.llmProvider !== 'ollama'
      );

      const alertMessage = response.content;

      if (alertMessage) {
        await bot.telegram.sendMessage(user.telegramId, sanitizeForTelegram(alertMessage), { parse_mode: 'HTML' });
        
        // Update Cache
        lastAlertCache = {
            ids: urgentAssignments.map(a => a.id || a.title),
            timestamp: now
        };
        
        if (process.env.DEBUG) console.log(`   ✅ Alert delivered and cached.`);
      }
    }
  } catch (error) {
    console.error(`❌ Briefing error for user ${user.telegramId}:`, error);
  }
};

export const runPendingAssignmentsCron = (bot: Telegraf<any>) => {
  // PRODUCTION MODE: Check every 30 minutes
  cron.schedule('0 */30 * * * *', async () => {
    const user = getLocalUser();
    if (user.cronPendingAssignments.enabled && user.isConfigured && user.accessToken) {
      if (process.env.DEBUG) console.log("-> ⏰ Running Proactive Assignment Check...");
      await processUserBriefing(bot, user);
    }
  });
  
  // TEST MODE: Check every 30 seconds for rapid verification
  // cron.schedule('*/30 * * * * *', async () => {
  //   const user = getLocalUser();
  //   if (user.cronPendingAssignments.enabled && user.isConfigured && user.accessToken) {
  //     if (process.env.DEBUG) console.log("-> ⏰ Running Proactive Assignment Check (30s Test Mode)...");
  //     await processUserBriefing(bot, user);
  //   }
  // });
};

export const checkAndSendBootupBriefing = async (bot: Telegraf<any>) => {
  const user = getLocalUser();
  if (user.cronPendingAssignments.enabled && user.isConfigured && user.accessToken) {
    if (process.env.DEBUG) console.log("-> 🚀 Running Boot-up Briefing (Mobile Only)...");
    await processUserBriefing(bot, user);
  }
};
