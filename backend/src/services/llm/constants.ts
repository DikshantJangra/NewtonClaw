export type LlmProvider = 'ollama' | 'openai' | 'anthropic' | 'gemini' | 'groq' | 'openrouter' | 'nvidia' | 'custom';

export interface ModelOption {
    name: string;
    id: string;
    description?: string;
    contextWindow?: number;
    recommended?: boolean;
    strengthPriority?: number; // Higher = Stronger
}

export interface ProviderInfo {
    name: string;
    baseUrl?: string;
    defaultModel: string;
    models?: ModelOption[];
    description: string;
    requiresApiKey: boolean;
}

export const LLM_PROVIDERS: Record<LlmProvider, ProviderInfo> = {
    anthropic: {
        name: 'Anthropic',
        defaultModel: 'claude-3-5-sonnet-20240620',
        description: 'Claude 3.5 Sonnet — ⭐ STRONGEST RECOMMENDATION for reliability and power.',
        requiresApiKey: true
    },
    openai: {
        name: 'OpenAI',
        defaultModel: 'gpt-4o-mini',
        models: [
            { name: 'gpt-4o', id: 'gpt-4o', recommended: true, strengthPriority: 100 },
            { name: 'gpt-4o-mini', id: 'gpt-4o-mini', strengthPriority: 50 }
        ],
        description: 'Industry Standard. High power and stable tool-calling.',
        requiresApiKey: true
    },
    nvidia: {
        name: 'NVIDIA NIM',
        baseUrl: 'https://integrate.api.nvidia.com/v1',
        defaultModel: 'nvidia/llama-3.1-nemotron-ultra-253b-v1',
        models: [
            { name: 'nvidia/llama-3.1-nemotron-ultra-253b-v1', id: 'nvidia/llama-3.1-nemotron-ultra-253b-v1', recommended: true, strengthPriority: 1000 },
            { name: 'qwen/qwen3-coder-480b-a35b-instruct', id: 'qwen/qwen3-coder-480b-a35b-instruct', strengthPriority: 900 },
            { name: 'nvidia/nemotron-3-super-120b-a12b', id: 'nvidia/nemotron-3-super-120b-a12b', strengthPriority: 800 },
            { name: 'nvidia/llama-3.3-nemotron-super-49b-v1.5', id: 'nvidia/llama-3.3-nemotron-super-49b-v1.5', strengthPriority: 700 },
            { name: 'deepseek-ai/deepseek-v3.2', id: 'deepseek-ai/deepseek-v3.2', strengthPriority: 650 },
            { name: 'nvidia/llama-3.1-nemotron-70b-instruct', id: 'nvidia/llama-3.1-nemotron-70b-instruct', strengthPriority: 600 },
            { name: 'qwen/qwen3-next-80b-a3b-instruct', id: 'qwen/qwen3-next-80b-a3b-instruct', strengthPriority: 500 },
            { name: 'mistralai/mistral-small-3.1-24b-instruct', id: 'mistralai/mistral-small-3.1-24b-instruct', strengthPriority: 400 },
            { name: 'deepseek-ai/deepseek-r1-distill-llama-8b', id: 'deepseek-ai/deepseek-r1-distill-llama-8b', strengthPriority: 100 }
        ],
        description: 'High Performance. 💡 FREE CREDIT TIER available for minimal/testing usage.',
        requiresApiKey: true
    },
    gemini: {
        name: 'Google Gemini',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/',
        defaultModel: 'gemini-2.0-flash-lite',
        description: 'Google Generative AI. Good budget-friendly intelligence.',
        requiresApiKey: true
    },
    groq: {
        name: 'Groq',
        baseUrl: 'https://api.groq.com/openai/v1',
        defaultModel: 'llama-3.3-70b-versatile',
        models: [
            { name: 'llama-3.3-70b-versatile', id: 'llama-3.3-70b-versatile', recommended: true, strengthPriority: 100 },
            { name: 'llama3-70b-8192', id: 'llama3-70b-8192', strengthPriority: 90 },
            { name: 'mixtral-8x7b-32768', id: 'mixtral-8x7b-32768', strengthPriority: 80 },
            { name: 'gemma2-9b-it', id: 'gemma2-9b-it', strengthPriority: 50 },
            { name: 'llama-3.1-8b-instant', id: 'llama-3.1-8b-instant', strengthPriority: 10 }
        ],
        description: 'Ultra-fast inference speed.',
        requiresApiKey: true
    },
    openrouter: {
        name: 'OpenRouter',
        baseUrl: 'https://openrouter.ai/api/v1',
        defaultModel: 'qwen/qwen3-coder:free',
        models: [
            { name: 'nousresearch/hermes-3-llama-3.1-405b:free', id: 'nousresearch/hermes-3-llama-3.1-405b:free', recommended: true, strengthPriority: 1000 },
            { name: 'nvidia/nemotron-3-super-120b-a12b:free', id: 'nvidia/nemotron-3-super-120b-a12b:free', strengthPriority: 800 },
            { name: 'meta-llama/llama-3.3-70b-instruct:free', id: 'meta-llama/llama-3.3-70b-instruct:free', strengthPriority: 500 },
            { name: 'qwen/qwen3-next-80b-a3b-instruct:free', id: 'qwen/qwen3-next-80b-a3b-instruct:free', strengthPriority: 450 },
            { name: 'google/gemma-3-27b-it:free', id: 'google/gemma-3-27b-it:free', strengthPriority: 400 },
            { name: 'qwen/qwen3-coder:free', id: 'qwen/qwen3-coder:free', strengthPriority: 350 },
            { name: 'mistralai/mistral-small-3.1-24b-instruct:free', id: 'mistralai/mistral-small-3.1-24b-instruct:free', strengthPriority: 300 },
            { name: 'minimax/minimax-m2.5:free', id: 'minimax/minimax-m2.5:free', strengthPriority: 200 }
        ],
        description: 'Flexible Cloud Hub. Good for free experimentation.',
        requiresApiKey: true
    },
    ollama: {
        name: 'Ollama',
        baseUrl: 'http://localhost:11434/v1',
        defaultModel: 'qwen2.5-coder:7b',
        description: 'Local & Private. ⚠️ WARNING: Tool-calling peaks at 20-30B+ parameters; smaller models may fail.',
        requiresApiKey: false
    },
    custom: {
        name: 'Custom Endpoint',
        defaultModel: 'llama-3.1-8b',
        description: 'Connect to any OpenAI-compatible API.',
        requiresApiKey: false
    }
};


