import { select, input, confirm, password } from '@inquirer/prompts';
import fs from 'fs';
import path from 'path';
import os from 'os';
import chalk from 'chalk';
import ora from 'ora';
import ollama from 'ollama';
import { checkOllamaStatus, checkModelAvailability, pullModel } from './llm.js';

export interface CliConfig {
    provider: 'ollama' | 'openai' | 'anthropic' | 'gemini' | 'groq' | 'openrouter' | 'nvidia';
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

    const provider = await select({
        message: 'Select your preferred Engine Provider:',
        choices: [
            { name: 'Ollama (Local, Secure, Zero Cost)', value: 'ollama', description: 'Runs models locally on your machine. Best for privacy.' },
            { name: 'OpenAI (Cloud)', value: 'openai', description: 'GPT-4o, GPT-4o-mini' },
            { name: 'Anthropic (Cloud)', value: 'anthropic', description: 'Claude 3.5 Sonnet' },
            { name: 'Groq (Cloud - Ultra Fast)', value: 'groq', description: 'Llama-3.1 70B served extremely fast' },
            { name: 'OpenRouter (Cloud)', value: 'openrouter', description: 'Access to any model via OpenRouter' },
            { name: 'NVIDIA NIM (Cloud)', value: 'nvidia', description: 'NVIDIA specialized models' },
        ]
    }) as CliConfig['provider'];

    let apiKey = '';
    let chosenModel = '';

    if (provider !== 'ollama') {
        apiKey = await password({ message: `Enter your ${provider.toUpperCase()} API Key:` });
        if (provider === 'openai') {
            chosenModel = await select({
                message: 'Select OpenAI Model:',
                choices: [
                    { name: 'gpt-4o', value: 'gpt-4o' },
                    { name: 'gpt-4o-mini', value: 'gpt-4o-mini' }
                ]
            });
        } else if (provider === 'anthropic') {
            chosenModel = 'claude-3-5-sonnet-20240620';
            console.log(chalk.gray(`> Defaults to ${chosenModel} for optimum tool calling.`));
        } else if (provider === 'groq') {
            chosenModel = await select({
                message: 'Select Groq Model:',
                choices: [
                    { name: 'llama-3.3-70b-versatile  [Recommended — Best tool use]', value: 'llama-3.3-70b-versatile' },
                    { name: 'llama-3.1-8b-instant     [Fastest, lightweight]', value: 'llama-3.1-8b-instant' },
                    { name: 'llama3-70b-8192          [Stable, reliable]', value: 'llama3-70b-8192' },
                    { name: 'gemma2-9b-it             [Google Gemma 2, fast]', value: 'gemma2-9b-it' },
                    { name: 'mixtral-8x7b-32768       [Large context window]', value: 'mixtral-8x7b-32768' },
                ]
            });
        } else if (provider === 'openrouter') {
            const orChoice = await select({
                message: 'Select OpenRouter Model:',
                choices: [
                    { name: 'qwen/qwen3-coder:free          [Best tool use — 262k ctx — Recommended]', value: 'qwen/qwen3-coder:free' },
                    { name: 'meta-llama/llama-3.3-70b-instruct:free  [Reliable 70B — 65k ctx]', value: 'meta-llama/llama-3.3-70b-instruct:free' },
                    { name: 'nvidia/nemotron-3-super-120b-a12b:free  [120B — 262k ctx]', value: 'nvidia/nemotron-3-super-120b-a12b:free' },
                    { name: 'mistralai/mistral-small-3.1-24b-instruct:free  [Fast — 128k ctx]', value: 'mistralai/mistral-small-3.1-24b-instruct:free' },
                    { name: 'qwen/qwen3-next-80b-a3b-instruct:free  [80B MoE — 262k ctx]', value: 'qwen/qwen3-next-80b-a3b-instruct:free' },
                    { name: 'google/gemma-3-27b-it:free      [Google 27B — 131k ctx]', value: 'google/gemma-3-27b-it:free' },
                    { name: 'nousresearch/hermes-3-llama-3.1-405b:free  [405B — 131k ctx]', value: 'nousresearch/hermes-3-llama-3.1-405b:free' },
                    { name: 'minimax/minimax-m2.5:free       [196k ctx — large context]', value: 'minimax/minimax-m2.5:free' },
                    { name: '✎  Enter custom model ID manually', value: '_custom_' },
                ]
            });
            chosenModel = orChoice === '_custom_'
                ? await input({ message: 'Enter OpenRouter Model ID:', default: 'qwen/qwen3-coder:free' })
                : orChoice;
        } else if (provider === 'nvidia') {
            const nvidiaChoice = await select({
                message: 'Select NVIDIA NIM Model:',
                choices: [
                    { name: 'nvidia/llama-3.1-nemotron-ultra-253b-v1  [253B — Best quality]', value: 'nvidia/llama-3.1-nemotron-ultra-253b-v1' },
                    { name: 'nvidia/llama-3.3-nemotron-super-49b-v1.5  [49B — Recommended — fast + smart]', value: 'nvidia/llama-3.3-nemotron-super-49b-v1.5' },
                    { name: 'nvidia/llama-3.1-nemotron-70b-instruct    [70B — Reliable tool use]', value: 'nvidia/llama-3.1-nemotron-70b-instruct' },
                    { name: 'nvidia/nemotron-3-super-120b-a12b         [120B MoE — large ctx]', value: 'nvidia/nemotron-3-super-120b-a12b' },
                    { name: 'qwen/qwen3-coder-480b-a35b-instruct       [480B MoE — best coding]', value: 'qwen/qwen3-coder-480b-a35b-instruct' },
                    { name: 'qwen/qwen3-next-80b-a3b-instruct          [80B MoE — fast]', value: 'qwen/qwen3-next-80b-a3b-instruct' },
                    { name: 'deepseek-ai/deepseek-v3.2                 [DeepSeek V3.2]', value: 'deepseek-ai/deepseek-v3.2' },
                    { name: 'deepseek-ai/deepseek-r1-distill-llama-8b  [8B — lightweight reasoning]', value: 'deepseek-ai/deepseek-r1-distill-llama-8b' },
                    { name: 'mistralai/mistral-small-3.1-24b-instruct  [24B — fast Mistral]', value: 'mistralai/mistral-small-3.1-24b-instruct' },
                    { name: '✎  Enter custom model ID manually', value: '_custom_' },
                ]
            });
            chosenModel = nvidiaChoice === '_custom_'
                ? await input({ message: 'Enter NVIDIA NIM Model ID:', default: 'nvidia/llama-3.3-nemotron-super-49b-v1.5' })
                : nvidiaChoice;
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
        provider,
        model: chosenModel,
        ...(apiKey ? { apiKey } : {})
    };

    saveConfig(config);
    console.log(chalk.greenBright('\n✔ Uplink Configured Successfully! Parameters securely stored in ~/.newton-mcp/cli-config.json\n'));
    
    return config;
};
