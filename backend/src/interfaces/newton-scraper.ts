import axios from 'axios';
import { getRivals, updateLocalUser, getLocalUser } from '../config/store.js';

export interface IRivalStats {
  name: string;
  xp: number;
}

/**
 * 🕵️ THE HIDDEN FRIEND FETCHER
 * Uses Newton's internal v1 JSON API to grab stats directly.
 */
export async function fetchRivalApi(username: string): Promise<{ name: string, courses: any[] } | null> {
  const profileUrl = `https://my.newtonschool.co/api/v1/user/${username}/`;
  const achievementsUrl = `https://my.newtonschool.co/api/v1/user/${username}/course_achievements/`;
  const user = getLocalUser();

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko)',
    ...(user.accessToken ? { 'Authorization': `Bearer ${user.accessToken}` } : {}),
    ...(user.accessToken ? { 'Cookie': `access_token=${user.accessToken};` } : {})
  };

  try {
    // 1. Parallel fetch for speed
    const [profileRes, achievementsRes] = await Promise.all([
      axios.get(profileUrl, { headers, timeout: 10000 }),
      axios.get(achievementsUrl, { headers, timeout: 10000 })
    ]);

    const profileData = profileRes.data;
    const achievementsData = achievementsRes.data;

    const realName = [profileData.first_name, profileData.last_name].filter(Boolean).join(' ') || username;

    // 2. Filter valid courses (where they actually have XP/Rank)
    const validCourses = (achievementsData.course_achievements || [])
      .filter((c: any) => c.total_earned_points > 0)
      .map((c: any) => ({
        hash: c.course.hash,
        title: c.course.short_display_name || c.course.title,
        xp: c.total_earned_points,
        rank: c.overall_rank > 0 ? c.overall_rank : 'N/A'
      }));

    return {
      name: realName,
      courses: validCourses
    };
  } catch (error: any) {
    if (error.response?.status === 404 || error.response?.status === 403) {
      throw new Error(`User not found or profile is private.`);
    }
    console.warn(`[API FETCHER] Failed to fetch data for ${username}: ${error.message}`);
    
    throw new Error(`Failed to scout rival. Newton School returned: ${error.message}`);
  }
}

/**
 * Helper to keep local config in sync with scraped data
 */
function updateRivalCache(username: string, xp: number) {
  const rivals = getRivals();
  const index = rivals.findIndex(r => r.username === username);
  
  if (index !== -1 && rivals[index].lastKnownXp !== xp) {
    const updatedRivals = [...rivals];
    updatedRivals[index] = {
      ...updatedRivals[index],
      lastKnownXp: xp
}
    updateLocalUser({ watchlist: updatedRivals });
  }
}

export async function fetchRawProfile(username: string): Promise<any> {
    const profileUrl = `https://my.newtonschool.co/api/v1/user/${username}/`;
    const user = getLocalUser();
  
    const headers = {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      ...(user.accessToken ? { 'Authorization': `Bearer ${user.accessToken}` } : {}),
      ...(user.accessToken ? { 'Cookie': `access_token=${user.accessToken};` } : {})
    };
  
    try {
      const response = await axios.get(profileUrl, { headers, timeout: 10000 });
      return response.data;
    } catch (error: any) {
      if (error.response?.status === 404 || error.response?.status === 403) {
        throw new Error(`User not found or profile is private.`);
      }
      throw new Error(`Failed to fetch raw profile: ${error.message}`);
    }
}
