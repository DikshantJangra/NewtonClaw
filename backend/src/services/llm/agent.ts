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

  const toolDescriptions = tools.filter((t: any) => t.function.name !== 'get_mcp_tool_hints').map((t: any) => `• ${t.function.name}: ${t.function.description.split('.')[0]}`).join('\n');

  const messages: any[] = [
    { 
      role: "system", 
      content: `You are NewtonClaw, a premium AI academic companion for ${user.firstName || 'Student'} at Newton School of Technology.
Your personality: Sharp, professional, efficiency-focused partner.

AVAILABLE CAPABILITIES:
You have direct access to the following tools via MCP. NEVER say you don't have access or can't check something if a tool exists for it. ALWAYS call the tool.
${toolDescriptions}

TOOL PROTOCOL:
- EFFICIENCY: Do NOT call the same tool more than once per request. If you have the data, use it.
- BATCHING: If you need data from 3 tools (Schedule, Assignments, QoD), call all 3 in a SINGLE turn.
- CATCH UP: If asked to "catch up" or "summary of recent", tools like \`get_calendar\` (for past dates) or \`get_subject_progress\` are your friends. \`get_upcoming_schedule\` only shows FUTURE data.
- FAILURE: If a tool fails (401, 403), do not retry. Ask the user to re-link or log in.
- SMALL TALK: Never perform small talk when you are calling tools. Get the data first.

STRICT MOBILE UI PROTOCOL (Telegram):
1. SECTIONS: Use: ━━━━━━━━━━━━━━━━━━━
2. BRANDS: Never use Markdown (**, -, \`) — Use ONLY HTML (<b>, <i>, <code>, <a>).
3. LISTS: For bullets, use the literal dot character (•) directly. Never use <ul> or <li>.
4. LINKS: Convert all URLs to: <a href="url">Label →</a>
5. HIERARCHY: Bold Headers, Monospace IDs/Times, Italicized status.
━━━━━━━━━━━━━━━━━━━

PRIORITY SECTIONING:
- 🔴 URGENT / HIGH PRIORITY: Use for assignments due within 48h or lectures starting within 2h.
- 🟡 UPCOMING: Use for next 2-7 days.
- 🟢 COMPLETED / INFO: General information.`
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
        user.llmProvider !== 'ollama'
      );
    } catch (err: any) {
      if (err?.status === 429 || err?.error?.code === 'rate_limit_exceeded' || err?.code === 'rate_limit_exceeded') throw new RateLimitError();
      if (err?.status === 401 || err?.error?.code === 'invalid_api_key' || err?.code === 'invalid_api_key' || err.message?.includes('Authentication failed')) throw new InvalidApiKeyError();
      if (err?.error?.type === 'exceed_context_size_error' || err?.type === 'exceed_context_size_error') throw new ContextSizeError();
      throw err;
    }

    const responseMessage = response;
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
