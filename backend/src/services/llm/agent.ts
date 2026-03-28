import { getAvailableToolsForLlm } from '../mcp/toolMapper.js';
import { executeToolForUser } from '../mcp/clientFactory.js';
import { getLlmClientForUser, getModelForUser } from './provider.js';

export class RateLimitError extends Error {
  constructor() { super('rate_limit_exceeded'); this.name = 'RateLimitError'; }
}

export class InvalidApiKeyError extends Error {
  constructor() { super('invalid_api_key'); this.name = 'InvalidApiKeyError'; }
}

export class ContextSizeError extends Error {
  constructor() { super('exceed_context_size_error'); this.name = 'ContextSizeError'; }
}

export const processAgenticQuery = async (user: any, userMessage: string) => {
  const llmClient = getLlmClientForUser(user);
  const tools = await getAvailableToolsForLlm(user);
  
  const messages: any[] = [
    { 
      role: "system", 
      content: `You are NewtonClaw, a premium AI academic companion for ${user.firstName || 'Student'} at Newton School of Technology.
Your personality: Sharp, professional, efficiency-focused partner.

TOOL PROTOCOL:
- EFFICIENCY: Do NOT call the same tool more than once per request.
- BATCHING: If you need data from 3 tools (Schedule, Assignments, QoD), call all 3 in a SINGLE turn.
- FAILURE: If a tool fails (401, 403), do not retry. Ask the user to re-link or log in.
- SMALL TALK: Never perform small talk when you are calling tools. Get the data first.

STRICT UI PROTOCOL (Telegram HTML):
1. SECTIONS: Separate major topics using: ━━━━━━━━━━━━━━━━━━━

2. PRIORITY SECTIONING:
   - 🔴 URGENT / HIGH PRIORITY: Use for assignments due within 48h or lectures starting within 2h.
   - 🟡 UPCOMING: Use for next 2-7 days.
   - 🟢 COMPLETED / INFO: General information.
3. SCHEDULES: 
   - Group by DATE (e.g., <b>📅 Monday, March 30</b>).
   - Use monospaced font for times: <code>[09:00 - 10:30]</code>.
   - Bullet points for lecture names.
4. ASSIGNMENTS:
   - Clearly state the DUE DATE first in bold.
   - Use <code>[SUBJECT]</code> tags.
5. LINKS: Convert all URLs to clean <a> tags: <a href="url">Label text →</a>
6. QoD: Present Question of the Day in a "Daily Challenge" card format using bold/mono.
7. MAX LENGTH: For many items, show ONLY the 3 most urgent and add a "Show All" hint.

EXAMPLE STRUCTURE:
━━━━━━━━━━━━━━━━━━━
<b>📅 TODAY'S BRIEFING</b>
━━━━━━━━━━━━━━━━━━━

🔴 <b>URGENT ASSIGNMENTS</b>
• <b>Mar 29:</b> [DVA] Bivariate Analysis <i>(24h left!)</i>
<a href="#">Submit Here →</a>

📅 <b>LECTURES: Mar 30</b>
• <code>[09:00 - 10:30]</code> SD - E
• <code>[10:30 - 12:00]</code> DVA - E

📌 <b>DAILY CHALLENGE</b>
<b>Peak Sequence Finder</b>
🔥 Streak: 0 | 🏆 Best: 13
<a href="#">Accept Challenge →</a>

━━━━━━━━━━━━━━━━━━━` 
    },
    { role: "user", content: userMessage }
  ];

  let isDone = false;
  let finalResponse = "";

  for (let i = 0; i < 5; i++) {
    let response;
    try {
      response = await llmClient.chat.completions.create({
        model: getModelForUser(user),
        messages,
        tools: tools.length > 0 ? tools : undefined,
        tool_choice: tools.length > 0 ? "auto" : undefined,
      });
    } catch (err: any) {
      if (err?.status === 429 || err?.error?.code === 'rate_limit_exceeded' || err?.code === 'rate_limit_exceeded') throw new RateLimitError();
      if (err?.status === 401 || err?.error?.code === 'invalid_api_key' || err?.code === 'invalid_api_key') throw new InvalidApiKeyError();
      if (err?.error?.type === 'exceed_context_size_error' || err?.type === 'exceed_context_size_error') throw new ContextSizeError();
      throw err;
    }

    const responseMessage = response.choices[0].message;
    messages.push(responseMessage);

    if (responseMessage.tool_calls) {
      for (const toolCall of responseMessage.tool_calls) {
        const functionName = toolCall.function.name as string;
        const functionArgs = JSON.parse(toolCall.function.arguments);
        
        console.log(`-> 🧠 Agent decided to use tool: ${functionName}`);

        try {
          let rawData = await executeToolForUser(user, functionName, functionArgs);
          
          const cleanObj = (obj: any): any => {
            if (Array.isArray(obj)) return obj.map(cleanObj).slice(0, 40);
            if (obj && typeof obj === 'object') {
              const { id, _id, instructor_id, course_hash, user_id, student_id, ...rest } = obj;
              return Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, cleanObj(v)]));
            }
            return obj;
          };

          const formattedData = cleanObj((rawData as any)?.data || rawData);

          messages.push({
            tool_call_id: toolCall.id,
            role: "tool",
            name: functionName,
            content: JSON.stringify(formattedData),
          });
        } catch (error: any) {
          messages.push({
            tool_call_id: toolCall.id,
            role: "tool",
            name: functionName,
            content: `Error executing tool: ${error.message}`,
          });
        }
      }
    } else {
      finalResponse = responseMessage.content;
      isDone = true;
      break; 
    }
  }

  if (!isDone) {
    return "⚠️ I had to use too many tools to figure this out and timed out. Could you be more specific?";
  }

  return finalResponse;
};
