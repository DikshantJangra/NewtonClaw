import { fetchRivalApi, fetchRawProfile } from '../interfaces/newton-scraper.js';
import { fetchGithubStats, fetchLeetCodeStats } from '../interfaces/external-scrapers.js';

export interface PowerLevelReport {
    username: string;
    name: string;
    newtonXp: number;
    githubRepos: number;
    githubStars: number;
    leetcodeSolved: number;
    leetcodeRating: number;
    powerScore: number;
}

export async function calculatePowerLevel(username: string): Promise<PowerLevelReport> {
    // 1. Fetch Newton XP (Best active course)
    const newtonData = await fetchRivalApi(username);
    if (!newtonData || newtonData.courses.length === 0) {
        throw new Error("No active course data found on Newton School for this user.");
    }

    const bestCourse = newtonData.courses.reduce((prev, current) => (prev.xp > current.xp) ? prev : current);
    const newtonXp = bestCourse.xp;

    // 2. Fetch Raw Profile to find Github and LeetCode Links
    const rawProfile = await fetchRawProfile(username);
    const socialProfiles = rawProfile.social_profiles || [];

    let githubUrl = '';
    let leetcodeUrl = '';

    for (const social of socialProfiles) {
        const url = (social.url || '').toLowerCase();
        if (url.includes('github.com')) githubUrl = url;
        if (url.includes('leetcode.com')) leetcodeUrl = url;
    }

    // 3. Concurrent scraping
    const scrapePromises = [];
    
    let ghStats = { repos: 0, stars: 0 };
    let lcStats = { solved: 0, rating: 0 };

    if (githubUrl) {
        scrapePromises.push(
            fetchGithubStats(githubUrl).then(data => { ghStats = data; }).catch(() => {})
        );
    }
    
    if (leetcodeUrl) {
        scrapePromises.push(
            fetchLeetCodeStats(leetcodeUrl).then(data => { lcStats = data; }).catch(() => {})
        );
    }

    await Promise.allSettled(scrapePromises);

    // 4. Power Level Formula
    // Weights: NewtonXP=0.1 | LeetCodeSolved=50 | GitHubRepos=20 | GitHubStars=100 | LCRating=1
    const powerScore = Math.floor(
        (newtonXp * 0.1) + 
        (lcStats.solved * 50) + 
        (ghStats.repos * 20) + 
        (ghStats.stars * 100) +
        (lcStats.rating)
    );

    return {
        username,
        name: newtonData.name,
        newtonXp,
        githubRepos: ghStats.repos,
        githubStars: ghStats.stars,
        leetcodeSolved: lcStats.solved,
        leetcodeRating: lcStats.rating,
        powerScore
    };
}
