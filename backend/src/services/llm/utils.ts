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
