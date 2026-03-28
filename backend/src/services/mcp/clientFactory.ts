import { McpPool } from './pool.js';

export const executeToolForUser = async (user: any, toolName: string, args: any = {}) => {
  if (!user.accessToken) throw new Error("User has no access token.");

  const pool = McpPool.getInstance();
  
  // 1. Get an active or fresh MCP client from the pool
  const client = await pool.getClientForUser(user);

  // 2. Execute the tool
  const result = await client.callTool({
    name: toolName,
    arguments: args
  });

  if (result.isError) {
      throw new Error(`MCP Tool Error: ${JSON.stringify(result.content)}`);
  }

  return result.content;
};
