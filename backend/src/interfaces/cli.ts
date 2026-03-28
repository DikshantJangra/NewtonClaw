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

const SLASH_COMMANDS = [
    { name: '/bot - Setup/configure Telegram Bot', value: '/bot' },
    { name: '/cron - Manage proactive background jobs', value: '/cron' },
    { name: '/run - Execute a direct MCP command', value: '/run' },
    { name: '/engine - Change LLM provider/model', value: '/engine' },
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
            emptyText: '',
            suggestOnly: true,
            source: async (q) => {
                if (!q?.startsWith('/')) return [];
                return SLASH_COMMANDS.filter(c => c.value.startsWith(q));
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
                } catch (e: any) {
                    spinner.fail(e.message);
                }
            }
            continue;
        }

        const randomMsg = CLAW_MESSAGES[Math.floor(Math.random() * CLAW_MESSAGES.length)];

        const thinkSpinner = ora(chalk.cyan.dim(randomMsg)).start();

        try {
            const response = await processUserMessage(user, userMessage, 'terminal');
            thinkSpinner.stop();
            
            // Rich Terminal Tag Rendering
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

// Auto-run if executed directly
if (process.argv[1].endsWith('cli.ts') || process.argv[1].endsWith('cli.js')) {
    startCliMode().catch(console.error);
}
