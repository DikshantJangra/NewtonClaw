import axios from 'axios';

export async function fetchGithubStats(githubUrl: string): Promise<{ repos: number, stars: number }> {
    try {
        let username = '';
        if (githubUrl.includes('github.com/')) {
            username = githubUrl.split('github.com/')[1].split('/')[0];
        } else {
            username = githubUrl;
        }

        // Fetch user data for repos count
        const userUrl = `https://api.github.com/users/${username}`;
        const userRes = await axios.get(userUrl, { headers: { 'User-Agent': 'NewtonClaw' } });
        const reposCount = userRes.data.public_repos || 0;

        // Fetch repos to calculate total stars (capped at 100 for performance)
        const reposUrl = `https://api.github.com/users/${username}/repos?per_page=100`;
        const reposRes = await axios.get(reposUrl, { headers: { 'User-Agent': 'NewtonClaw' } });
        let totalStars = 0;
        if (Array.isArray(reposRes.data)) {
            totalStars = reposRes.data.reduce((acc: number, repo: any) => acc + (repo.stargazers_count || 0), 0);
        }

        return {
            repos: reposCount,
            stars: totalStars
        };
    } catch (e: any) {
        return { repos: 0, stars: 0 };
    }
}

export async function fetchLeetCodeStats(leetcodeUrl: string): Promise<{ solved: number, rating: number }> {
    try {
        let username = '';
        if (leetcodeUrl.includes('leetcode.com/u/')) {
            username = leetcodeUrl.split('leetcode.com/u/')[1].split('/')[0];
        } else if (leetcodeUrl.includes('leetcode.com/')) {
            username = leetcodeUrl.split('leetcode.com/')[1].split('/')[0]; 
        } else {
            username = leetcodeUrl;
        }

        const query = `
        query getUserProfile($username: String!) {
            matchedUser(username: $username) {
                submitStats {
                    acSubmissionNum {
                        count
                    }
                }
            }
            userContestRanking(username: $username) {
                rating
            }
        }`;

        const response = await axios.post('https://leetcode.com/graphql', {
            query,
            variables: { username }
        }, {
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
            }
        });

        const statsArray = response.data?.data?.matchedUser?.submitStats?.acSubmissionNum;
        let totalSolved = 0;
        if (Array.isArray(statsArray)) {
            totalSolved = statsArray[0]?.count || 0;
        }

        const rating = Math.floor(response.data?.data?.userContestRanking?.rating || 0);

        return { solved: totalSolved, rating };
    } catch (e: any) {
        return { solved: 0, rating: 0 };
    }
}

export function extractSocialLinks(socialProfiles: any[]): { github: string, leetcode: string, codeforces: string } {
    const links = { github: '', leetcode: '', codeforces: '' };
    if (!socialProfiles || !Array.isArray(socialProfiles)) return links;
    for (const social of socialProfiles) {
        const url = (social.url || '').toLowerCase();
        if (url.includes('github.com')) links.github = url;
        if (url.includes('leetcode.com')) links.leetcode = url;
        if (url.includes('codeforces.com')) links.codeforces = url;
    }
    return links;
}

export async function fetchCodeforcesStats(codeforcesUrl: string): Promise<{ rating: number }> {
    try {
        let username = '';
        if (codeforcesUrl.includes('codeforces.com/profile/')) {
            username = codeforcesUrl.split('codeforces.com/profile/')[1].split(/[/?#]/)[0];
        } else {
            username = codeforcesUrl;
        }
        
        const url = `https://codeforces.com/api/user.info?handles=${username}`;
        const response = await axios.get(url, { headers: { 'User-Agent': 'NewtonClaw' } });
        if (response.data.status === 'OK' && response.data.result && response.data.result.length > 0) {
            return { rating: response.data.result[0].rating || 0 };
        }
        return { rating: 0 };
    } catch (e: any) {
        return { rating: 0 };
    }
}

