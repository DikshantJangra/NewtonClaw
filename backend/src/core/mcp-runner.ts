import { McpPool } from '../services/mcp/pool.js';
import { IUser } from '../config/store.js';

/**
 * The Heart of the Local-First Architecture:
 * This spawns the @newtonschool/newton-mcp binary as a child process, 
 * injects the user's local access token, and executes the requested tool.
 */
export const executeMcpTool = async (user: IUser, toolName: string, args: any = {}) => {
  if (!user.accessToken) {
    throw new Error("\n⚠️ **NEURAL UPLINK DISCONNECTED**\nYour Newton School session is missing or expired. To re-authorize, please run `newtonclaw` in your terminal and select `[3] Reconfigure Neural Uplink` to launch the browser login.\n");
  }

  const pool = McpPool.getInstance();
  
  try {
    // 1. Acquire the local tool runner for this user
    const client = await pool.getClientForUser(user);

    // 2. Transmit the command to the local binary
    const result = await client.callTool({
      name: toolName,
      arguments: args
    });

    if (result.isError) {
      const errorMsg = JSON.stringify(result.content).toLowerCase();
      
      // If we detect a 401/expired session, we purge the local client pool
      if (errorMsg.includes('401') || errorMsg.includes('unauthorized') || errorMsg.includes('expired')) {
        await pool.cleanupUser(user.telegramId.toString());
        return "⚠️ **Newton Session Expired:** Your local token has timed out. Please run `newtonclaw` in your terminal and select `[3] Reconfigure Neural Uplink` to refresh your session.";
      }

      throw new Error(`MCP_EXECUTION_FAILURE: ${errorMsg}`);
    }

    return result.content;
  } catch (error: any) {
    const errorString = error.toString().toLowerCase();
    if (errorString.includes('401') || errorString.includes('unauthorized') || errorString.includes('expired')) {
      await pool.cleanupUser(user.telegramId.toString());
      return "⚠️ **Newton Session Expired:** Your local token has timed out. Please run `newtonclaw` in your terminal and select `[3] Reconfigure Neural Uplink` to refresh your session.";
    }
    throw error;
  }
};
