import { input, select } from '@inquirer/prompts';
import autocomplete from 'inquirer-autocomplete-standalone';
import chalk from 'chalk';
import ora from 'ora';
import figlet from "figlet";
import path from 'path';
import { fileURLToPath } from 'url';
import { getLocalUser, updateLocalUser } from '../config/store.js';
import { processUserMessage } from '../core/agent.js';
import { executeMcpTool } from '../core/mcp-runner.js';
import { getAvailableToolsForLlm } from '../services/mcp/toolMapper.js';
import { startTelegramDaemon } from '../interfaces/telegram.js';
import { runOnboarding, loadConfig, runTelegramOnboarding, openTelegramBotLink, runEngineOnboarding, runCronOnboarding } from '../cli/onboarding.js';
import { isGoogleAuthenticated } from '../config/store.js';
import { listenForCodeAndExchange } from '../interfaces/google-calendar.js';
import { performSync } from '../core/calendar-sync.js';
import { generateGoogleDeepLink } from '../utils/calendar-links.js';
import { generateCompeteReport } from '../core/compete.js';
import { addRivalToWatchlist, getRivals, removeRivalFromWatchlist } from '../config/store.js';
import { fetchRivalApi, fetchRawProfile } from './newton-scraper.js';
import { calculatePowerLevel } from '../core/power-level.js';
import { generateProfileReview } from '../core/ai-reviewer.js';
import { fetchGithubStats, fetchLeetCodeStats, fetchCodeforcesStats, extractSocialLinks } from './external-scrapers.js';
const SLASH_COMMANDS = [
    { name: '/bot - Setup/configure Telegram Bot', value: '/bot' },
    { name: '/cron - Manage proactive background jobs', value: '/cron' },
    { name: '/run - Execute a direct MCP command', value: '/run' },
    { name: '/engine - Change LLM provider/model', value: '/engine' },
    { name: '/sync - Sync Newton Schedule to Google Calendar', value: '/sync' },
    { name: '/watch [username] - Add or view your leaderboard hitlist', value: '/watch' },
    { name: '/compete [username] - Compare XP and calculate the grind', value: '/compete' },
    { name: '/power <username> - Calculate True Dev Power Level', value: '/power' },
    { name: '/whois <username> - Complete developer dossier dump', value: '/whois' },
    { name: '/roast <username> - Brutal AI resume roast', value: '/roast' },
    { name: '/review <username> - Constructive AI profile review', value: '/review' },
    { name: '/clear - Clear chat memory', value: '/clear' },
    { name: '/logout - Wipe credentials and exit', value: '/logout' },
    { name: '/exit - Close the session', value: '/exit' }
];

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const CLAW_MESSAGES = [
    "Applying Newton's claws...",
    "NewtonClaw in motion...",
    "For every action, NewtonClaw responds...",
    "Calculating forces... NewtonClaw engaged!",
    "Claws of Newton are activating...",
    "Sharpening claws... NewtonClaw loading...",
    "NewtonClaw is clawing into action...",
    "Sharpening claws... obeying physics (mostly).",
    "NewtonClaw is clawing into action... hide your apples.",
    "Claws of Newton activated. Resistance is futile.",
    "Grabbing physics by the claws...",
    "Clawing through equations... send help.",
    "Force = mass × CLAWceleration. 😏",
    "Sharpening claws... physics may not survive.",
    "Running clawculations... numbers are scared.",
    "Claws of Newton activated... laws slightly bent.",
    "NewtonClaw online... claws > laws.",
    "Force = mass × CLAWceleration.",
    "Extending claws... violating minor laws of physics...",
    "Claw engaged. Reality is being gently scratched.",
    "NewtonClaw online... claws > laws.",
    "Clawing at gravity... it seems upset.",
    "Running clawculations... numbers are scared.",
    "Claws out. Brain optional. Physics inevitable.",
    "Scratching the surface of newton... aggressively.",
    "Claw.exe has stopped obeying Newton."
];

const formatDiff = (youNum: number | string, targetNum: number | string) => {
  const you = Number(youNum) || 0;
  const target = Number(targetNum) || 0;
  const diff = you - target;
  if (diff > 0) return chalk.green(`+${diff}`);
  if (diff < 0) return chalk.red(`${diff}`);
  return chalk.gray(`0`);
};

const makeRow = (label: string, youStr: string, tgtStr: string, diffStr: string) => {
  return `│ ${label.padEnd(12)} │ ${youStr.padEnd(12)} │ ${tgtStr.padEnd(12)} │ ${padAnsi(diffStr, 8)} │`;
};

const drawTugOfWar = (myXp: number, targetXp: number) => {
    const total = (myXp + targetXp) || 1;
    const myPct = (myXp / total) * 100;
    const barLength = 40;
    const myChars = Math.round((myPct / 100) * barLength);
    const rChars = Math.max(0, barLength - myChars);
    
    const left = chalk.cyan('█'.repeat(myChars));
    const right = chalk.magenta('░'.repeat(rChars));
    return `  [${left}${right}]`;
};

const padAnsi = (str: string, length: number) => {
    const stripped = str.replace(/\u001B\[[;?]*[0-9;]*[mGJK]/g, '');
    const pad = ' '.repeat(Math.max(0, length - stripped.length));
    return str + pad;
};

export const startCliMode = async () => {
    let config = loadConfig();
    let user = getLocalUser();

    console.clear();
    console.log(chalk.cyanBright(figlet.textSync("NewtonClaw", { font: "Standard" })));
    
    if (user.firstName && user.isConfigured && user.accessToken) {
        console.log(chalk.whiteBright.bold(`👋  Welcome back, ${user.firstName}! Ready to dominate? 🍎\n`));
    } else {
        console.log(chalk.cyan("[ TERMINAL PRIVACY MODE ] // DATA NEVER LEAVES THIS MACHINE\n"));
    }

    // Auto-launch Telegram Daemon if configured (Always start if token exists)
    if (user.telegramBotToken) {
        startTelegramDaemon().catch(err => {
            // Silently skip if daemon can't start or already running
        });
        console.log(chalk.gray(`📡 Mobile Extension: ${chalk.green('Synchronized and Online.')}\n`));
    }

    if (!config || !user.isConfigured || !user.accessToken) {
        if (user.isConfigured && !user.accessToken) {
            console.log(chalk.yellow("\n[!] Neural Uplink dropped. Re-authorizing session...\n"));
        } else {
            console.log(chalk.yellow("\n[!] Setup incomplete. Launching Neural Uplink Wizard...\n"));
        }
        await runOnboarding();
        user = getLocalUser(); // Refresh user state
    }

    console.log(chalk.gray(`\n⚡ Engine: ${chalk.cyanBright(user.llmProvider?.toUpperCase())} [${chalk.whiteBright(user.llmModelName)}]`));
    console.log(chalk.green.dim('============================================================='));
    console.log(chalk.italic.gray('Type / to see available commands or "exit" to close.\n'));

    while (true) {
        const user = getLocalUser(); // Always fetch the latest state (Engine, Tokens, etc)
        const userInput = await autocomplete({
            message: chalk.greenBright('❯ You:'),
            emptyText: chalk.gray('Type / for commands...'),
            suggestOnly: false,
            source: async (q) => {
                const query = q || '';
                if (!query.startsWith('/') && query.trim().length > 0) {
                    return [{ name: `💬 Message: ${chalk.white(query)}`, value: query }];
                }
                const matches = SLASH_COMMANDS.filter(c => c.value.toLowerCase().startsWith(query.toLowerCase()));
                if (matches.length > 0) return matches;
                if (query.trim().length > 0) {
                     return [{ name: `💬 Run Query: ${chalk.white(query)}`, value: query }];
                }
                return [];
            }
        });

        const userMessage = userInput.trim();
        if (!userMessage || userMessage === '/') continue;

        if (userMessage.toLowerCase() === 'exit' || userMessage === '/exit') {
            console.log(chalk.gray("\nNewtonClaw vanished... like your motivation.. 🍎\n"));
            process.exit(0);
        }

        if (userMessage === '/logout') {
            updateLocalUser({ isConfigured: false, accessToken: null, llmProvider: null });
            console.log(chalk.yellow('\n[✔] Configuration wiped! Run `npm run cli` again to setup.\n'));
            process.exit(0);
        }

        if (userMessage === '/bot') {
            console.clear();
            await runTelegramOnboarding();
            console.log(chalk.green('\n[✔] Telegram Configuration finished. Return to chat...\n'));
            continue;
        }

        if (userMessage === '/engine') {
            console.clear();
            await runEngineOnboarding();
            console.log(chalk.green('\n[✔] Engine updated. NewtonClaw is ready.\n'));
            continue;
        }

        if (userMessage === '/cron') {
            console.clear();
            await runCronOnboarding();
            console.log(chalk.green('\n[✔] Cron settings updated.\n'));
            continue;
        }

        if (userMessage === '/clear') {
            console.clear();
            console.log(chalk.gray('\n[!] Neural slate wiped. NewtonClaw forgot everything (though it barely remembered anyway).\n'));
            continue;
        }

        if (userMessage === '/sync') {
            console.log(chalk.cyan('\n[ CALENDAR SYNC SETUP ]\n'));
            
            let shouldSync = isGoogleAuthenticated();

            if (!shouldSync) {
                console.log(chalk.yellow('You haven\'t linked Google Calendar yet. How would you like to proceed?'));
                
            while (true) {
                const choice = await select({
                    message: 'Select Sync Method:',
                    choices: [
                        { name: '⚡ Full Auto-Sync (Requires 1-time Google Login)', value: 'auto' },
                        { name: '🔗 Manual Links (Get clickable links for every lecture, no login)', value: 'manual' },
                        { name: '🔙 Back', value: 'back' }
                    ]
                });

                if (choice === 'back') break;

                if (choice === 'manual') {
                    const spinner = ora('Fetching multiple portal schedules for manual sync...').start();
                    try {
                        const calResponse = await executeMcpTool(user, 'get_calendar', {});
                        const upcomingResponse = await executeMcpTool(user, 'get_upcoming_schedule', {});
                        
                        let combinedEvents: any[] = [];
                        const parseEvents = (resp: any) => {
                            try {
                                const parsed = typeof resp === 'string' ? JSON.parse(resp) : (Array.isArray(resp) && resp[0]?.text ? JSON.parse(resp[0].text) : resp);
                                return parsed.events || (Array.isArray(parsed) ? parsed : []);
                            } catch (e) { return []; }
                        };

                        const calEvents = parseEvents(calResponse);
                        const upcomingEvents = parseEvents(upcomingResponse);
                        
                        const eventMap = new Map();
                        [...calEvents, ...upcomingEvents].forEach(evt => { if (evt.hash) eventMap.set(evt.hash, evt); });
                        combinedEvents = Array.from(eventMap.values())
                            .filter(evt => evt.type === 'lecture_slot')
                            .sort((a, b) => new Date(a.start_timestamp).getTime() - new Date(b.start_timestamp).getTime());

                        spinner.stop();
                        
                        if (combinedEvents.length === 0) {
                            console.log(chalk.yellow('\n[!] No upcoming lectures found in your account.\n'));
                            break;
                        }

                        console.log(chalk.greenBright('\n📅 COMBINED NEWTON SCHEDULE (Manual Save):'));
                        let count = 1;
                        for (const event of combinedEvents) {
                            const link = generateGoogleDeepLink({
                                title: event.subject_name,
                                start: event.start_timestamp,
                                end: event.end_timestamp,
                                description: `Lecture Type: ${event.type}\nHash: ${event.hash}`
                            });
                            const dateObj = new Date(event.start_timestamp);
                            const dateStr = `${dateObj.getDate()} ${dateObj.toLocaleString('default', { month: 'short' })}, ${dateObj.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`;
                            console.log(chalk.white(`${count}. ${event.subject_name} [${dateStr}] -> `) + chalk.cyan.underline(link));
                            count++;
                        }
                        console.log('\n');
                        break;
                    } catch (e: any) {
                        spinner.fail(chalk.red(`Failed to fetch schedule: ${e.message}`));
                        break;
                    }
                } else {
                    console.log(chalk.yellow('\n[!] ⚡ Full Auto-Sync via Google OAuth is coming soon! Stay tuned. 🚀\n'));
                    break;
                }
            }
            }

            if (shouldSync) {
                const syncSpinner = ora(chalk.cyan('Syncing active Newton schedule to Google Calendar...')).start();
                try {
                    const stats = await performSync();
                    syncSpinner.succeed(chalk.green(`Sync Complete! Added/Updated: ${stats.synced} | Skipped: ${stats.skipped} | Errors: ${stats.errors}\n`));
                } catch (e: any) {
                    syncSpinner.fail(chalk.red(`Sync Failed: ${e.message}\n`));
                }
            }
            continue;
        }

        if (userMessage === '/run') {
            console.log(chalk.gray('\n[ DIRECT MCP ACCESS ]\n'));
            const tools = await getAvailableToolsForLlm(user);
            const toolSelection = await autocomplete({
                message: 'Execute tool:',
                source: async (q) => {
                    const choices = tools.map((t: any) => ({ name: t.function.name, value: t.function.name, description: t.function.description }));
                    return choices.filter(c => c.name.includes(q || ''));
                }
            });

            if (toolSelection) {
                const argsInput = await input({ message: 'Args (JSON):', default: '{}' });
                let args = {};
                try { args = JSON.parse(argsInput); } catch { console.log(chalk.red('Invalid JSON. Using {}.')); }
                const spinner = ora(`Running ${toolSelection}...`).start();
                try {
                    const result = await executeMcpTool(user, toolSelection, args);
                    spinner.stop();
                    console.log(chalk.gray('\n--- RESPONSE -----------------------'));
                    console.log(chalk.white(JSON.stringify(result, null, 2)));
                    console.log(chalk.gray('------------------------------------\n'));
                } catch (e: any) { spinner.fail(e.message); }
            }
            continue;
        }

        if (userMessage.startsWith('/watch')) {
            const handleAdd = async (username: string) => {
                const spin = ora(chalk.cyan(`Verifying Newton profile for @${username}...`)).start();
                try {
                    const profile = await fetchRawProfile(username);
                    const name = profile.first_name ? `${profile.first_name} ${profile.last_name || ''}`.trim() : username;
                    addRivalToWatchlist(username, name);
                    spin.succeed(chalk.green(`\n👀 [${name}] (@${username}) added to your hitlist. Sharp claws ready.\n`));
                } catch(e) {
                    spin.fail(chalk.red(`\n[✖] Target @${username} not found on Newton School.\n`));
                }
            };

            const parts = userMessage.split(' ');
            if (parts.length > 1) {
                const username = parts[1].replace(/^@+/g, '').trim();
                await handleAdd(username);
                continue;
            }

            while (true) {
                // Interactive Menu
                const action = await select({
                    message: '🎯 HITLIST MANAGEMENT',
                    choices: [
                        { name: '👀 View Watchlist', value: 'view' },
                        { name: '➕ Add New Rival', value: 'add' },
                        { name: '➖ Remove Rival', value: 'remove' },
                        { name: '🔙 Back', value: 'back' }
                    ]
                });

                if (action === 'back') break;

                if (action === 'add') {
                    const username = await input({ message: 'Enter Newton Username to watch:' });
                    if (username) await handleAdd(username);
                } else if (action === 'remove') {
                    const rivals = getRivals();
                    if (rivals.length === 0) {
                        console.log(chalk.yellow('\nHitlist is already empty.\n'));
                        continue;
                    }
                    const toRemove = await select({
                        message: 'Select rival to remove:',
                        choices: [
                            ...rivals.map(r => ({ name: `${r.name} (@${r.username})`, value: r.username })),
                            { name: '🔙 Back', value: '_back_' }
                        ]
                    });
                    if (toRemove !== '_back_') {
                        removeRivalFromWatchlist(toRemove);
                        console.log(chalk.red(`\n🗑️  Removed @${toRemove} from hitlist.\n`));
                    }
                } else if (action === 'view') {
                    const rivals = getRivals();
                    if (rivals.length === 0) {
                        console.log(chalk.yellow('\n  Hitlist is empty! Use `/watch <username>` to scope out rivals.\n'));
                        continue;
                    }
                    const spinner = ora(chalk.cyan('Scanning hitlist profiles...')).start();
                    try {
                        const profilePromises = rivals.map(async (r, i) => {
                            try {
                                const raw = await fetchRawProfile(r.username);
                                const links = extractSocialLinks(raw.social_profiles || []);
                                let indicators = '';
                                if (links.github) indicators += ' [🐙]';
                                if (links.leetcode) indicators += ' [💻]';
                                if (links.codeforces) indicators += ' [🏆]';
                                return `  ${i + 1}. ${chalk.white.bold(r.name || r.username)} (${(r.lastKnownXp || 0).toLocaleString()} XP)${chalk.cyan(indicators)}`;
                            } catch (e: any) {
                                return `  ${i + 1}. ${chalk.white.bold(r.name || r.username)} (${(r.lastKnownXp || 0).toLocaleString()} XP)`;
                            }
                        });
                        const lines = await Promise.all(profilePromises);
                        spinner.stop();
                        console.log(chalk.yellow.bold('\n      👀   RIVAL HITLIST   👀'));
                        console.log(chalk.gray('  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
                        lines.forEach(line => console.log(line));
                        console.log(chalk.gray('  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n'));
                    } catch(e: any) {
                        spinner.fail('Failed to load hitlist data.');
                    }
                }
            }
            continue;
        }

        if (userMessage.startsWith('/compete')) {
            const parts = userMessage.split(' ');
            let targetUsername = parts.length > 1 ? parts[1] : undefined;
            if (targetUsername) targetUsername = targetUsername.replace('@', '').trim();
            
            const scoutSpinner = ora(chalk.cyan('Scouting rival stats...')).start();
            try {
                let selectedCourseHash: string | undefined;
                let targetXp: number | undefined;
                let targetName: string | undefined;
                let targetRank: number | string | undefined;
                let targetCourseTitle: string | undefined;

                if (targetUsername) {
                    const data = await fetchRivalApi(targetUsername);
                    scoutSpinner.stop();
                    if (!data || data.courses.length === 0) {
                        console.log(chalk.red(`\n[✖] This user has no active course data to compare.\n`));
                        continue;
                    }
                    targetName = data.name;

                    if (data.courses.length === 1) {
                        selectedCourseHash = data.courses[0].hash;
                        targetXp = data.courses[0].xp;
                        targetRank = data.courses[0].rank;
                        targetCourseTitle = data.courses[0].title;
                    } else {
                        console.log(chalk.cyan(`\nFound ${data.courses.length} battlefields for ${targetName}:`));
                        const choice = await select({
                            message: 'Select course to compare:',
                            choices: data.courses.map((c: any) => ({
                                name: `${c.title} (${c.xp.toLocaleString()} XP, Rank #${c.rank})`,
                                value: c
                            }))
                        }) as any;
                        selectedCourseHash = choice.hash;
                        targetXp = choice.xp;
                        targetRank = choice.rank;
                        targetCourseTitle = choice.title;
                    }
                } else scoutSpinner.stop();

                const report = await generateCompeteReport(targetUsername, selectedCourseHash, targetXp, targetName, targetRank, targetCourseTitle);

                let myExtraStats = { leetcodeSolved: 0, leetcodeRating: 0, githubRepos: 0, githubStars: 0, codeforcesRating: 0 };
                let rivalExtraStats = { leetcodeSolved: 0, leetcodeRating: 0, githubRepos: 0, githubStars: 0, codeforcesRating: 0 };
                let hasExternalStats = false;
                
                try {
                    // Check if local user's username is missing, fetch if needed
                    let myUsername = getLocalUser().newtonUsername;
                    if (!myUsername) {
                        try {
                            const me: any = await executeMcpTool(getLocalUser(), 'get_me', {});
                            if (me?.username) {
                                myUsername = me.username;
                                updateLocalUser({ newtonUsername: myUsername });
                            }
                        } catch (e) { /* silent fail */ }
                    }

                    const promises: any[] = [fetchRawProfile(myUsername || '')];
                    if (targetUsername) promises.push(fetchRawProfile(targetUsername));
                    
                    const responses = await Promise.allSettled(promises);
                    const myRaw = responses[0].status === 'fulfilled' ? responses[0].value : null;
                    const rivalRaw = responses[1]?.status === 'fulfilled' ? responses[1].value : null;
                    
                    const scrapers = [];
                    if (myRaw) {
                        const links = extractSocialLinks(myRaw.social_profiles || []);
                        if (links.leetcode) scrapers.push(fetchLeetCodeStats(links.leetcode).then(d => { myExtraStats.leetcodeSolved = d.solved; myExtraStats.leetcodeRating = d.rating; }).catch(()=>{}));
                        if (links.github) scrapers.push(fetchGithubStats(links.github).then(d => { myExtraStats.githubRepos = d.repos; myExtraStats.githubStars = d.stars; }).catch(()=>{}));
                        if (links.codeforces) scrapers.push(fetchCodeforcesStats(links.codeforces).then(d => myExtraStats.codeforcesRating = d.rating).catch(()=>{}));
                    }
                    if (rivalRaw) {
                        const links = extractSocialLinks(rivalRaw.social_profiles || []);
                        if (links.leetcode) scrapers.push(fetchLeetCodeStats(links.leetcode).then(d => { rivalExtraStats.leetcodeSolved = d.solved; rivalExtraStats.leetcodeRating = d.rating; }).catch(()=>{}));
                        if (links.github) scrapers.push(fetchGithubStats(links.github).then(d => { rivalExtraStats.githubRepos = d.repos; rivalExtraStats.githubStars = d.stars; }).catch(()=>{}));
                        if (links.codeforces) scrapers.push(fetchCodeforcesStats(links.codeforces).then(d => rivalExtraStats.codeforcesRating = d.rating).catch(()=>{}));
                    }
                    if (scrapers.length > 0) {
                        await Promise.allSettled(scrapers);
                        hasExternalStats = true;
                    }
                } catch(e) { }

                const myXp = report.myStats.xp;
                const rXp = report.targetStats.xp;
                const totalXp = (myXp + rXp) || 1;
                const myAdv = ((myXp / totalXp) * 100).toFixed(0);
                const rAdv = ((rXp / totalXp) * 100).toFixed(0);

                console.log('\n' + chalk.gray('========================================================='));
                console.log(chalk.yellow.bold('                 ⚔️  THE BATTLE ARENA ⚔️'));
                console.log(chalk.gray('========================================================='));
                
                const sameCourse = report.myStats.courseTitle === report.targetStats.courseTitle;
                console.log(`🚩 BATTLEFIELD: ${chalk.white.bold(sameCourse ? report.myStats.courseTitle : 'Cross-Branch Arena')}`);

                console.log(`\n${chalk.cyan.bold('[ YOU ]')} ${report.myStats.name.padEnd(20)} ${chalk.magenta.bold('[ TGT ]')} ${report.targetStats.name}`);
                const myRankPrefix = report.myStats.rank !== 'N/A' ? '👑' : '○';
                const rRankPrefix = report.targetStats.rank !== 'N/A' ? '💀' : '○';
                console.log(`${myRankPrefix} ${chalk.cyan(report.myStats.xp.toLocaleString() + ' XP').padEnd(26)} ${rRankPrefix} ${chalk.magenta(report.targetStats.xp.toLocaleString() + ' XP')}`);
                console.log(chalk.gray('---------------------------------------------------------'));

                console.log(`\n🥊 ${chalk.yellow('TALE OF THE TAPE')}`);
                console.log(chalk.gray('╭──────────────┬──────────────┬──────────────┬──────────╮'));
                console.log(chalk.gray('│ ') + chalk.white('STAT        ') + chalk.gray(' │ ') + chalk.white('YOU         ') + chalk.gray(' │ ') + chalk.white('TARGET      ') + chalk.gray(' │ ') + chalk.white('DIFF    ') + chalk.gray(' │'));
                console.log(chalk.gray('├──────────────┼──────────────┼──────────────┼──────────┤'));
                
                console.log(makeRow('🍎 Newton XP', myXp.toLocaleString(), rXp.toLocaleString(), formatDiff(myXp, rXp)));
                
                if (hasExternalStats) {
                    if (myExtraStats.leetcodeSolved > 0 || rivalExtraStats.leetcodeSolved > 0) {
                        const myL = `${myExtraStats.leetcodeSolved} (★${myExtraStats.leetcodeRating})`;
                        const rL = `${rivalExtraStats.leetcodeSolved || '--'} (★${rivalExtraStats.leetcodeRating || '--'})`;
                        console.log(makeRow('💻 LeetCode', myL, rL, formatDiff(myExtraStats.leetcodeSolved, rivalExtraStats.leetcodeSolved)));
                    }
                    if (myExtraStats.githubRepos > 0 || rivalExtraStats.githubRepos > 0) {
                        const myG = `${myExtraStats.githubRepos} (⭐${myExtraStats.githubStars})`;
                        const rG = `${rivalExtraStats.githubRepos || '--'} (⭐${rivalExtraStats.githubStars || '--'})`;
                        console.log(makeRow('🐙 GitHub', myG, rG, formatDiff(myExtraStats.githubRepos, rivalExtraStats.githubRepos)));
                    }
                    if (myExtraStats.codeforcesRating > 0 || rivalExtraStats.codeforcesRating > 0) {
                        console.log(makeRow('🏆 Codeforce', myExtraStats.codeforcesRating.toString(), (rivalExtraStats.codeforcesRating || '--').toString(), formatDiff(myExtraStats.codeforcesRating, rivalExtraStats.codeforcesRating)));
                    }
                }
                console.log(chalk.gray('╰──────────────┴──────────────┴──────────────┴──────────╯'));

                console.log(`\n📊 BATTLE TUG-OF-WAR (${myAdv}% vs ${rAdv}%)`);
                console.log(drawTugOfWar(myXp, rXp));
                
                console.log(`\n🔥 ${chalk.yellow('THE VERDICT:')}`);
                if (report.grindReport.status === 'grinding') {
                    console.log(`  ${chalk.red.bold('⚠ LAGGING BEHIND!')} You are ${chalk.red(report.grindReport.gap.toLocaleString())} XP in the dust.`);
                    console.log(`  🚀 ${chalk.white('THE GRIND:')} CRUSH ${chalk.yellow.bold(report.grindReport.assignmentsNeeded)} Assignments to take the lead!`);
                } else {
                    const aheadBy = Math.abs(report.grindReport.gap);
                    console.log(`  ${chalk.green.bold('👑 TOTAL DOMINANCE!')} You're ${chalk.green(aheadBy.toLocaleString())} XP in the lead.`);
                    console.log(`  💀 ${chalk.white('THE STRATEGY:')} Defend your crown. Stay ~${Math.ceil(aheadBy/68)} Assignments ahead.`);
                }

                try {
                    const status = report.grindReport.status === 'grinding' ? 'losing' : 'winning';
                    const prompt = `Generate a 1-sentence brutal, witty esports-style trash talk quote from NewtonClaw. User ${report.myStats.name} is ${status} against ${report.targetStats.name}. Be savage. 20 words max.`;
                    const roast = await processUserMessage(user, prompt, 'terminal');
                    console.log(chalk.italic.gray(`\n"${roast.trim()}"`));
                } catch (e) { }

                console.log(chalk.gray('=========================================================\n'));
            } catch (e: any) {
                if (scoutSpinner.isSpinning) scoutSpinner.stop();
                console.log(chalk.red(`\n[✖] Failed to calculate competition: ${e.message}`));
            }
            continue;
        }

        if (userMessage.startsWith('/whois')) {
            const parts = userMessage.split(' ');
            if (parts.length < 2) {
                console.log(chalk.red('\n[✖] Usage: /whois <username>\n'));
                continue;
            }
            const targetUsername = parts[1].replace('@', '').trim();
            const spin = ora(chalk.cyan('Extracting developer dossier...')).start();
            try {
                const raw = await fetchRawProfile(targetUsername);
                const links = extractSocialLinks(raw.social_profiles || []);
                spin.stop();
                console.log('\n' + chalk.yellow.bold('      🕵️   DEVELOPER DOSSIER   🕵️'));
                console.log(chalk.gray('  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
                console.log(`  👤 ${chalk.white.bold((raw.first_name || '') + ' ' + (raw.last_name || ''))} (@${raw.username})`);
                if (raw.profile?.bio) console.log(`  📝 ${chalk.italic(raw.profile.bio)}`);
                
                const college = raw.educations?.length > 0 ? `${raw.educations[0].school} (${raw.educations[0].end_year})` : 'Unknown';
                console.log(`  🎓 ${chalk.cyan(college)}`);
                
                const skills = (raw.self_skills || []).map((s: any) => s.topic?.title).filter(Boolean).slice(0, 5).join(', ');
                if (skills) console.log(`  🛠️ ${chalk.green(skills)}`);
                
                console.log(chalk.gray('  -------------------------------------'));
                if (links.github) console.log(`  🐙 GitHub:     ${chalk.blueBright(links.github)}`);
                if (links.leetcode) console.log(`  💻 LeetCode:   ${chalk.blueBright(links.leetcode)}`);
                if (links.codeforces) console.log(`  🏆 Codeforces: ${chalk.blueBright(links.codeforces)}`);
                
                const otherProfiles = (raw.social_profiles || []).filter((s:any) => s.url && !s.url.includes('github') && !s.url.includes('leetcode') && !s.url.includes('codeforces'));
                for (const p of otherProfiles) {
                     console.log(`  🔗 ${chalk.blueBright(p.url)}`);
                }
                console.log(chalk.gray('  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n'));
            } catch (e: any) {
                spin.fail(chalk.red(`Failed: User not found or profile is private.\n`));
            }
            continue;
        }

        if (userMessage.startsWith('/power')) {
            const parts = userMessage.split(' ');
            if (parts.length < 2) {
                console.log(chalk.red('\n[✖] Usage: /power <username>\n'));
                continue;
            }
            const targetUsername = parts[1].replace('@', '').trim();
            const spin = ora(chalk.cyan('Calculating Dev Power Level...')).start();
            try {
                const power = await calculatePowerLevel(targetUsername);
                spin.stop();
                console.log('\n' + chalk.yellow.bold('      ⚡   DEV POWER LEVEL   ⚡'));
                console.log(chalk.gray('  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
                console.log(`  👤 ${chalk.white.bold(power.name)} (@${power.username})`);
                console.log(`  🍎 Newton XP:       ${chalk.cyan(power.newtonXp.toLocaleString())}`);
                console.log(`  💻 LeetCode Solved: ${chalk.green(power.leetcodeSolved.toLocaleString())}`);
                console.log(`  🐙 GitHub Repos:    ${chalk.magenta(power.githubRepos.toLocaleString())}`);
                console.log(chalk.gray('  -------------------------------------'));
                console.log(`  💥 POWER SCORE:     ${chalk.yellow.bold(power.powerScore.toLocaleString())}`);
                console.log(chalk.gray('  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n'));
            } catch (e: any) {
                spin.fail(chalk.red(`Failed: ${e.message}\n`));
            }
            continue;
        }

        if (userMessage.startsWith('/roast') || userMessage.startsWith('/review')) {
            const isRoast = userMessage.startsWith('/roast');
            const parts = userMessage.split(' ');
            if (parts.length < 2) {
                console.log(chalk.red(`\n[✖] Usage: /${isRoast ? 'roast' : 'review'} <username>\n`));
                continue;
            }
            const targetUsername = parts[1].replace('@', '').trim();
            const spin = ora(chalk.cyan(isRoast ? 'Heating up the newton...' : 'Newton is reviewing your profile...')).start();
            try {
                const response = await generateProfileReview(targetUsername, isRoast ? 'roast' : 'review');
                spin.stop();
                console.log('\n' + chalk.yellow.bold(`      🔥   PROFILE ${isRoast ? 'ROAST' : 'REVIEW'}   🔥`));
                console.log(chalk.gray('  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n'));
                let formatted = response
                    .replace(/\*\*(.*?)\*\*/gs, (_, content) => chalk.whiteBright.bold(content))
                    .replace(/### (.*?)$/gm, (_, content) => chalk.cyanBright.bold(content))
                    .replace(/## (.*?)$/gm, (_, content) => chalk.cyanBright.bold(content))
                    .replace(/# (.*?)$/gm, (_, content) => chalk.yellow.bold(content))
                    .replace(/`(.*?)`/gs, (_, content) => chalk.bgGray.white(` ${content} `))
                    .replace(/^\- (.*?)$/gm, (_, content) => `  ${chalk.red('○')} ${content}`);

                console.log(formatted);
                console.log(chalk.gray('\n  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n'));
            } catch (e: any) {
                spin.fail(chalk.red(`Failed: ${e.message}\n`));
            }
            continue;
        }

        const randomMsg = CLAW_MESSAGES[Math.floor(Math.random() * CLAW_MESSAGES.length)];
        const thinkSpinner = ora(chalk.cyan.dim(randomMsg)).start();

        try {
            const response = await processUserMessage(user, userMessage, 'terminal');
            thinkSpinner.stop();
            let formatted = response
                .replace(/━━━━━━━━━━━━━━━━━━━/gs, chalk.gray('───────────────────────────────────'))
                .replace(/---/gs, chalk.gray('───────────────────────────────────'))
                .replace(/\*\*(.*?)\*\*/gs, (_, content) => chalk.whiteBright.bold(content))
                .replace(/\[(.*?)\]\((.*?)\)/gs, (_, text, url) => `${chalk.cyanBright.underline(text)} ${chalk.gray(`(${url})`)}`)
                .replace(/<b>(.*?)<\/b>/gs, (_, content) => chalk.cyanBright.bold(content))
                .replace(/<i>(.*?)<\/i>/gs, (_, content) => chalk.italic(content))
                .replace(/<u>(.*?)<\/u>/gs, (_, content) => chalk.underline(content))
                .replace(/<code>(.*?)<\/code>/gs, (_, content) => chalk.bgWhite.black(` ${content} `))
                .replace(/<pre>(.*?)<\/pre>/gs, (_, content) => chalk.gray(content))
                .replace(/<a>(.*?)<\/a>/gs, (_, content) => chalk.blue.underline(content))
                .replace(/<date>(.*?)<\/date>/gs, (_, content) => chalk.magentaBright.bold(content))
                .replace(/<time>(.*?)<\/time>/gs, (_, content) => chalk.yellow(content))
                .replace(/<br\s*\/?>/gs, '\n')
                .replace(/<li>(.*?)<\/li>/gs, (_, content) => `  ${chalk.cyanBright('○')} ${content.trim()}\n`)
                .replace(/<ul>(.*?)<\/ul>/gs, (_, content) => `\n${content}\n`)
                .replace(/🔴/g, chalk.red('●'))
                .replace(/🟡/g, chalk.yellow('●'))
                .replace(/🟢/g, chalk.green('●'));
            console.log(chalk.cyanBright.bold('\n« NewtonClaw »\n') + chalk.whiteBright(formatted) + '\n');
        } catch (error: any) {
            process.stdout.clearLine(0);
            process.stdout.cursorTo(0);
            console.error(chalk.red('[✖] Friction detected: ' + error.message));
        }
    }
};

if (process.argv[1].endsWith('cli.ts') || process.argv[1].endsWith('cli.js')) {
    startCliMode().catch(console.error);
}
