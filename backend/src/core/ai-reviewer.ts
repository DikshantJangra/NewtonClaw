import { fetchRawProfile } from '../interfaces/newton-scraper.js';
import { getLocalUser } from '../config/store.js';
import { askBrain } from '../services/llm/brain.js';
import { LLM_PROVIDERS } from '../services/llm/constants.js';

export async function generateProfileReview(username: string, mode: 'roast' | 'review'): Promise<string> {
    const rawData = await fetchRawProfile(username);

    // Minimize Data
    const minimizedData = {
        name: (rawData.first_name || '') + ' ' + (rawData.last_name || ''),
        bio: rawData.profile?.bio || '',
        college: rawData.educations?.length > 0 ? rawData.educations[0].school : 'Unknown',
        graduationYear: rawData.educations?.length > 0 ? rawData.educations[0].end_year : 'Unknown',
        skills: (rawData.self_skills || []).map((s: any) => s.topic?.title || ''),
        experiences: (rawData.experiences || []).map((e: any) => ({
            company: e.company_name,
            role: e.title,
            description: e.description
        })),
        projects: (rawData.projects || []).map((p: any) => ({
            title: p.title,
            description: p.description
        }))
    };

    const user = getLocalUser();

    if (!user.llmProvider) {
        throw new Error("No Engine selected. Please run `/engine` to configure an LLM first.");
    }

    const brainConfig = {
        provider: user.llmProvider as any,
        model: user.llmModelName || LLM_PROVIDERS[user.llmProvider as keyof typeof LLM_PROVIDERS]?.defaultModel || 'gpt-4o-mini',
        apiKey: user.llmApiKey as string,
        baseUrl: user.llmBaseUrl as string
    };

    let systemPrompt = '';
    if (mode === 'roast') {
        systemPrompt = `You are a ruthless tech Twitter troll and a savage stand-up comedian. Your ONLY job is to brutally roast this developer's JSON profile. 

RULES:
1. NO constructive feedback. NO advice. NO bullet points of "areas to improve".
2. Be mean, sarcastic, and hilarious. 
3. Mock their empty bio, laugh at their distant graduation year, and flame them for listing basic HTML/CSS like it's an actual flex. 
4. Keep it under 6 sentences. 
5. End with a crushing one-liner about how many assignments they need to catch up.`;
    } else {
        systemPrompt = "You are a constructive tech recruiter. Highlight the strengths in this student's profile and suggest 2 specific areas for improvement. Use standard markdown formatting. No emojis.";
    }

    const messages = [
        { role: 'user', content: `${systemPrompt}\n\nJSON Data: ${JSON.stringify(minimizedData)}` }
    ];

    try {
        const response = await askBrain(messages, [], brainConfig, user.llmProvider !== 'ollama');
        return response.content || "⚠️ The AI returned an empty response. It might be struggling to process this profile.";
    } catch (e: any) {
        throw new Error(`AI Request Failed: ${e.message}`);
    }
}
