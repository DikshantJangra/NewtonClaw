import ollama from 'ollama';
import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import { LlmProvider, LLM_PROVIDERS } from './constants.js';
import { 
    cleanSchema, 
    normalizeMessagesForApi, 
    extractToolCallsFromContent, 
    buildToolsBlock 
} from './utils.js';

export interface BrainConfig {
    provider: LlmProvider;
    model: string;
    apiKey?: string;
    baseUrl?: string;
}

/**
 * The core LLM execution engine for NewtonClaw.
 * Handles provider-specific SDKs, message normalization, and tool-calling protocols.
 */
export const askBrain = async (
    messages: any[],
    tools: any[],
    config: BrainConfig,
    supportsNativeTools: boolean = true
) => {
    const { provider, model, apiKey, baseUrl } = config;

    if (provider === 'ollama') {
        let response: any;
        if (supportsNativeTools) {
            try {
                response = await ollama.chat({ 
                    model, 
                    messages, 
                    tools: tools.length > 0 ? tools : undefined 
                });
            } catch (e: any) {
                // Fallback for models that claim tool support but fail in practice
                if (e.message.includes('tool')) {
                    response = await ollama.chat({ model, messages });
                } else {
                    throw e;
                }
            }
            if (response.message.tool_calls && response.message.tool_calls.length > 0) {
                response.message.tool_calls = response.message.tool_calls.map((tc: any) => ({
                    ...tc, 
                    id: tc.id || `call_${tc.function.name}_${Date.now()}`
                }));
                return response.message;
            }
        } else {
            // JSON Injection Mode for models without native tool support
            const augmentedMessages = [...messages];
            const toolsBlock = tools.length > 0 ? buildToolsBlock(tools) : '';
            const lastUserIdx = augmentedMessages.map(m => m.role).lastIndexOf('user');
            if (lastUserIdx !== -1 && toolsBlock) {
                augmentedMessages[lastUserIdx] = { 
                    ...augmentedMessages[lastUserIdx], 
                    content: augmentedMessages[lastUserIdx].content + '\n\n' + toolsBlock 
                };
            }
            response = await ollama.chat({ model, messages: augmentedMessages });
        }

        const extracted = extractToolCallsFromContent(response.message.content);
        if (extracted) {
            response.message.tool_calls = extracted.map((c: any) => ({
                id: c.id || `call_${c.name}_${Date.now()}`,
                function: { name: c.name, arguments: c.arguments || {} }
            }));
            response.message.content = '';
        }
        return response.message;

    } else if (['openai', 'groq', 'openrouter', 'nvidia', 'gemini', 'custom'].includes(provider)) {
        let finalBaseUrl = baseUrl;
        const defaultHeaders: Record<string, string> = {};

        // Resolve base URL from constants if not provided explicitly
        if (!finalBaseUrl && provider !== 'custom') {
            finalBaseUrl = LLM_PROVIDERS[provider].baseUrl;
        }

        if (provider === 'openrouter') {
            defaultHeaders['HTTP-Referer'] = 'https://github.com/newtonclaw';
            defaultHeaders['X-Title'] = 'NewtonClaw';
        }

        const openai = new OpenAI({ 
            apiKey: apiKey || 'dummy-key', 
            baseURL: finalBaseUrl, 
            defaultHeaders 
        });

        const normalizedMsgs = normalizeMessagesForApi(messages);
        const cleanedTools = tools.map((t: any) => ({
            ...t,
            function: {
                ...t.function,
                parameters: cleanSchema(t.function.parameters || {}, t.function.parameters || {})
            }
        }));

        let response: any;
        try {
            response = await openai.chat.completions.create({ 
                model, 
                messages: normalizedMsgs, 
                tools: cleanedTools.length > 0 ? cleanedTools : undefined 
            });
        } catch (e: any) {
            const providerName = LLM_PROVIDERS[provider as keyof typeof LLM_PROVIDERS]?.name || provider;
            
            // Handle common API errors with detailed context
            if (e.status === 401 || e.status === 403) {
                throw new Error(`Authentication failed for ${providerName}. Please check your API key.`);
            }
            if (e.status === 429) {
                // OpenRouter often provides a detailed error in the body
                const details = e.error?.message || e.message || '';
                throw new Error(`Rate limit reached for ${providerName}. ${details}`);
            }

            // Fallback if tool-calling causes an error on certain models
            if (e.message?.toLowerCase().includes('tool') || e.message?.toLowerCase().includes('function')) {
                response = await openai.chat.completions.create({ 
                    model, 
                    messages: normalizedMsgs 
                });
            } else {
                throw new Error(`${providerName} Error: ${e.message || 'Unknown API failure'}`);
            }
        }

        const msg = response.choices[0].message;
        const cleanContent = (msg.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
        const toolCalls = msg.tool_calls?.length > 0 ? msg.tool_calls.map((tc: any) => ({
            id: tc.id,
            function: { 
                name: tc.function.name, 
                arguments: typeof tc.function.arguments === 'string' ? JSON.parse(tc.function.arguments) : tc.function.arguments 
            }
        })) : undefined;

        return { role: msg.role, content: cleanContent, ...(toolCalls ? { tool_calls: toolCalls } : {}) };

    } else if (provider === 'anthropic') {
        const anthropic = new Anthropic({ apiKey: apiKey! });
        const systemMessage = messages.find(m => m.role === 'system')?.content || '';
        const userMessages = normalizeMessagesForApi(messages.filter(m => m.role !== 'system')).map(m => {
            if (m.role === 'tool') {
                return { 
                    role: 'user', 
                    content: [{ type: 'tool_result', tool_use_id: m.tool_call_id, content: m.content }] 
                };
            }
            if (m.role === 'assistant' && m.tool_calls) {
                return { 
                    role: 'assistant', 
                    content: [
                        ...(m.content ? [{ type: 'text', text: m.content }] : []), 
                        ...m.tool_calls.map((tc: any) => ({ 
                            type: 'tool_use', 
                            id: tc.id, 
                            name: tc.function.name, 
                            input: tc.function.arguments 
                        }))
                    ] 
                };
            }
            return { role: m.role, content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) };
        });

        const anthropicTools = tools.map((t: any) => ({
            name: t.function.name, 
            description: t.function.description, 
            input_schema: cleanSchema(t.function.parameters || {}, t.function.parameters || {})
        }));

        const response = await anthropic.messages.create({ 
            model, 
            max_tokens: 4000, 
            system: systemMessage, 
            messages: userMessages as any, 
            tools: anthropicTools.length > 0 ? anthropicTools : undefined 
        });

        const contentBlock = response.content.find((c: any) => c.type === 'text');
        const toolBlocks = response.content.filter((c: any) => c.type === 'tool_use');

        return { 
            role: 'assistant', 
            content: contentBlock ? (contentBlock as any).text : '', 
            tool_calls: toolBlocks.length > 0 ? toolBlocks.map((tb: any) => ({ 
                id: tb.id, 
                function: { name: tb.name, arguments: tb.input } 
            })) : undefined 
        };
    }
    throw new Error(`Unsupported provider: ${provider}`);
};
