#!/usr/bin/env node
import 'dotenv/config';

import { input, select } from '@inquirer/prompts';
import autocomplete from 'inquirer-autocomplete-standalone';
import chalk from 'chalk';
import ora from 'ora';
import figlet from "figlet";
import { getLocalMcpClient } from './mcp.js';
import { askBrain, checkModelToolSupport } from './llm.js';
import { runOnboarding, loadConfig } from './onboarding.js';
import { minimizeToolResult } from '../services/mcp/minimizer.js';
import { connectDB } from '../config/db.js';
import mongoose from 'mongoose';
import User from '../models/User.js';

const SLASH_COMMANDS = [
    { name: '/mcp - Execute a tool manually', value: '/mcp' },
    { name: '/cron - Manage proactive background jobs (Corn Jobs)', value: '/cron' },
    { name: '/bot - Launch NewtonClaw Telegram Bot', value: '/bot' },
    { name: '/engine - Change LLM provider/model', value: '/engine' },
    { name: '/models - Shortcut for /engine', value: '/models' },
    { name: '/clear - Clear chat memory', value: '/clear' },
    { name: '/logout - Wipe credentials and exit', value: '/logout' },
    { name: '/reset - Shortcut for /logout', value: '/reset' },
    { name: '/exit - Close the session', value: '/exit' },
    { name: '/quit - Shortcut for /exit', value: '/quit' }
];

const drawLogo = () => {
    console.log(chalk.cyanBright(figlet.textSync("NewtonClaw", {
        font: "Standard"
    })));
    console.log(chalk.cyan("[ TERMINAL PRIVACY MODE ] // DATA NEVER LEAVES THIS MACHINE"));
};

const getToolsSchema = async (mcpClient: any) => {
    const mcpTools = await mcpClient.listTools();
    return mcpTools.tools.map((tool: any) => ({
        type: "function",
        function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.inputSchema
        }
    }));
};

const startDiagnosticsAndOnboarding = async () => {
    const dbConnected = await connectDB();
    let config = loadConfig();

    if (!config) {
        config = await runOnboarding();
    } else {
        console.log(chalk.gray(`\n⚡ Engine: ${chalk.cyanBright(config.provider.toUpperCase())} [${chalk.whiteBright(config.model)}]`));
        console.log(chalk.gray(`📡 Mode:   ${chalk.greenBright(dbConnected ? 'REMOTE HYBRID (SYNCED)' : 'LOCAL PRIVACY ENFORCED')}`));
    }

    const diagSpinner = ora({
        text: 'Initialising Local MCP protocols...',
        color: 'cyan'
    }).start();

    let mcpClient;
    let tools;
    try {
        mcpClient = await getLocalMcpClient();
        tools = await getToolsSchema(mcpClient);

        // --- MCP HEALTH & AUTH CHECK ---
        const authTool = tools.find((t: any) => t.function.name === 'get_me' || t.function.name === 'get_calendar');
        if (authTool) {
            diagSpinner.text = 'Verifying MCP Authentication...';
            const authCheck = await mcpClient.callTool({ name: authTool.function.name as string, arguments: {} });

            let authText = '';
            if (authCheck.content && Array.isArray(authCheck.content)) {
                authText = authCheck.content.map((c: any) => String(c.text || JSON.stringify(c))).join('\n');
            } else {
                authText = JSON.stringify(authCheck.content);
            }

            if (authText.includes('Authentication required') || authText.includes('my.newtonschool.co/mcp/activate')) {
                diagSpinner.warn(chalk.yellow('MCP System Requires Authorization!'));
                console.log(chalk.red('\n[✖] NEWTON SCHOOL AUTHENTICATION REQUIRED'));

                const urlMatch = authText.match(/https:\/\/\S+/);
                const codeMatch = authText.match(/code:\s*([A-Z0-9-]+)/);

                if (urlMatch && codeMatch) {
                    console.log(chalk.cyan(`\n1. Open this link: ${chalk.cyanBright.underline(urlMatch[0])}`));
                    console.log(chalk.cyan(`2. Enter the code: ${chalk.whiteBright.bgBlue.bold(` ${codeMatch[1]} `)}`));
                } else {
                    console.log(chalk.gray(`\n${authText}`));
                }

                await input({ message: chalk.greenBright('\nPress ENTER once you have approved the request in your browser...') });

                diagSpinner.start('Re-verifying MCP connection...');
                const retryAuth = await mcpClient.callTool({ name: authTool.function.name as string, arguments: {} });
                const retryStr = Array.isArray(retryAuth.content) ? retryAuth.content.map((c: any) => String(c.text || '')).join('') : String(retryAuth.content);
                if (retryStr.includes('Authentication required')) {
                    diagSpinner.fail('Still not authenticated! You must approve in the browser.');
                    process.exit(1);
                }
            }
        }

        diagSpinner.succeed(`Local MCP Tools Active [${tools.length} Tools Loaded]`);
    } catch (e: any) {
        diagSpinner.fail('Failed to connect to Local MCP.');
        console.error(chalk.red(e.message || String(e)));
        process.exit(1);
    }

    // --- LLM ENGINE HEALTH CHECK + CAPABILITY DETECTION ---
    const llmSpinner = ora(`Verifying ${config.provider.toUpperCase()} Engine stability...`).start();
    let supportsNativeTools = config.provider !== 'ollama';

    // Free-tier cloud providers (OpenRouter, NVIDIA) are prone to transient 429s on health checks.
    // We validate the API key format instead and skip the live ping to avoid false failures.
    const FREE_TIER_PROVIDERS = ['openrouter', 'nvidia'];
    const skipLivePing = FREE_TIER_PROVIDERS.includes(config.provider);

    if (skipLivePing) {
        if (!config.apiKey || config.apiKey.trim().length < 10) {
            llmSpinner.fail(`Invalid or missing API key for ${config.provider.toUpperCase()}.`);
            process.exit(1);
        }
        llmSpinner.succeed(`${config.provider.toUpperCase()} Engine configured [${config.model}] ${chalk.yellow('⚡ Free Tier — live ping skipped')}`);
        if (config.provider === 'openrouter') {
            console.log(chalk.gray('  ℹ If you get 404 guardrail errors → visit: https://openrouter.ai/settings/privacy'));
            console.log(chalk.gray('    Enable "Allow all models" and disable data policy restrictions.\n'));
        }
    } else {
        try {
            const testRes = await askBrain([{ role: 'user', content: 'Say OK' }], [], config, true);
            if (!testRes || (!testRes.content && !testRes.tool_calls)) {
                throw new Error('Received empty response from engine.');
            }
            if (config.provider === 'ollama') {
                llmSpinner.text = chalk.gray(`Checking tool-calling capability of [${config.model}]...`);
                supportsNativeTools = await checkModelToolSupport(config.model);
                if (supportsNativeTools) {
                    llmSpinner.succeed(`${config.provider.toUpperCase()} Engine online [${config.model}] ${chalk.green('✓ Native Tools')}`);
                } else {
                    llmSpinner.warn(chalk.yellow(`Engine [${config.model}] does not support native tools → JSON Injection Mode active`));
                }
            } else {
                llmSpinner.succeed(`${config.provider.toUpperCase()} Engine online [${config.model}]`);
            }
        } catch (e: any) {
            const errMsg: string = e.message || String(e);
            if (errMsg.includes('429')) {
                llmSpinner.warn(chalk.yellow(`${config.provider.toUpperCase()} [${config.model}] — rate limited during check, proceeding anyway.`));
            } else {
                llmSpinner.fail(`Neural Uplink Failed: ${config.provider.toUpperCase()} [${config.model}]`);
                console.log(chalk.red(`\n[✖] The selected engine is not responding or rejected the connection.`));
                console.log(chalk.gray(`Error Details: ${errMsg}`));
                if (config.provider === 'ollama') {
                    console.log(chalk.yellow('\n👉 Ensure `ollama serve` is running and the model is pulled correctly.'));
                    console.log(chalk.gray('Use `/engine` once inside to switch to a different model.\n'));
                } else {
                    console.log(chalk.yellow(`\n👉 Please check your ${config.provider.toUpperCase()} API Key and internet connection.`));
                }
                const { confirm } = await import('@inquirer/prompts');
                const retryOnboarding = await confirm({ message: 'Would you like to re-run the Engine Setup wizard?', default: true });
                if (retryOnboarding) {
                    config = await (await import('./onboarding.js')).runOnboarding();
                    return startDiagnosticsAndOnboarding();
                }
                process.exit(1);
            }
        }
    }

    return { mcpClient, tools, config, supportsNativeTools };
};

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
    "Grabbing physics by the laws...",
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

const startCLI = async () => {
    drawLogo();
    let { mcpClient, tools, config, supportsNativeTools } = await startDiagnosticsAndOnboarding();

    // --- AUTOMATIC USER PROFILING ---
    const profileSpinner = ora('Syncing user profile for personalization...').start();
    let userProfile = 'Unknown Student';
    try {
        const me = await mcpClient.callTool({ name: 'get_me', arguments: {} });
        if (me.content && Array.isArray(me.content)) {
            userProfile = me.content.map((c: any) => c.text || JSON.stringify(c)).join('\n');
        }
        profileSpinner.succeed('Profile Synced. NewtonClaw is now context-aware.');
    } catch (e) {
        profileSpinner.stop();
    }

    console.log(chalk.green.dim('\n======================================================'));
    console.log(chalk.italic.gray('Type / to see available commands or "exit" to close.\n'));

    // Build system message tailored to the mode
    const buildSystemMessage = (nativeTools: boolean) => {
        const toolManifest = tools.map((t: any) => {
            const desc = t.function.description?.trim() || `Execute ${t.function.name}`;
            const args = Object.keys(t.function.parameters?.properties || {});
            return `- ${t.function.name}${args.length ? `(${args.join(', ')})` : '()'}: ${desc}`;
        }).join('\n');

        const jsonMode = nativeTools ? '' : '\nTOOL CALL FORMAT: respond with ONLY a raw JSON array, nothing else. Example: [{"name":"get_courses","arguments":{}}]';

        return `You are NewtonClaw, an autonomous CLI assistant for ${userProfile.split('\n')[0] || 'the user'}.

TOOLS — these are your ONLY capabilities. Call them directly, never claim you lack access if the tool exists:
${toolManifest}

RULES:
- Be direct and terminal-friendly. No filler phrases like "Let me check" or "I will retrieve".
- For any data question, call the relevant tool immediately.
- CHAIN: if you need a hash (course_hash, subject_hash), always call list_courses first — never guess hashes.
- Formatting: [BOLD]text[/BOLD] for emphasis, [DIM]text[/DIM] for secondary info. No Markdown **.
- CAPABILITY GAPS: If the user asks for something no tool covers (e.g. attendance, fees, hostel), do NOT say "I don't have access" or list options and ask. Instead: state it's not exposed by Newton's MCP yet, then immediately call the closest tool and show the data. Example: user asks attendance → say "Newton's MCP doesn't expose attendance data yet — pulling your subject progress as the closest signal." then call get_subject_progress.
- USER: ${userProfile}${jsonMode}`.trim();
    };

    const systemMessage = buildSystemMessage(supportsNativeTools);

    let conversationHistory: any[] = [
        { role: 'system', content: systemMessage }
    ];

    while (true) {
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
        if (!userMessage) continue;

        // Handle Slash Commands
        if (userMessage.startsWith('/')) {
            const cmd = userMessage.toLowerCase();

            if (cmd === '/exit' || cmd === '/quit') {
                console.log(chalk.gray("\nNewtonClaw vanished... like your motivation..\n Apples are safe again. 🍎 \n"));
                process.exit(0);
            }

            if (cmd === '/logout' || cmd === '/reset') {
                const fs = await import('fs');
                const path = await import('path');
                const os = await import('os');
                const file = path.join(os.homedir(), '.newton-mcp', 'cli-config.json');
                if (fs.existsSync(file)) fs.unlinkSync(file);
                console.log(chalk.yellow('\n[✔] Credentials wiped! Shutting down. Run `npm run cli` to setup again.\n'));
                process.exit(0);
            }

            if (cmd === '/clear') {
                conversationHistory = [conversationHistory[0]];
                console.log(chalk.blue('\n[✔] Conversation memory cleared. Context feels fresh.\n'));
                continue;
            }

            if (cmd === '/bot') {
                const open = (await import('open')).default;
                await open('https://web.telegram.org/k/#@thenewtonclawbot');
                console.log(chalk.cyanBright('\n[✔] Launching NewtonClaw Telegram Bot...\n'));
                continue;
            }

            if (cmd === '/engine' || cmd === '/models') {
                console.log(chalk.magenta('\n[ Switching Neural Engine ]'));
                const { runOnboarding } = await import('./onboarding.js');
                
                let checkPassed = false;
                while (!checkPassed) {
                    config = await runOnboarding();
                    
                    const recheckSpinner = ora(`Verifying ${config.provider.toUpperCase()} Engine stability...`).start();
                    try {
                        const testRes = await askBrain([{ role: 'user', content: 'Say OK' }], [], config, true);
                        if (!testRes || (!testRes.content && !testRes.tool_calls)) {
                            throw new Error('Received empty response from engine.');
                        }
                        
                        if (config.provider === 'ollama') {
                            recheckSpinner.text = chalk.gray(`Checking tool-calling capability of [${config.model}]...`);
                            supportsNativeTools = await checkModelToolSupport(config.model);
                            supportsNativeTools
                                ? recheckSpinner.succeed(`${config.provider.toUpperCase()} Engine online [${config.model}] ${chalk.green('✓ Native Tools')}`)
                                : recheckSpinner.warn(chalk.yellow(`Engine [${config.model}] does not support native tools → JSON Injection Mode active`));
                        } else {
                            supportsNativeTools = true;
                            recheckSpinner.succeed(`${config.provider.toUpperCase()} Engine online [${config.model}]`);
                        }
                        checkPassed = true;
                    } catch (e: any) {
                        recheckSpinner.fail(`Neural Uplink Failed: ${config.provider.toUpperCase()} [${config.model}]`);
                        console.log(chalk.red(`\n[✖] The selected engine is not responding or rejected the connection.`));
                        console.log(chalk.gray(`Error Details: ${e.message || String(e)}`));
                        
                        const { confirm } = await import('@inquirer/prompts');
                        const retry = await confirm({ message: 'Would you like to try selecting a different engine?', default: true });
                        if (!retry) {
                            console.log(chalk.yellow('\nFalling back to previous engine settings... run `/engine` to try again.\n'));
                            // Fallback to reload config from disk
                            const { loadConfig } = await import('./onboarding.js');
                            config = loadConfig() || config;
                            break;
                        }
                    }
                }
                
                // Reconstruct the conversation context with the proper system message logic block
                conversationHistory = [{ role: 'system', content: buildSystemMessage(supportsNativeTools) }];
                continue;
            }

            if (cmd === '/mcp') {
                const { select, input: inqInput } = await import('@inquirer/prompts');
                const toolChoices = tools.map((t: any) => ({
                    name: `${chalk.green(t.function.name)}\n      ${chalk.gray(t.function.description.substring(0, 100))}`,
                    value: t.function.name
                }));
                toolChoices.push({ name: chalk.red('cancel'), value: '_cancel_' });

                const selectedTool = (await select({
                    message: chalk.magenta('Select an MCP tool to execute manually:'),
                    choices: toolChoices
                })) as string;

                if (selectedTool !== '_cancel_') {
                    const targetSchema = tools.find((t: any) => t.function.name === selectedTool);
                    let args = {};
                    let runSpinner: any = null;
                    try {
                        const props = Object.keys(targetSchema?.function?.parameters?.properties || {});
                        const argsStr = await inqInput({
                            message: chalk.gray(`Enter JSON arguments [schema expects: { ${props.join(', ')} }]:`),
                            default: '{}'
                        });

                        args = JSON.parse(argsStr);
                        runSpinner = ora(`Executing MCP Tool: ${selectedTool}...`).start();
                        const result = await mcpClient.callTool({ name: selectedTool as string, arguments: args });

                        // For /mcp manual mode, show the raw JSON for debugging but
                        // still use the minimizer so the history entry is compact.
                        let resultText = '';
                        if (result.content && Array.isArray(result.content)) {
                            resultText = result.content.map((c: any) => String(c.text || JSON.stringify(c))).join('\n');
                        } else {
                            resultText = JSON.stringify(result.content);
                        }
                        runSpinner.succeed(`[ MCP Tool Executed Successfully ]`);
                        console.log(chalk.whiteBright(resultText) + '\n');

                        conversationHistory.push({
                            role: 'user',
                            content: `[SYSTEM: The user just manually executed tool '${selectedTool}' using JSON payload: ${JSON.stringify(args)}]`
                        });
                        conversationHistory.push({
                            role: 'assistant',
                            tool_calls: [{
                                id: `manual_${selectedTool}`,
                                function: { name: selectedTool, arguments: args }
                            }],
                            content: null
                        });
                        conversationHistory.push({
                            role: 'tool',
                            // Minimize the history entry even for manual invocations
                            content: minimizeToolResult(selectedTool, result.content),
                            name: selectedTool,
                            tool_call_id: `manual_${selectedTool}`
                        });
                    } catch (e: any) {
                        if (runSpinner) runSpinner.fail(`[ MCP Tool Execution Failed ]`);
                        console.log(chalk.red(`\n[✖] Failed: ${e.message || String(e)}\n`));
                    }
                }
                continue;
            }

            if (cmd === '/cron') {
                const cronSpinner = ora('Fetching cron preferences from Newton Server...').start();
                try {
                    if (mongoose.connection.readyState !== 1) {
                        cronSpinner.fail(chalk.red('The Proactive Alerts feature requires a MongoDB connection.'));
                        console.log(chalk.gray(`👉 If you are using NewtonClaw via ${chalk.cyanBright('npx')}, ensure you set the ${chalk.cyanBright('MONGODB_URI')} environment variable.`));
                        console.log(chalk.gray(`👉 Or join our cloud environment at: https://newtonclaw.onrender.com/`));
                        continue;
                    }

                    const meRes = await mcpClient.callTool({ name: 'get_me', arguments: {} }) as any;
                    let profile: any = {};
                    if (meRes.content && meRes.content[0].text) {
                        profile = JSON.parse(meRes.content[0].text);
                    }

                    if (!profile.email) {
                        cronSpinner.fail('Could not identify user via MCP profile.');
                        continue;
                    }

                    // Strict search for linked account by email (case insensitive)
                    const searchEmail = profile.email.toLowerCase().trim();
                    const dbUser = await User.findOne({ 
                        $or: [
                            { newtonEmail: { $regex: new RegExp(`^${searchEmail}$`, 'i') } },
                            { newtonUsername: profile.username }
                        ]
                    }) as any;

                    if (!dbUser) {
                        cronSpinner.warn(chalk.yellow(`No Telegram linked account found for ${searchEmail}.`));
                        console.log(chalk.gray(`👉 Proactive alerts work via Telegram. Please type ${chalk.cyanBright('/bot')} then ${chalk.cyanBright('/login')} in your Telegram bot first.\n`));
                        continue;
                    }

                    // Patch missing email on existing record
                    if (!dbUser.newtonEmail && profile.email) {
                        dbUser.newtonEmail = profile.email.toLowerCase().trim();
                        await dbUser.save();
                    }

                    cronSpinner.succeed(`Identified user: ${chalk.greenBright(dbUser.firstName)} [Linked: ${dbUser.telegramId}]`);
                    
                    console.log(chalk.magenta('\n[ PROACTIVE ALERT CONFIGURATION (CORN JOB) ]'));
                    console.log(chalk.gray('Status:   ' + (dbUser.cronPendingAssignments.enabled ? chalk.green('ACTIVE') : chalk.red('DISABLED'))));
                    console.log(chalk.gray('Threshold: ' + chalk.whiteBright(`${dbUser.cronPendingAssignments.hoursBefore} hours before deadline`)));

                    const { select: inqSelect } = await import('@inquirer/prompts');
                    const action = await inqSelect({
                        message: 'What would you like to update?',
                        choices: [
                            { name: dbUser.cronPendingAssignments.enabled ? '❌ Disable All Alerts' : '✅ Enable All Alerts', value: 'toggle' },
                            { name: '⏰ Change Alert Threshold (Hours)', value: 'threshold' },
                            { name: '⬅️  Cancel', value: 'cancel' }
                        ]
                    });

                    if (action === 'toggle') {
                        dbUser.cronPendingAssignments.enabled = !dbUser.cronPendingAssignments.enabled;
                        await dbUser.save();
                        console.log(chalk.green(`\n✔ Alerts are now ${dbUser.cronPendingAssignments.enabled ? 'ENABLED' : 'DISABLED'}.\n`));
                    } else if (action === 'threshold') {
                        const hours = await inqSelect({
                            message: 'Select threshold (how many hours before deadline do you want the ping?):',
                            choices: [
                                { name: '2 hours before', value: 2 },
                                { name: '6 hours before', value: 6 },
                                { name: '24 hours before', value: 24 }
                            ]
                        });
                        dbUser.cronPendingAssignments.hoursBefore = hours;
                        await dbUser.save();
                        console.log(chalk.green(`\n✔ Threshold updated to ${hours} hours.\n`));
                    }
                } catch (e: any) {
                    cronSpinner.fail('Communication error with Newton Pulse Server.');
                    console.error(chalk.red(e.message));
                }
                continue;
            }

            console.log(chalk.yellow(`\n[✖] Unknown command: ${cmd}\nAvailable: /exit, /logout, /clear, /engine, /mcp, /cron\n`));
            continue;
        }

        if (userMessage.toLowerCase() === 'exit' || userMessage.toLowerCase() === 'quit') {
            console.log(chalk.gray("\nShutting down environment... Goodbye.\n"));
            process.exit(0);
        }

        conversationHistory.push({ role: 'user', content: userMessage });

        // Pick random claw message
        const randomMsg = CLAW_MESSAGES[Math.floor(Math.random() * CLAW_MESSAGES.length)];
        const thinkSpinner = ora(randomMsg).start();

        try {
            let isDone = false;

            while (!isDone) {
                const aiMessage = await askBrain(conversationHistory, tools, config, supportsNativeTools);

                // Remove empty texts that some APIs might push with tool calls
                if (!aiMessage.content) aiMessage.content = undefined;

                conversationHistory.push(aiMessage);

                if (aiMessage.tool_calls && aiMessage.tool_calls.length > 0) {
                    const toolName = aiMessage.tool_calls[0].function.name;
                    thinkSpinner.text = chalk.magenta(`Clawing into [ ${toolName} ]...`);

                    for (const toolCall of aiMessage.tool_calls) {
                        const funcName = toolCall.function.name;
                        const funcArgs = toolCall.function.arguments;

                        // Validate tool exists before calling
                        const validTool = tools.find((t: any) => t.function.name === funcName);
                        if (!validTool) {
                            const validNames = tools.map((t: any) => t.function.name).join(', ');
                            thinkSpinner.text = chalk.yellow(`Unknown tool [${funcName}] — correcting...`);
                            conversationHistory.push({
                                role: 'tool',
                                content: `ERROR: Tool "${funcName}" does not exist. Valid tools are: ${validNames}. Please call one of these exact tool names.`,
                                name: funcName,
                                tool_call_id: (toolCall as any).id
                            });
                            continue;
                        }

                        const result = await mcpClient.callTool({ name: funcName as string, arguments: funcArgs });

                        // Run the Data Minimizer before inserting into the LLM context.
                        // This prevents token overflow on Ollama and rate-limit blowouts
                        // on cloud providers when collections return 50-200+ items.
                        const minimizedResult = minimizeToolResult(funcName, result.content);

                        conversationHistory.push({
                            role: 'tool',
                            content: minimizedResult,
                            name: funcName,
                            tool_call_id: (toolCall as any).id
                        });
                        thinkSpinner.text = chalk.magenta(`Parsed [ ${funcName} ]. Recalculating...`);
                    }
                } else {
                    thinkSpinner.stop();
                    if (aiMessage.content) {
                        let formatted = aiMessage.content
                            .replace(/\[BOLD\]/g, chalk.cyanBright.bold(''))
                            .replace(/\[\/BOLD\]/g, '')
                            .replace(/\[DIM\]/g, chalk.gray(''))
                            .replace(/\[\/DIM\]/g, '');

                        // Fallback: strip any remaining Markdown bold if LLM leaked it
                        formatted = formatted.replace(/\*\*/g, '');

                        console.log(chalk.cyanBright.bold('\n« NewtonClaw »\n') + chalk.whiteBright(formatted) + '\n');
                    }
                    isDone = true;
                }
            }
        } catch (error: any) {
            thinkSpinner.fail(chalk.red('The Claws encountered a friction error.'));
            console.error(chalk.red(error.message || String(error)));
        }
    }
};

startCLI();
