import { getAvailableToolsForLlm } from '../mcp/toolMapper.js';
import { executeToolForUser } from '../mcp/clientFactory.js';
import { getLlmClientForUser } from './provider.js'; 

export const processAgenticQuery = async (user: any, userMessage: string) => {
  const llmClient = getLlmClientForUser(user);
  const tools = await getAvailableToolsForLlm(user);
  
  // 1. Initialize the conversation with the System Prompt
  const messages: any[] = [
    { 
      role: "system", 
      content: `You are NewtonClaw, an elite academic assistant for ${user.firstName}. 
                You have access to their college portal via tools. 
                If a user asks a question, use the tools to find the answer. 
                Be concise, highly formatted (use bolding and lists), and conversational. 
                Do not expose raw JSON to the user.` 
    },
    { role: "user", content: userMessage }
  ];

  // 2. The Execution Loop (Allows the LLM to call multiple tools in a row)
  let isDone = false;
  let finalResponse = "";

  // Safeguard against infinite loops (max 5 tool calls per message)
  for (let i = 0; i < 5; i++) {
    // Call the LLM
    const response = await llmClient.chat.completions.create({
      model: user.llmModelName || "gpt-4o-mini", // Fallback if not set
      messages: messages,
      tools: tools.length > 0 ? tools : undefined,
      tool_choice: tools.length > 0 ? "auto" : undefined,
    });

    const responseMessage = response.choices[0].message;
    messages.push(responseMessage); // Add the LLM's thought to the history

    // 3. Check if the LLM wants to call a tool
    if (responseMessage.tool_calls) {
      for (const toolCall of responseMessage.tool_calls) {
        const functionName = toolCall.function.name;
        const functionArgs = JSON.parse(toolCall.function.arguments);
        
        console.log(`-> 🧠 Agent decided to use tool: ${functionName}`);

        try {
          // ACT: Execute the tool via your MCP Pool
          const rawData = await executeToolForUser(user, functionName, functionArgs);
          
          // Append the tool's result back to the conversation history
          messages.push({
            tool_call_id: toolCall.id,
            role: "tool",
            name: functionName,
            content: JSON.stringify(rawData),
          });
        } catch (error: any) {
          // If the tool fails (e.g. session expired), tell the LLM so it can inform the user
          messages.push({
            tool_call_id: toolCall.id,
            role: "tool",
            name: functionName,
            content: `Error executing tool: ${error.message}`,
          });
        }
      }
      // Loop continues so the LLM can read the tool output and generate a final answer
    } else {
      // 4. No more tools needed. The LLM has generated standard text.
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
