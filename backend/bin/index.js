#!/usr/bin/env node
import { select } from '@inquirer/prompts';
import chalk from 'chalk';
import figlet from "figlet";
import { getLocalUser } from '../dist/config/store.js';
import { runOnboarding } from '../dist/cli/onboarding.js';
import { startCliMode } from '../dist/interfaces/cli.js';
import { startTelegramDaemon } from '../dist/interfaces/telegram.js';

const drawLogo = () => {
    console.log(chalk.cyanBright(figlet.textSync("NewtonClaw", { font: "Standard" })));
    console.log(chalk.bold.whiteBright(" Local-First Autonomous Student Engine ⚡\n"));
};

const main = async () => {
    drawLogo();

    let user = getLocalUser();

    if (!user.isConfigured) {
        console.log(chalk.yellow("Welcome! Let's get you set up.\n"));
        await runOnboarding();
        user = getLocalUser();
    }

    console.log(chalk.whiteBright(`Select operating mode:`));
    
    const choice = await select({
        message: 'Where do you want to work today?',
        choices: [
            { name: '💻 Interactive CLI (Quick terminal chat)', value: 'cli' },
            { name: '📱 Telegram Bot (Run secretly & chat on mobile)', value: 'telegram' },
            { name: '⚙️  Reconfigure Neural Uplink', value: 'reconfig' },
            { name: '❌ Exit', value: 'exit' }
        ]
    });

    switch (choice) {
        case 'cli':
            await startCliMode();
            break;
        case 'telegram':
            await startTelegramDaemon();
            break;
        case 'reconfig':
            await runOnboarding();
            await main();
            break;
        case 'exit':
            process.exit(0);
    }
};

main().catch(err => {
    console.error(chalk.red("\n[✖] Critical Failure:"));
    console.error(err);
    process.exit(1);
});
