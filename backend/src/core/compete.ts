import { fetchMyStats, fetchTop20 } from './mcp-runner.js';
import { fetchRivalApi } from '../interfaces/newton-scraper.js';
import { getLocalUser } from '../config/store.js';

/**
 * 🧠 THE COMPETITION CORE (THE BRAIN)
 * Calculates the exact "grind" needed to overtake rivals
 * based on the ~68 XP per task baseline.
 */

export interface IGrindReport {
  gap: number;
  assignmentsNeeded: number;
  status: 'winning' | 'grinding';
}

/**
 * The Math Engine: Calculates assignments needed to close the gap
 */
export function calculateGrind(myXp: number, targetXp: number): IGrindReport {
  const gap = targetXp - myXp;
  
  if (gap <= 0) {
    return {
      gap: gap, // Negative gap means we are ahead
      assignmentsNeeded: 0,
      status: 'winning'
    };
  }

  // Baseline: 1 completed task averages to ~68 XP
  const assignmentsNeeded = Math.ceil(gap / 68);
  
  return {
    gap,
    assignmentsNeeded,
    status: 'grinding'
  };
}

/**
 * The Core Service: Generates a comprehensive comparison report
 */
export async function generateCompeteReport(
  targetUsername?: string, 
  selectedCourseHash?: string, 
  precomputedTargetXp?: number,
  precomputedTargetName?: string,
  precomputedTargetRank?: number | string,
  precomputedTargetCourseTitle?: string
) {
  const user = getLocalUser();
  
  // Step A: Fetch current user stats with a Smart Fallback for cross-branch access
  let myHash = selectedCourseHash || user.course_hash || '8adqgomb044s';
  let myStats;

  try {
    myStats = await fetchMyStats({ ...user, course_hash: myHash });
  } catch (error: any) {
    const errorMsg = error.message.toLowerCase();
    // If we hit a 404 or MCP error -32603, it's likely a cross-branch permission error
    if (selectedCourseHash && (errorMsg.includes('404') || errorMsg.includes('-32603') || errorMsg.includes('unauthorized'))) {
      const defaultHash = user.course_hash || '8adqgomb044s';
      
      // Only retry if the failed hash wasn't already our default hash
      if (myHash !== defaultHash) {
        myHash = defaultHash;
        myStats = await fetchMyStats({ ...user, course_hash: myHash });
      } else {
        throw error;
      }
    } else {
      throw error;
    }
  }
  
  if (!myStats || myStats.totalXp === undefined) {
    throw new Error("Unable to fetch your current XP for this course. Please ensure your session is active.");
  }

  // Step B: Determine the target
  let targetXp = precomputedTargetXp || 0;
  let targetName = precomputedTargetName || 'Unknown Rival';
  let targetRank: number | string = precomputedTargetRank || 'N/A';
  let targetSource = (precomputedTargetXp !== undefined) ? 'interactive' : 'none';
  let targetCourseTitle = precomputedTargetCourseTitle || 'Unknown Course';

  // If we don't have precomputed data (e.g. CLI called directly or Rank #1 logic)
  if (!precomputedTargetXp) {
    // 1. Fetch Top 20 for reference
    const top20 = await fetchTop20(user);

    if (targetUsername) {
      const searchNormalized = targetUsername.toLowerCase().replace(/_/g, ' ');
      // Look for target in Top 20 first
      const rivalInTop20 = top20.find((entry: any) => {
        const entryName = entry.name?.toLowerCase() || '';
        const entryUsername = entry.username?.toLowerCase() || '';
        return entryName.includes(searchNormalized) || 
               entryUsername === searchNormalized ||
               entryName.includes(targetUsername.toLowerCase());
      });

      if (rivalInTop20) {
        targetXp = rivalInTop20.xp || rivalInTop20.totalXp || 0;
        targetName = rivalInTop20.name || targetUsername;
        targetRank = rivalInTop20.rank || 'Top 20';
        targetSource = 'leaderboard';
        targetCourseTitle = 'Main Battlefield';
      } else {
        // Not in Top 20, use the API fetcher
        const scrapedData = await fetchRivalApi(targetUsername);
        if (scrapedData && scrapedData.courses.length > 0) {
          // If called non-interactively, default to the first valid course
          const firstCourse = scrapedData.courses[0];
          targetXp = firstCourse.xp;
          targetName = scrapedData.name;
          targetRank = firstCourse.rank;
          targetSource = 'scraper';
          targetCourseTitle = firstCourse.title;
        } else {
          throw new Error(`User not found or profile is private.`);
        }
      }
    } else {
      // No target provided: Target the #1 player
      if (top20 && top20.length > 0) {
        const boss = top20[0];
        targetXp = boss.xp || boss.totalXp || 0;
        targetName = boss.name || 'The Legend';
        targetRank = 1;
        targetSource = 'leaderboard';
        targetCourseTitle = 'Main Battlefield';
      } else {
        throw new Error("Target #1 player not found (leaderboard empty). Please specify a username.");
      }
    }
  }

  // Step C: Run the math
  const grindReport = calculateGrind(myStats.totalXp, targetXp);

  // Step D: Return structured report
  return {
    myStats: {
      name: user.firstName || 'You',
      xp: myStats.totalXp,
      tasks: myStats.completedQuestions,
      rank: myStats.rank ?? 'N/A',
      course: myHash,
      courseTitle: myStats.courseTitle
    },
    targetStats: {
      name: targetName,
      xp: targetXp,
      rank: targetRank ?? 'N/A',
      courseTitle: targetCourseTitle,
      source: targetSource
    },
    grindReport
  };
}
