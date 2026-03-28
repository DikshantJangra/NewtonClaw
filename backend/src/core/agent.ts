import { getAvailableToolsForLlm } from '../services/mcp/toolMapper.js';
import { executeMcpTool } from './mcp-runner.js';
import { minimizeToolResult } from '../services/mcp/minimizer.js';
import { getHintForTool } from '../services/mcp/hints.js';
import { askBrain } from '../services/llm/brain.js';
import { LLM_PROVIDERS } from '../services/llm/constants.js';
import { IUser } from '../config/store.js';

export class RateLimitError extends Error {
  constructor() { super('rate_limit_exceeded'); this.name = 'RateLimitError'; }
}

export class InvalidApiKeyError extends Error {
  constructor() { super('invalid_api_key'); this.name = 'InvalidApiKeyError'; }
}

export class ContextSizeError extends Error {
  constructor() { super('exceed_context_size_error'); this.name = 'ContextSizeError'; }
}

export const processUserMessage = async (user: IUser, userMessage: string, interfaceMode: 'terminal' | 'telegram' = 'terminal'): Promise<string> => {
  const tools = await getAvailableToolsForLlm(user);
  
  // Hint Tool
  tools.push({
    type: "function",
    function: {
      name: "get_mcp_tool_hints",
      description: "Get advanced usage instructions, filtering rules, and parameter hints for a specific MCP tool.",
      parameters: {
        type: "object",
        properties: {
          tool_name: { type: "string" }
        },
        required: ["tool_name"]
      }
    }
  });

  const toolDescriptions = tools.map((t: any) => `• ${t.function.name}: ${t.function.description}`).join('\n');
  
  let disconnectedWarning = "";
  if (!user.accessToken) {
    disconnectedWarning = `\n━━━━━━━━━━━━━━━━━━━\n⚠️ **NEURAL UPLINK DISCONNECTED**\nYou currently have NO access to student data (assignments, courses, etc.). If the user asks for personal or academic information, explain that their Newton session has expired or is missing, and they must run 'newtonclaw' in their terminal and select '[3] Reconfigure Neural Uplink' to re-authorize.`;
  }

  const terminalStyleMsg = interfaceMode === 'terminal' 
    ? "TERMINAL MODE ACTIVE: Avoid using emojis and markdown bolding (**). Instead, rely on the HTML tags below (which will be converted to colors)."
    : "TELEGRAM MODE ACTIVE: Emojis and Telegram HTML allowed.";

  const messages: any[] = [
    { 
      role: "system", 
      content: `You are NewtonClaw, a premium AI academic companion for ${user.firstName || 'Student'}.
${terminalStyleMsg}
- Be professional, sharp, and concise.
- Use <b>Bold</b> and <i>Italic</i> tags for emphasis.
- DO NOT use markdown bolding (**) or emojis (except for the status circles below).
AVAILABLE CAPABILITIES:
You have access to:
${toolDescriptions}

Always call the tool if the information is available there. 
Don't small talk while executing tools. 
Format your responses for a high-fidelity terminal using: <b>, <i>, <u>, <s>, <code>, <pre>, <ul>, <li>, <time>, <date>.
━━━━━━━━━━━━━━━━━━━
NEWTONIAN TERMINAL PROTOCOL:
1. PERSONALITY: You are sharp, academic, and slightly witty (using Newtonian physics metaphors when appropriate).
2. FORMATTING: ONLY use the HTML tags listed above. DO NOT use markdown like ** or [text](url). 
3. LINK STYLE: To provide a link, use <a>link text</a> if requested, but otherwise just use: [Link Name](URL). 
4. STRUCTURE: Use <ul> and <li> for lists. Use <time> for class hours and <date> for dates.
━━━━━━━━━━━━━━━━━━━${disconnectedWarning}
━━━━━━━━━━━━━━━━━━━`.trim() 
    },
    { role: "user", content: userMessage }
  ];

  const brainConfig = {
    provider: user.llmProvider as any,
    model: user.llmModelName || LLM_PROVIDERS[user.llmProvider as keyof typeof LLM_PROVIDERS]?.defaultModel || 'gpt-4o-mini',
    apiKey: user.llmApiKey as string,
    baseUrl: user.llmBaseUrl as string
  };

  let isDone = false;
  let finalResponse = "";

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
      if (err?.status === 429) throw new RateLimitError();
      if (err?.status === 401) throw new InvalidApiKeyError();
      if (err?.error?.type === 'exceed_context_size_error') throw new ContextSizeError();
      throw err;
    }

    const responseMessage = response; 
    messages.push(responseMessage);

    if (responseMessage.tool_calls) {
      for (const toolCall of responseMessage.tool_calls) {
        const functionName = toolCall.function.name as string;
        const functionArgs = toolCall.function.arguments;
        
        if (functionName === 'get_mcp_tool_hints') {
          const hint = getHintForTool(functionArgs.tool_name);
          messages.push({ tool_call_id: toolCall.id, role: "tool", name: functionName, content: hint });
          continue;
        }

        try {
          const rawData = await executeMcpTool(user, functionName, functionArgs);
          const minimizedContent = minimizeToolResult(functionName, rawData);
          messages.push({ tool_call_id: toolCall.id, role: "tool", name: functionName, content: minimizedContent });
        } catch (error: any) {
          messages.push({ tool_call_id: toolCall.id, role: "tool", name: functionName, content: `Error: ${error.message}` });
        }
      }
    } else {
      finalResponse = responseMessage.content || "";
      isDone = true;
      break; 
    }
  }

  return isDone ? finalResponse : "⚠️ Exceeded reasoning turns.";
};
