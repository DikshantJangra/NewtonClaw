import { select, input, confirm, password } from '@inquirer/prompts';
import fs from 'fs';
import path from 'path';
import os from 'os';
import chalk from 'chalk';
import ora from 'ora';
import ollama from 'ollama';
import { checkOllamaStatus, checkModelAvailability, pullModel } from './llm.js';
import { LLM_PROVIDERS, LlmProvider } from '../services/llm/constants.js';

export interface CliConfig {
    provider: LlmProvider;
    model: string;
    apiKey?: string;
}

const CONFIG_DIR = path.join(os.homedir(), '.newton-mcp');
const CONFIG_FILE = path.join(CONFIG_DIR, 'cli-config.json');

export const loadConfig = (): CliConfig | null => {
    if (fs.existsSync(CONFIG_FILE)) {
        try {
            return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
        } catch (e) {
            return null;
        }
    }
    return null;
};

export const saveConfig = (config: CliConfig) => {
    if (!fs.existsSync(CONFIG_DIR)) {
        fs.mkdirSync(CONFIG_DIR, { recursive: true });
    }
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
};

export const runOnboarding = async (): Promise<CliConfig> => {
    console.log(chalk.cyanBright.bold('\n[ INITIALIZING NEURAL UPLINK... ]\n'));
    console.log(chalk.gray('Welcome to NewtonClaw. It appears you have not configured your CLI engine yet.'));
    console.log(chalk.gray('Let\'s set up your preferred brain for the terminal environment.\n'));

    const providerId = await select({
        message: 'Select your preferred Engine Provider:',
        choices: Object.entries(LLM_PROVIDERS).map(([id, info]) => ({
            name: info.name,
            value: id as LlmProvider,
            description: info.description
        }))
    });

    const provider = LLM_PROVIDERS[providerId];
    let apiKey = '';
    let chosenModel = '';

    if (providerId !== 'ollama') {
        if (provider.requiresApiKey) {
            apiKey = await password({ message: `Enter your ${provider.name} API Key:` });
        }

        if (provider.models && provider.models.length > 0) {
            const modelChoices = provider.models.map(m => ({
                name: m.recommended ? `${m.name} [Recommended]` : m.name,
                value: m.id
            }));
            modelChoices.push({ name: '✎  Enter custom model ID manually', value: '_custom_' });

            const selection = await select({
                message: `Select ${provider.name} Model:`,
                choices: modelChoices
            });

            chosenModel = selection === '_custom_'
                ? await input({ message: `Enter ${provider.name} Model ID:`, default: provider.defaultModel })
                : selection;
        } else if (providerId === 'custom') {
            chosenModel = await input({ message: 'Enter Model Name (e.g., llama-3.1-8b):', default: provider.defaultModel });
        } else {
            chosenModel = provider.defaultModel;
            console.log(chalk.gray(`> Defaults to ${chosenModel} for optimum tool calling.`));
        }
    } else {

        const diagSpinner = ora('Locating Local Ollama Daemon...').start();
        const isReady = await checkOllamaStatus();
        if (!isReady) {
            diagSpinner.fail('Ollama daemon not detected!');
            console.log(chalk.yellow('\n👉 Please run `ollama serve` in another terminal or open the Ollama app.'));
            console.log(chalk.gray('Restart this CLI once Ollama is running.\n'));
            process.exit(1);
        }
        diagSpinner.succeed('Ollama connection established.');

        // Fetch installed models dynamically
        let installedModels: any[] = [];
        try {
            const listRes = await ollama.list();
            installedModels = listRes.models;
        } catch (e) {
            installedModels = [];
        }

        const choices = installedModels.map(m => {
            const sizeGB = (m.size / (1024 * 1024 * 1024)).toFixed(1);
            return {
                name: `${m.name} (${sizeGB} GB)`,
                value: m.name
            };
        });

        choices.push({ name: '⭳ Download a New Model...', value: '_new_' });

        chosenModel = await select({
            message: 'Select a Local Model:',
            choices: choices
        });

        if (chosenModel === '_new_') {
            chosenModel = await input({ 
                message: 'Enter model tag to download (e.g., qwen2.5-coder:7b):', 
                default: 'qwen2.5-coder:7b' 
            });

            const pull = await confirm({ message: `Would you like to auto-download ${chalk.cyan(chosenModel)} now? (~4-8 GB)` });
            if (pull) {
                const pullSpinner = ora(`Pulling ${chosenModel}...`).start();
                try {
                    await pullModel(chosenModel, (status) => {
                        pullSpinner.text = chalk.gray(`Downloading: `) + status;
                    });
                    pullSpinner.succeed(`Successfully downloaded ${chosenModel}!`);
                } catch (e: any) {
                    pullSpinner.fail('Failed to download model.');
                    console.error(chalk.red(e.message));
                    process.exit(1);
                }
            } else {
                console.log(chalk.red('\nModel download aborted. Cannot proceed without a local model.\n'));
                process.exit(1);
            }
        }
    }

    const config: CliConfig = {
        provider: providerId,
        model: chosenModel,
        ...(apiKey ? { apiKey } : {})
    };

    saveConfig(config);
    console.log(chalk.greenBright('\n✔ Uplink Configured Successfully! Parameters securely stored in ~/.newton-mcp/cli-config.json\n'));
    
    return config;
};
