import ollama from 'ollama';
import { askBrain as sharedAskBrain, BrainConfig } from '../services/llm/brain.js';
import { CliConfig } from './onboarding.js';

// Re-export shared logic for CLI usage
export { cleanSchema, normalizeMessagesForApi, extractToolCallsFromContent, buildToolsBlock } from '../services/llm/utils.js';

// Check if Ollama daemon is reachable
export const checkOllamaStatus = async (): Promise<boolean> => {
    try {
        await ollama.list();
        return true;
    } catch (e) {
        return false;
    }
}

// Check if specific model exists locally
export const checkModelAvailability = async (model: string): Promise<boolean> => {
    try {
        const models = await ollama.list();
        return models.models.some(m => m.name === model || m.name.startsWith(model + ':'));
    } catch (e) {
        return false;
    }
}

export const pullModel = async (model: string, onProgress: (msg: string) => void) => {
    const stream = await ollama.pull({ model: model, stream: true });
    for await (const part of stream) {
        if (part.digest) {
            let percent = 0;
            if (part.completed && part.total) {
                percent = Math.round((part.completed / part.total) * 100);
            }
            onProgress(`${part.status} [${percent}%]`);
        } else {
            onProgress(part.status);
        }
    }
}

/**
 * Checks if an Ollama model natively supports tool calling.
 */
export const checkModelToolSupport = async (model: string): Promise<boolean> => {
    const dummyTool = [{
        type: 'function' as const,
        function: {
            name: 'test_tool',
            description: 'A test tool',
            parameters: { type: 'object', properties: { q: { type: 'string' } } }
        }
    }];

    try {
        const res = await ollama.chat({
            model,
            messages: [{ role: 'user', content: 'Use test_tool with q=hello' }],
            tools: dummyTool
        });
        if (res.message.tool_calls && res.message.tool_calls.length > 0) return true;
        return false;
    } catch (e: any) {
        return false;
    }
}

/**
 * Wrapper for askBrain that matches the CLI's config structure.
 */
export const askBrain = async (
    messages: any[],
    tools: any[],
    config: CliConfig,
    supportsNativeTools: boolean = true
) => {
    const brainConfig: BrainConfig = {
        provider: config.provider,
        model: config.model,
        apiKey: config.apiKey
    };
    return sharedAskBrain(messages, tools, brainConfig, supportsNativeTools);
};
