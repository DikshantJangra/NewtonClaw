import ollama from 'ollama';
import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import chalk from 'chalk';
import { CliConfig } from './onboarding.js';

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
 * Builds a structured text block describing available tools for non-native models.
 */
export const buildToolsBlock = (tools: any[]): string => {
    if (!tools || tools.length === 0) return '';

    const toolDefs = tools.map(t => ({
        name: t.function.name,
        description: t.function.description,
        args: t.function.parameters?.properties
            ? Object.entries(t.function.parameters.properties).map(([k, v]: any) => `${k} (${v.type || 'string'})`)
            : []
    }));

    const nameList = toolDefs.map(t => `"${t.name}"`).join(', ');

    return `
[TOOL CALLING PROTOCOL — READ CAREFULLY]
You MUST only use these EXACT tool names (no others exist): ${nameList}

To call a tool, output ONLY a raw JSON array — nothing before or after it:
[{"name": "EXACT_TOOL_NAME", "arguments": {"arg1": "value"}}]

Tool Definitions:
${toolDefs.map(t => `- ${t.name}: ${t.description}${t.args.length ? ' | args: ' + t.args.join(', ') : ''}`).join('\n')}

Example: to list courses → [{"name":"get_courses","arguments":{}}]

CRITICAL: If you invent a tool name that is not in the list above, you will get an error. Use ONLY the exact names listed.
`.trim();
}

/**
 * Extracts tool calls from content strings.
 */
export const extractToolCallsFromContent = (content: string): any[] | null => {
    if (!content) return null;
    let str = content.trim();
    const fenceMatch = str.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fenceMatch) str = fenceMatch[1].trim();

    const arrayPatterns = [
        /\[\s*\{[\s\S]*?"name"\s*:[\s\S]*?"arguments"\s*:[\s\S]*?\}\s*\]/,
        /\[\s*\{[\s\S]*?"name"\s*:[\s\S]*?\}\s*\]/
    ];

    for (const pattern of arrayPatterns) {
        const match = str.match(pattern);
        if (match) {
            try {
                const parsed = JSON.parse(match[0]);
                if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].name) return parsed;
            } catch (e) { /* continue */ }
        }
    }

    const objPattern = /\{[\s\S]*?"name"\s*:\s*"([^"]+)"[\s\S]*?"arguments"\s*:[\s\S]*?\}/;
    const objMatch = str.match(objPattern);
    if (objMatch) {
        try {
            const parsed = JSON.parse(objMatch[0]);
            if (parsed.name) return [parsed];
        } catch (e) { /* ignore */ }
    }
    return null;
}

/**
 * Aggressively cleans and simplifies JSON Schema for strict LLM providers.
 */
export const cleanSchema = (schema: any, root: any): any => {
    if (!schema || typeof schema !== 'object') return schema;
    
    // Handle $ref
    if (schema.$ref && typeof schema.$ref === 'string') {
        const parts = schema.$ref.split('/');
        if (parts[0] === '#' && (parts[1] === '$defs' || parts[1] === 'definitions')) {
            const def = root[parts[1]]?.[parts[2]];
            if (def) return cleanSchema(def, root);
        }
        return {};
    }

    if (schema.type === 'null') return {};

    const cleaned: any = {};
    if (schema.const !== undefined) {
        cleaned.enum = [schema.const];
        cleaned.type = typeof schema.const;
    }

    const allowedKeys = ['type', 'properties', 'required', 'items', 'enum', 'description'];
    for (const key of allowedKeys) {
        if (schema[key] !== undefined) {
            if (key === 'properties') {
                const props = Object.fromEntries(
                    Object.entries(schema.properties)
                        .map(([k, v]) => [k, cleanSchema(v, root)])
                        .filter(([, v]) => Object.keys(v).length > 0)
                );
                if (Object.keys(props).length > 0) cleaned.properties = props;
            } else if (key === 'type') {
                if (Array.isArray(schema.type)) {
                    cleaned.type = schema.type.find((t: any) => t !== 'null') || schema.type[0];
                } else {
                    cleaned.type = schema.type;
                }
            } else if (key === 'items') {
                cleaned.items = cleanSchema(schema.items, root);
            } else if (key === 'required' && Array.isArray(schema.required)) {
                cleaned.required = schema.required;
            } else {
                cleaned[key] = schema[key];
            }
        }
    }

    // Unwrap combiners
    const combiners = ['anyOf', 'oneOf', 'allOf'] as const;
    for (const c of combiners) {
        if (schema[c]) {
            const items = (schema[c] as any[]).map(v => cleanSchema(v, root)).filter(v => Object.keys(v).length > 0);
            if (items.length > 0) {
                Object.assign(cleaned, items[0]);
                break;
            }
        }
    }

    // Strict requirement: object types MUST have a properties field
    if (cleaned.type === 'object' && !cleaned.properties) cleaned.properties = {};

    // Filter required
    if (cleaned.required && cleaned.properties) {
        cleaned.required = cleaned.required.filter((k: string) => cleaned.properties[k]);
        if (cleaned.required.length === 0) delete cleaned.required;
    }

    return cleaned;
};

/**
 * Normalizes messages for OpenAI-compatible and Anthropic APIs.
 */
export const normalizeMessagesForApi = (msgs: any[]): any[] => msgs.map(m => {
    if (m.role === 'assistant') {
        const hasToolCalls = m.tool_calls && m.tool_calls.length > 0;
        let cleanContent = m.content ? m.content.replace(/<think>[\s\S]*?<\/think>/g, '').trim() : null;
        if (!cleanContent || cleanContent === '') cleanContent = null;
        
        return {
            role: 'assistant',
            content: cleanContent,
            ...(hasToolCalls ? {
                tool_calls: m.tool_calls.map((tc: any) => ({
                    id: tc.id,
                    type: 'function',
                    function: {
                        name: tc.function.name,
                        arguments: typeof tc.function.arguments === 'string'
                            ? tc.function.arguments
                            : JSON.stringify(tc.function.arguments)
                    }
                }))
            } : {})
        };
    }
    if (m.role === 'tool') {
        return {
            role: 'tool',
            content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content),
            tool_call_id: m.tool_call_id
        };
    }
    return m;
});

export const askBrain = async (
    messages: any[],
    tools: any[],
    config: CliConfig,
    supportsNativeTools: boolean = true
) => {
    if (config.provider === 'ollama') {
        let response: any;
        if (supportsNativeTools) {
            try {
                response = await ollama.chat({ model: config.model, messages, tools: tools.length > 0 ? tools : undefined });
            } catch (e: any) {
                if (e.message.includes('tool')) response = await ollama.chat({ model: config.model, messages });
                else throw e;
            }
            if (response.message.tool_calls && response.message.tool_calls.length > 0) {
                response.message.tool_calls = response.message.tool_calls.map((tc: any) => ({
                    ...tc, id: tc.id || `call_${tc.function.name}_${Date.now()}`
                }));
                return response.message;
            }
        } else {
            const augmentedMessages = [...messages];
            const toolsBlock = tools.length > 0 ? buildToolsBlock(tools) : '';
            const lastUserIdx = augmentedMessages.map(m => m.role).lastIndexOf('user');
            if (lastUserIdx !== -1 && toolsBlock) {
                augmentedMessages[lastUserIdx] = { ...augmentedMessages[lastUserIdx], content: augmentedMessages[lastUserIdx].content + '\n\n' + toolsBlock };
            }
            response = await ollama.chat({ model: config.model, messages: augmentedMessages });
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

    } else if (config.provider === 'openai' || config.provider === 'groq' || config.provider === 'openrouter' || config.provider === 'nvidia') {
        let baseURL = undefined;
        const defaultHeaders: Record<string, string> = {};
        if (config.provider === 'groq') baseURL = 'https://api.groq.com/openai/v1';
        else if (config.provider === 'openrouter') {
            baseURL = 'https://openrouter.ai/api/v1';
            defaultHeaders['HTTP-Referer'] = 'https://github.com/newtonclaw';
            defaultHeaders['X-Title'] = 'NewtonClaw CLI';
        }
        else if (config.provider === 'nvidia') baseURL = 'https://integrate.api.nvidia.com/v1';

        const openai = new OpenAI({ apiKey: config.apiKey, baseURL, defaultHeaders });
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
            response = await openai.chat.completions.create({ model: config.model, messages: normalizedMsgs, tools: cleanedTools.length > 0 ? cleanedTools : undefined });
        } catch (e: any) {
            console.error(chalk.red(`\n[!] ${config.provider} Rejection: ${e.message}`));
            const rawBody = e.response?.data || e.body || e;
            console.error(chalk.yellow(`    Error Payload: ${JSON.stringify(rawBody, null, 2)}`));
            
            // Debug dump
            const fs = await import('fs');
            fs.writeFileSync('/tmp/nvidia_debug.json', JSON.stringify({ error: e.message, msgs: normalizedMsgs, tools: cleanedTools, rawBody }, null, 2));

            if (e.message?.toLowerCase().includes('tool') || e.message?.toLowerCase().includes('function')) {
                response = await openai.chat.completions.create({ model: config.model, messages: normalizedMsgs });
            } else throw e;
        }

        const msg = response.choices[0].message;
        const cleanContent = (msg.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
        const toolCalls = msg.tool_calls?.length > 0 ? msg.tool_calls.map((tc: any) => ({
            id: tc.id,
            function: { name: tc.function.name, arguments: typeof tc.function.arguments === 'string' ? JSON.parse(tc.function.arguments) : tc.function.arguments }
        })) : undefined;

        return { role: msg.role, content: cleanContent, ...(toolCalls ? { tool_calls: toolCalls } : {}) };

    } else if (config.provider === 'anthropic') {
        const anthropic = new Anthropic({ apiKey: config.apiKey });
        const systemMessage = messages.find(m => m.role === 'system')?.content || '';
        const userMessages = normalizeMessagesForApi(messages.filter(m => m.role !== 'system')).map(m => {
            if (m.role === 'tool') return { role: 'user', content: [{ type: 'tool_result', tool_use_id: m.tool_call_id, content: m.content }] };
            if (m.role === 'assistant' && m.tool_calls) {
                return { role: 'assistant', content: [...(m.content ? [{ type: 'text', text: m.content }] : []), ...m.tool_calls.map((tc: any) => ({ type: 'tool_use', id: tc.id, name: tc.function.name, input: tc.function.arguments }))] };
            }
            return { role: m.role, content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) };
        });
        const anthropicTools = tools.map((t: any) => ({
            name: t.function.name, description: t.function.description, input_schema: cleanSchema(t.function.parameters || {}, t.function.parameters || {})
        }));

        const response = await anthropic.messages.create({ model: config.model, max_tokens: 4000, system: systemMessage, messages: userMessages as any, tools: anthropicTools.length > 0 ? anthropicTools : undefined });
        const contentBlock = response.content.find((c: any) => c.type === 'text');
        const toolBlocks = response.content.filter((c: any) => c.type === 'tool_use');

        return { role: 'assistant', content: contentBlock ? (contentBlock as any).text : '', tool_calls: toolBlocks.length > 0 ? toolBlocks.map((tb: any) => ({ id: tb.id, function: { name: tb.name, arguments: tb.input } })) : undefined };
    }
    throw new Error('Unsupported provider configured.');
};
