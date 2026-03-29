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

    // ─── Post-Processing: Extract payload from content blocks ───
    if (Array.isArray(result.content)) {
      const textBlock: any = result.content.find((c: any) => c.type === 'text' || (c as any).text);
      if (textBlock && textBlock.text) {
        try {
          const parsed = JSON.parse(textBlock.text);
          // If it's a Newton envelope { success: true, data: ... }, unwrap it
          return parsed.data || parsed.result || parsed;
        } catch {
          // If not valid JSON, return original text blocks
          return result.content;
        }
      }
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

import { fetchRivalApi } from '../interfaces/newton-scraper.js';

/**
 * PHASE 2: Fetch current user's performance and XP
 */
export const fetchMyStats = async (user: IUser) => {
  const hash = user.course_hash || '8adqgomb044s'; // Fallback to a common course hash if missing
  const response: any = await executeMcpTool(user, 'get_course_overview', { course_hash: hash });
  
  // Extract base stats
  const stats = {
    completedQuestions: response?.performance?.completed_assignment_questions || 0,
    totalXp: response?.xp?.total_earned || 0,
    rank: response?.xp?.overall_rank > 0 ? response.xp.overall_rank : 'N/A',
    courseTitle: response?.course_title || response?.title || 'Unknown Course'
  };

  try {
    // 💡 Enhancement: Fetch public profile to ensure Rank is accurate for the specific course hash
    const meResponse: any = await executeMcpTool(user, 'get_me', {});
    if (meResponse?.username) {
      const publicData = await fetchRivalApi(meResponse.username);
      if (publicData) {
        const myCourse = publicData.courses.find((c: any) => c.hash === hash);
        if (myCourse) {
          stats.totalXp = myCourse.xp;
          stats.rank = myCourse.rank > 0 ? myCourse.rank : 'N/A';
          stats.courseTitle = myCourse.title;
        }
      }
    }
  } catch (error) {
    // Silently fall back to base stats if public generic API fails
    console.debug("[CLI] Could not cross-reference personal rank with public API, using default.");
  }
  
  return stats;
};

/**
 * PHASE 2: Fetch Top 20 Leaderboard
 */
export const fetchTop20 = async (user: IUser) => {
  const response: any = await executeMcpTool(user, 'get_leaderboard', {});
  return response?.entries || [];
};
