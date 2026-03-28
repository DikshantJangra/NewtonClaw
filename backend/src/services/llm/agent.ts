import { getAvailableToolsForLlm } from '../mcp/toolMapper.js';
import { executeToolForUser } from '../mcp/clientFactory.js';
import { minimizeToolResult } from '../mcp/minimizer.js';
import { getHintForTool } from '../mcp/hints.js';
import { askBrain } from './brain.js';
import { LLM_PROVIDERS } from './constants.js';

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
  const tools = await getAvailableToolsForLlm(user);
  
  // Inject internal hint tool for dynamic LLM context lookup
  tools.push({
    type: "function",
    function: {
      name: "get_mcp_tool_hints",
      description: "Get advanced usage instructions, filtering rules, and parameter hints for a specific MCP tool (e.g., getting date filters for get_assignments). Use this if you need to refine your tool calls.",
      parameters: {
        type: "object",
        properties: {
          tool_name: { type: "string", description: "The name of the tool, e.g., 'get_assignments'" }
        },
        required: ["tool_name"]
      }
    }
  });

  const toolDescriptions = tools.filter((t: any) => t.function.name !== 'get_mcp_tool_hints').map((t: any) => `- ${t.function.name}: ${t.function.description.split('.')[0]}`).join('\n');

  const messages: any[] = [
    { 
      role: "system", 
      content: `You are NewtonClaw, a premium AI academic companion for ${user.firstName || 'Student'} at Newton School of Technology.
Your personality: Sharp, professional, efficiency-focused partner.

AVAILABLE CAPABILITIES:
You have direct access to the following tools via MCP. NEVER say you don't have access or can't check something if a tool exists for it. ALWAYS call the tool.
${toolDescriptions}


TOOL PROTOCOL:
- EFFICIENCY: Do NOT call the same tool more than once per request.
- BATCHING: If you need data from 3 tools (Schedule, Assignments, QoD), call all 3 in a SINGLE turn.
- FILTERING/HINTS: If you want to filter results heavily but are unsure about exact parameter formats (e.g., timestamps, subject_hash), call \`get_mcp_tool_hints\` FIRST to read the advanced docs!
- FAILURE: If a tool fails (401, 403), do not retry. Ask the user to re-link or log in.
- SMALL TALK: Never perform small talk when you are calling tools. Get the data first.
- CAPABILITY GAPS: If the user asks for something no tool covers, don't frame it as a limitation. Be sharp and redirect: tell them what you're pulling instead and just do it. Example: for attendance, say "Newton's MCP doesn't expose attendance data yet — pulling your subject progress as the closest signal." then call get_subject_progress immediately.

STRICT UI PROTOCOL (Telegram HTML):
1. ONLY use these HTML tags: <b>, <i>, <u>, <s>, <code>, <pre>, <a href="...">. NEVER use <sub>, <sup>, <div>, <span>, <h1-6>, <br>, <p>, or any other tag — Telegram will reject them.
2. SECTIONS: Separate major topics using: ━━━━━━━━━━━━━━━━━━━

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

  const brainConfig = {
    provider: user.llmProvider,
    model: user.llmModelName || LLM_PROVIDERS[user.llmProvider as keyof typeof LLM_PROVIDERS]?.defaultModel || 'gpt-4o-mini',
    apiKey: user.llmApiKey,
    baseUrl: user.llmBaseUrl
  };

  for (let i = 0; i < 5; i++) {
    let response;
    try {
      response = await askBrain(
        messages, 
        tools, 
        brainConfig, 
        user.llmProvider !== 'ollama' // Simplified: assume native tools for cloud, fallback for ollama if needed
      );
    } catch (err: any) {
      if (err?.status === 429 || err?.error?.code === 'rate_limit_exceeded' || err?.code === 'rate_limit_exceeded') throw new RateLimitError();
      if (err?.status === 401 || err?.error?.code === 'invalid_api_key' || err?.code === 'invalid_api_key' || err.message?.includes('Authentication failed')) throw new InvalidApiKeyError();
      if (err?.error?.type === 'exceed_context_size_error' || err?.type === 'exceed_context_size_error') throw new ContextSizeError();
      throw err;
    }

    const responseMessage = response; // brain.ts returns choice message directly or similar
    messages.push(responseMessage);

    if (responseMessage.tool_calls) {
      for (const toolCall of responseMessage.tool_calls) {
        const functionName = toolCall.function.name as string;
        const functionArgs = toolCall.function.arguments;
        
        console.log(`-> 🧠 Agent decided to use tool: ${functionName}`);

        if (functionName === 'get_mcp_tool_hints') {
          const hint = getHintForTool(functionArgs.tool_name);
          messages.push({
            tool_call_id: toolCall.id,
            role: "tool",
            name: functionName,
            content: hint,
          });
          continue;
        }

        try {
          const rawData = await executeToolForUser(user, functionName, functionArgs);

          // Run the Data Minimizer
          const minimizedContent = minimizeToolResult(functionName, rawData);

          messages.push({
            tool_call_id: toolCall.id,
            role: "tool",
            name: functionName,
            content: minimizedContent,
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
      finalResponse = responseMessage.content || "";
      isDone = true;
      break; 
    }
  }

  if (!isDone) {
    return "⚠️ I had to use too many tools to figure this out and timed out. Could you be more specific?";
  }

  return finalResponse;
};

