import { McpPool } from './pool.js';
import chalk from 'chalk';

export const executeToolForUser = async (user: any, toolName: string, args: any = {}) => {
  if (!user.accessToken) {
    throw new Error("\n⚠️ **NEURAL UPLINK DISCONNECTED**\nYour Newton School session is missing or expired. To re-authorize, please run `newtonclaw` in your terminal and select `[3] Reconfigure Neural Uplink` to launch the browser login.\n");
  }

  const pool = McpPool.getInstance();
  
  // 1. Get an active or fresh MCP client from the pool
  const client = await pool.getClientForUser(user);

  // 2. Execute the tool
  const result = await client.callTool({
    name: toolName,
    arguments: args
  });

  if (result.isError) {
    const errorText = JSON.stringify(result.content);
    if (errorText.includes('Authentication required') || errorText.includes('authenticate') || errorText.includes('401')) {
      await pool.cleanupUser(user.telegramId.toString());
    }
    throw new Error(`MCP Tool Error: ${errorText}`);
  }

  return result.content;
};
