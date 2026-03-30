import { select, input, confirm, password } from '@inquirer/prompts';
import chalk from 'chalk';
import figlet from 'figlet';
import ora from 'ora';
import ollama from 'ollama';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import FormData from 'form-data';
import { checkOllamaStatus, checkModelAvailability, pullModel } from './llm.js';
import { LLM_PROVIDERS, LlmProvider } from '../services/llm/constants.js';
import { getLocalUser, updateLocalUser, IUser } from '../config/store.js';
import { executeMcpTool } from '../core/mcp-runner.js';
import open from 'open';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const brandUserBot = async (token: string) => {
    const spinner = ora('🎨 Branding your bot as NewtonClaw...').start();
    const api = `https://api.telegram.org/bot${token}`;
    try {
        await Promise.all([
            fetch(`${api}/setMyName`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'NewtonClaw' }) }),
            fetch(`${api}/setMyDescription`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ description: 'Your AI Study Companion for Newton School of Technology. Type /start to begin!' }) }),
            fetch(`${api}/setMyShortDescription`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ short_description: 'NewtonClaw: Letting newton in your claws... Start clawing now!' }) }),
            fetch(`${api}/setMyCommands`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    commands: [
                        { command: 'start', description: 'Power up NewtonClaw' },
                        { command: 'login', description: 'Link Newton session' },
                        { command: 'menu', description: 'Show student dashboard' },
                        { command: 'schedule', description: 'Get daily timetable' }
                    ]
                })
            }),
        ]);

        const logoPath = path.join(__dirname, '..', '..', '..', 'assets', 'logo.png');
        if (fs.existsSync(logoPath)) {
            const form = new FormData();
            form.append('photo', fs.createReadStream(logoPath), 'logo.png');
            await fetch(`${api}/setMyProfilePhoto`, { method: 'POST', body: form as any, headers: form.getHeaders() });
        }

        spinner.succeed(chalk.green('Bot successfully branded as NewtonClaw'));

        // Fetch username and open link
        const meRes = await fetch(`${api}/getMe`);
        const meData = (await meRes.json()) as any;
        if (meData.ok && meData.result.username) {
            const botUrl = `https://t.me/${meData.result.username}`;
            console.log(chalk.cyan(`\n🔗 Bot Link: ${botUrl}`));
            try {
                const open = (await import('open')).default;
                await open(botUrl);
                console.log(chalk.gray('Opening Telegram...'));
            } catch (e) {
                console.log(chalk.yellow('👉 Click the link above to start chatting!'));
            }
        }
    } catch {
        spinner.warn(chalk.yellow('Could not fully brand the bot — skipping.'));
    }
};

const syncNewtonMcpCredentials = async () => {
    try {
        const credPath = path.join(os.homedir(), '.newton-mcp', 'credentials.json');
        if (fs.existsSync(credPath)) {
            const data = JSON.parse(fs.readFileSync(credPath, 'utf8'));
            if (data.access_token) {
                const updatedUser = updateLocalUser({
                    accessToken: data.access_token,
                    expiresAt: data.expires_at || null
                });

                // Fetch profile to personalize experience
                const profileSpinner = ora('👤 Fetching your Newton Profile...').start();
                try {
                    const profileRaw = await executeMcpTool(updatedUser, 'get_me');
                    let profile: any = {};
                    if (Array.isArray(profileRaw)) {
                        const textBlock = profileRaw.find((c: any) => c.text);
                        if (textBlock) profile = JSON.parse(textBlock.text);
                    }

                    updateLocalUser({
                        firstName: profile.firstName || profile.first_name || 'Student',
                        newtonEmail: profile.email || profile.newtonEmail
                    });
                    profileSpinner.succeed(chalk.green(`Welcome, ${profile.firstName || profile.first_name || 'Student'}!`));
                } catch (e) {
                    profileSpinner.fail(chalk.yellow('Could not fetch profile — using default styling.'));
                }

                return true;
            }
        }
    } catch (e) {
        // Silently skip if can't read
    }
    return false;
};

export const loadConfig = () => {
    const user = getLocalUser();
    if (user.llmProvider && user.llmModelName) {
        return {
            provider: user.llmProvider,
            model: user.llmModelName,
            apiKey: user.llmApiKey
        };
    }
    return null;
};

export const saveConfig = (config: any, isFullyConfigured = false) => {
    updateLocalUser({
        llmProvider: config.provider,
        llmModelName: config.model,
        llmApiKey: config.apiKey,
        isConfigured: isFullyConfigured
    });
};

export const runEngineOnboarding = async (): Promise<any> => {
    const user = getLocalUser();
    console.log(chalk.cyanBright.bold('\n[ ENABLING NEURAL ENGINE... ]\n'));
    console.log(chalk.gray('Note: The intelligence of your selected engine directly dictates NewtonClaw\'s reasoning power.\nStronger models (Claude/GPT-4o) mean sharper claws and better accuracy.'));

    const PROVIDER_PRIORITY: Record<string, number> = {
        anthropic: 1, // Strongest Recommendation
        openai: 2,    // High Power
        nvidia: 3,    // High Power / Free
        gemini: 4,
        groq: 5,
        openrouter: 6,
        ollama: 10,   // Privacy/Local
        custom: 20
    };

    const providerChoices = Object.entries(LLM_PROVIDERS)
        .sort(([a], [b]) => (PROVIDER_PRIORITY[a] || 99) - (PROVIDER_PRIORITY[b] || 99))
        .map(([id, info]) => {
            let name = info.name;
            if (id === 'anthropic' || id === 'openai') name = `${name} ${chalk.green('[RECOMMENDED]')}`;
            if (id === 'nvidia') name = `${name} ${chalk.cyan('[FREE TIER]')}`;
            
            return {
                name,
                value: id as LlmProvider,
                description: info.description
            };
        });

    while (true) {
        const providerId = await select({
            message: 'Select your preferred Engine Provider:',
            default: user.llmProvider as any,
            choices: providerChoices
        });

        const provider = LLM_PROVIDERS[providerId];
        let apiKey = user.llmApiKey || '';
        let chosenModel = user.llmModelName || '';

        if (providerId !== 'ollama') {
            if (provider.requiresApiKey) {
                const currentMasked = user.llmApiKey ? ` [Current: ${user.llmApiKey.slice(0, 4)}...${user.llmApiKey.slice(-4)}]` : '';
                apiKey = await password({
                    message: `Enter your ${provider.name} API Key${currentMasked}:`,
                    mask: '*'
                }) || user.llmApiKey || '';
            }

            if (provider.models && provider.models.length > 0) {
                const sortedModels = [...provider.models].sort((a, b) => (b.strengthPriority || 0) - (a.strengthPriority || 0));
                const modelChoices = sortedModels.map(m => ({
                    name: m.recommended ? `${m.name} ${chalk.green('[Recommended]')}` : m.name,
                    value: m.id
                }));
                modelChoices.push({ name: '✎  Enter custom model ID manually', value: '_custom_' });
                modelChoices.push({ name: '🔙 Back', value: '_back_' });

                const selection = await select({
                    message: `Select ${provider.name} Model:`,
                    default: user.llmModelName || undefined,
                    choices: modelChoices
                });

                if (selection === '_back_') continue;

                chosenModel = selection === '_custom_'
                    ? await input({ message: `Enter ${provider.name} Model ID:`, default: user.llmModelName || provider.defaultModel })
                    : selection;
            } else if (providerId === 'custom') {
                chosenModel = await input({ message: 'Enter Model Name (e.g., llama-3.1-8b):', default: user.llmModelName || provider.defaultModel });
            } else {
                chosenModel = provider.defaultModel;
            }
        } else {
            // Ollama Logic (Same as before but with defaults)
            const diagSpinner = ora('Locating Local Ollama Daemon...').start();
            const isReady = await checkOllamaStatus();
            if (!isReady) {
                diagSpinner.fail('Ollama daemon not detected!');
                process.exit(1);
            }
            diagSpinner.succeed('Ollama connection established.');

            const listRes = await ollama.list().catch(() => ({ models: [] }));
            const choices = listRes.models.map(m => ({ name: m.name, value: m.name }));
            choices.push({ name: '⭳ Download a New Model...', value: '_new_' });
            choices.push({ name: '🔙 Back', value: '_back_' });

            chosenModel = await select({
                message: 'Select a Local Model:',
                default: user.llmModelName || undefined,
                choices: choices
            });

            if (chosenModel === '_back_') continue;

            if (chosenModel === '_new_') {
                chosenModel = await input({ message: 'Enter model tag:', default: 'qwen2.5-coder:7b' });
                const pull = await confirm({ message: `Download ${chosenModel}?`, default: true });
                if (pull) {
                    const pullSpinner = ora(`Pulling ${chosenModel}...`).start();
                    await pullModel(chosenModel, (s) => pullSpinner.text = s);
                    pullSpinner.succeed();
                }
            }
        }

        const config = { provider: providerId, model: chosenModel, apiKey };
        saveConfig(config, true);
        console.log(chalk.green('\n[✔] Engine Configuration Updated.'));
        return config;
    }
};

export const runCronOnboarding = async (): Promise<void> => {
    const user = getLocalUser();
    console.log(chalk.cyanBright.bold('\n[ CONFIGURING PROACTIVE JOBS... ]\n'));

    const enabled = await confirm({
        message: 'Enable background notifications (cron)?',
        default: user.cronPendingAssignments?.enabled ?? false
    });

    const hours = enabled ? await select({
        message: 'Notification trigger (hours before deadline):',
        default: user.cronPendingAssignments?.hoursBefore || 2,
        choices: [
            { name: '1 Hour', value: 1 },
            { name: '2 Hours (Standard)', value: 2 },
            { name: '6 Hours', value: 6 },
            { name: '12 Hours', value: 12 },
            { name: '24 Hours', value: 24 }
        ]
    }) : 2;

    updateLocalUser({
        cronPendingAssignments: { enabled, hoursBefore: hours }
    });
    console.log(chalk.green('\n[✔] Cron Configuration Saved.'));
};

export const runOnboarding = async (): Promise<any> => {
    const config = await runEngineOnboarding();
    await runCronOnboarding();
    await runTelegramOnboarding();

    // Newton MCP Link
    const user = getLocalUser();
    if (!user.accessToken) {
        console.log(chalk.cyanBright.bold('\n[ ACTIVATING NEWTON MCP LINK... ]\n'));
        console.log(chalk.gray('NewtonClaw needs an active MCP connection to pull your dashboard, missions, and XP metrics.'));

        while (true) {
            await input({ message: 'Press Enter to launch browser and authorize the Newton MCP Link...' });

            const spin = ora(chalk.cyan('Launching browser...')).start();
            try {
                spin.stop();
                const { spawnSync } = await import('child_process');
                const cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
                spawnSync(cmd, ['-y', '@newtonschool/newton-mcp@latest', 'login'], { stdio: 'inherit' });
                
                const success = await syncNewtonMcpCredentials();
                if (success) {
                    console.log(chalk.green('\n[✔] Newton MCP Link successfully activated!\n'));
                    break;
                }
            } catch (e) {
                console.log(chalk.red('\n[✖] MCP link flow failed. Re-initiating...'));
            }
            console.log(chalk.yellow('\n[!] MCP link not detected. Please ensure you logged in correctly in the browser.\n'));
        }
    }

    console.log(chalk.greenBright('\n✔ Setup Complete!\n'));
    return config;
};

export const openTelegramBotLink = async () => {
    const user = getLocalUser();
    if (user.telegramBotToken) {
        try {
            const botToken = user.telegramBotToken;
            const response = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
            const data: any = await response.json();
            if (data.ok && data.result.username) {
                const username = data.result.username;
                const webLink = `https://web.telegram.org/k/#@${username}`;
                console.log(chalk.cyan(`\n🔗 Bot Link (Web): ${chalk.white.underline(webLink)}`));
                await open(webLink);
                return;
            }
        } catch {
            // fallback
        }
    }
    console.log(chalk.yellow('\n[!] Could not generate bot link automatically. Check @BotFather.'));
};

const deleteBotConfig = () => {
    updateLocalUser({
        telegramBotToken: null,
        telegramId: ''
    });
    console.log(chalk.red('\n[🗑️] Telegram Bot configuration deleted.'));
};

export const runTelegramOnboarding = async (): Promise<boolean> => {
    const user = getLocalUser();

    // Menu if already configured or pending
    console.log(chalk.cyanBright(figlet.textSync("NewtonClaw", { font: "Small" })));

    const status = user.telegramBotToken ? chalk.green("Linked") : chalk.yellow("Pending Link");
    console.log(chalk.gray(`\n📱 Telegram Bot Status: ${status}`));

    if (user.telegramBotToken) {
        const action = await select({
            message: 'What would you like to do?',
            choices: [
                { name: '🚀 Open Bot in Web Telegram', value: 'open' },
                { name: '🗑️  Reset/Delete Bot Configuration', value: 'delete' },
                { name: '🔙 Back to Menu', value: 'back' }
            ]
        });

        if (action === 'open') {
            await openTelegramBotLink();
            return true;
        } else if (action === 'delete') {
            deleteBotConfig();
            return await runTelegramOnboarding();
        } else {
            return false;
        }
    }

    console.log(chalk.cyan.bold("\n📱 Telegram Neural Extension"));
    console.log(chalk.gray("This allows you to chat with NewtonClaw from your phone."));

    const setupTelegram = await confirm({
        message: 'Would you like to connect a Telegram Bot for mobile access?',
        default: true
    });
    if (setupTelegram) {
        console.log(chalk.gray('  1. Open @BotFather on Telegram.'));
        console.log(chalk.gray('  2. Run /newbot and follow instructions.'));
        const botToken = await password({ message: '  3. Paste your Telegram Bot Token:' });

        await brandUserBot(botToken);
        updateLocalUser({ telegramBotToken: botToken, telegramId: 'PENDING' });
        console.log(chalk.green('\n  ✔ Telegram Uplink Ready. Bot branded as NewtonClaw.\n'));
        return true;
    }
    return false;
};
