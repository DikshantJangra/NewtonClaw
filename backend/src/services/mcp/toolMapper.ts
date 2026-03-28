import { McpPool } from './pool.js';

// Translates MCP tool format into the standard OpenAI/Groq function calling format
export const getAvailableToolsForLlm = async (user: any) => {
  if (!user.accessToken) return [];
  
  const client = await McpPool.getInstance().getClientForUser(user);
  
  // Fetch tools directly from the Newton binary
  const mcpTools = await client.listTools();
  
  return mcpTools.tools.map((tool: any) => ({
    type: "function",
    function: {
      name: tool.name,
      description: tool.description || `Execute the ${tool.name} action.`,
      parameters: tool.inputSchema // MCP natively uses JSON schema for inputs!
    }
  }));
};
