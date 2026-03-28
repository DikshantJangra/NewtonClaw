import cron from 'node-cron';
import { Telegraf } from 'telegraf';
import User from '../models/User.js';
import { executeToolForUser } from '../services/mcp/clientFactory.js';
import { sleepJitter } from '../utils/delay.js';
import { askBrain } from '../services/llm/brain.js';
import { LLM_PROVIDERS } from '../services/llm/constants.js';

export const runPendingAssignmentsCron = (bot: Telegraf<any>) => {
  // Run at minute 0 past every hour
  cron.schedule('0 * * * *', async () => {
    console.log("-> ⏰ Running Proactive Assignment Check...");

    // 1. Fetch only users who opted in
    const users = await User.find({ 
        'cronPendingAssignments.enabled': true, 
        isConfigured: true,
        accessToken: { $ne: null }
    });

    console.log(`-> 🕵️ Checking for ${users.length} enrolled users.`);

    for (const user of users) {
      try {
        // 2. Anti-DDoS Jitter (Wait 2-5 seconds between each user's check)
        await sleepJitter(2000, 5000);

        // 3. Deterministic Fetch (NO LLM USED HERE)
        const content = await executeToolForUser(user, 'get_assignments');
        
        let assignments: any[] = [];
        if (content && Array.isArray(content) && content.length > 0) {
            const block = content[0];
            if (block.type === 'text' && block.text) {
                const parsed = JSON.parse(block.text);
                assignments = parsed.assignments || [];
            }
        }

        if (assignments.length === 0) continue;
        
        // 4. Deterministic Filter
        const now = Date.now();
        const thresholdMs = (user as any).cronPendingAssignments.hoursBefore * 60 * 60 * 1000;
        
        const urgentAssignments = assignments.filter((assignment: any) => {
          // end_timestamp is in ms already
          const dueTime = assignment.end_timestamp; 
          const timeRemaining = dueTime - now;
          // Only alert for things due soon, but not already past
          return timeRemaining > 0 && timeRemaining <= thresholdMs;
        });

        // 5. The Gate: Do we need to alert the user?
        if (urgentAssignments.length > 0) {
          console.log(`-> 🚨 Found ${urgentAssignments.length} urgent assignments for ${user.telegramId}`);

          // 6. Generative Polish
          const brainConfig = {
            provider: (user as any).llmProvider,
            model: (user as any).llmModelName || LLM_PROVIDERS[(user as any).llmProvider as keyof typeof LLM_PROVIDERS]?.defaultModel || 'gpt-4o-mini',
            apiKey: (user as any).llmApiKey,
            baseUrl: (user as any).llmBaseUrl
          };

          const prompt = `
You are NewtonClaw, a premium academic assistant.
Alert the user (${user.firstName}) that they have ${urgentAssignments.length} assignment(s) due within the next ${(user as any).cronPendingAssignments.hoursBefore} hours. 

STRICT UI PROTOCOL (Telegram HTML):
1. Be urgent, sharp, but encouraging. 
2. Use <b>Bold</b> and <code>Monospace</code>. 
3. Include the deadline time clearly.

Data: ${JSON.stringify(urgentAssignments)}
`.trim();
          
          const response = await askBrain(
            [{ role: "user", content: prompt }], 
            [], 
            brainConfig, 
            (user as any).llmProvider !== 'ollama'
          );

          const alertMessage = response.content;

          // 7. Send the Strike
          if (alertMessage) {
            await bot.telegram.sendMessage(user.telegramId, alertMessage, { parse_mode: 'HTML' });
            console.log(`   ✅ Alert delivered to ${user.telegramId}`);
          }
        }

      } catch (error) {
        console.error(`❌ Cron error for user ${user.telegramId}:`, error);
      }
    }
  });
};
