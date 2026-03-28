import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { createFakeHome, cleanupFakeHome, readCredentialsFromFakeHome } from '../../utils/tempEnv.js';

interface PendingAuth {
  client: Client;
  fakeHomePath: string;
  newtonMcpDir: string;
}

const pendingAuths = new Map<string, PendingAuth>();

export const PLATFORM_UNSUPPORTED = process.platform !== 'darwin' || process.arch !== 'arm64';

export const generateAuthCode = async (telegramId: string) => {
  if (PLATFORM_UNSUPPORTED) {
    throw new Error('PLATFORM_UNSUPPORTED');
  }
  const existing = pendingAuths.get(telegramId);
  if (existing) {
    try { await existing.client.close(); } catch (_) {}
    cleanupFakeHome(existing.fakeHomePath);
    pendingAuths.delete(telegramId);
  }

  const { fakeHomePath, newtonMcpDir } = createFakeHome('newton-auth-');

  const transport = new StdioClientTransport({
    command: 'npx',
    args: ['-y', '@newtonschool/newton-mcp@latest'],
    env: { ...process.env, HOME: fakeHomePath, USERPROFILE: fakeHomePath } as Record<string, string>
  });

  const client = new Client({ name: 'NewtonClaw-Auth', version: '1.0.0' });
  await client.connect(transport);

  const result = await client.callTool({ name: 'list_courses', arguments: {} });
  const content = result.content as Array<{ text: string }>;
  const errorText = content[0]?.text ?? '';

  const codeMatch = errorText.match(/code:\s*([A-Z0-9-]+)/i)
    ?? errorText.match(/([A-Z0-9]{4}-[A-Z0-9]{4})/);

  if (!codeMatch) {
    await client.close();
    cleanupFakeHome(fakeHomePath);
    throw new Error(`Could not extract auth code. MCP said: ${errorText.slice(0, 200)}`);
  }

  pendingAuths.set(telegramId, { client, fakeHomePath, newtonMcpDir });
  return { code: codeMatch[1], url: 'https://my.newtonschool.co/mcp/activate' };
};

export const verifyAuthAndGetTokens = async (telegramId: string): Promise<Record<string, unknown> | null> => {
  const pending = pendingAuths.get(telegramId);
  if (!pending) return null;

  const { client, fakeHomePath, newtonMcpDir } = pending;
  const deadline = Date.now() + 90_000;

  try {
    while (Date.now() < deadline) {
      const result = await client.callTool({ name: 'list_courses', arguments: {} });
      const text = (result.content as Array<{ text: string }>)[0]?.text ?? '';

      if (!result.isError) {
        return readCredentialsFromFakeHome(newtonMcpDir);
      }

      if (text.includes('not yet') || text.includes('Authentication in progress')) {
        await new Promise(res => setTimeout(res, 3000));
        continue;
      }

      break;
    }
  } finally {
    try { await client.close(); } catch (_) {}
    cleanupFakeHome(fakeHomePath);
    pendingAuths.delete(telegramId);
  }

  return null;
};
