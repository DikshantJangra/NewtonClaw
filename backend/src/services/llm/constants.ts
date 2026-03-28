export type LlmProvider = 'ollama' | 'openai' | 'anthropic' | 'gemini' | 'groq' | 'openrouter' | 'nvidia' | 'custom';

export interface ModelOption {
    name: string;
    id: string;
    description?: string;
    contextWindow?: number;
    recommended?: boolean;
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
    ollama: {
        name: 'Ollama',
        baseUrl: 'http://localhost:11434/v1',
        defaultModel: 'qwen2.5-coder:7b',
        description: 'Local, Secure, Zero Cost. Best for privacy.',
        requiresApiKey: false
    },
    openai: {
        name: 'OpenAI',
        defaultModel: 'gpt-4o-mini',
        models: [
            { name: 'gpt-4o', id: 'gpt-4o', recommended: true },
            { name: 'gpt-4o-mini', id: 'gpt-4o-mini' }
        ],
        description: 'Industry standard models (Cloud).',
        requiresApiKey: true
    },
    anthropic: {
        name: 'Anthropic',
        defaultModel: 'claude-3-5-sonnet-20240620',
        description: 'Claude 3.5 Sonnet — Best for reasoning.',
        requiresApiKey: true
    },
    gemini: {
        name: 'Google Gemini',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/',
        defaultModel: 'gemini-2.0-flash-lite',
        description: 'Google Generative AI (Native or OpenAI-compat).',
        requiresApiKey: true
    },
    groq: {
        name: 'Groq',
        baseUrl: 'https://api.groq.com/openai/v1',
        defaultModel: 'llama-3.3-70b-versatile',
        models: [
            { name: 'llama-3.3-70b-versatile', id: 'llama-3.3-70b-versatile', recommended: true },
            { name: 'llama-3.1-8b-instant', id: 'llama-3.1-8b-instant' },
            { name: 'llama3-70b-8192', id: 'llama3-70b-8192' },
            { name: 'gemma2-9b-it', id: 'gemma2-9b-it' },
            { name: 'mixtral-8x7b-32768', id: 'mixtral-8x7b-32768' }
        ],
        description: 'Ultra-fast inference (Cloud).',
        requiresApiKey: true
    },
    openrouter: {
        name: 'OpenRouter',
        baseUrl: 'https://openrouter.ai/api/v1',
        defaultModel: 'qwen/qwen3-coder:free',
        models: [
            { name: 'qwen/qwen3-coder:free', id: 'qwen/qwen3-coder:free', recommended: true },
            { name: 'meta-llama/llama-3.3-70b-instruct:free', id: 'meta-llama/llama-3.3-70b-instruct:free' },
            { name: 'nvidia/nemotron-3-super-120b-a12b:free', id: 'nvidia/nemotron-3-super-120b-a12b:free' },
            { name: 'mistralai/mistral-small-3.1-24b-instruct:free', id: 'mistralai/mistral-small-3.1-24b-instruct:free' },
            { name: 'qwen/qwen3-next-80b-a3b-instruct:free', id: 'qwen/qwen3-next-80b-a3b-instruct:free' },
            { name: 'google/gemma-3-27b-it:free', id: 'google/gemma-3-27b-it:free' },
            { name: 'nousresearch/hermes-3-llama-3.1-405b:free', id: 'nousresearch/hermes-3-llama-3.1-405b:free' },
            { name: 'minimax/minimax-m2.5:free', id: 'minimax/minimax-m2.5:free' }
        ],
        description: 'Unified access to any cloud model.',
        requiresApiKey: true
    },
    nvidia: {
        name: 'NVIDIA NIM',
        baseUrl: 'https://integrate.api.nvidia.com/v1',
        defaultModel: 'nvidia/llama-3.3-nemotron-super-49b-v1.5',
        models: [
            { name: 'nvidia/llama-3.3-nemotron-super-49b-v1.5', id: 'nvidia/llama-3.3-nemotron-super-49b-v1.5', recommended: true },
            { name: 'nvidia/llama-3.1-nemotron-ultra-253b-v1', id: 'nvidia/llama-3.1-nemotron-ultra-253b-v1' },
            { name: 'nvidia/llama-3.1-nemotron-70b-instruct', id: 'nvidia/llama-3.1-nemotron-70b-instruct' },
            { name: 'nvidia/nemotron-3-super-120b-a12b', id: 'nvidia/nemotron-3-super-120b-a12b' },
            { name: 'qwen/qwen3-coder-480b-a35b-instruct', id: 'qwen/qwen3-coder-480b-a35b-instruct' },
            { name: 'qwen/qwen3-next-80b-a3b-instruct', id: 'qwen/qwen3-next-80b-a3b-instruct' },
            { name: 'deepseek-ai/deepseek-v3.2', id: 'deepseek-ai/deepseek-v3.2' },
            { name: 'deepseek-ai/deepseek-r1-distill-llama-8b', id: 'deepseek-ai/deepseek-r1-distill-llama-8b' },
            { name: 'mistralai/mistral-small-3.1-24b-instruct', id: 'mistralai/mistral-small-3.1-24b-instruct' }
        ],
        description: 'NVIDIA specialized models.',
        requiresApiKey: true
    },
    custom: {
        name: 'Custom Endpoint',
        defaultModel: 'llama-3.1-8b',
        description: 'Connect to any OpenAI-compatible API.',
        requiresApiKey: false
    }
};
