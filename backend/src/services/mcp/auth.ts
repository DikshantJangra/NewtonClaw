import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import path from 'path';
import { createFakeHome, cleanupFakeHome, readCredentialsFromFakeHome } from '../../utils/tempEnv.js';

interface PendingAuth {
  client: Client;
  fakeHomePath: string;
  newtonMcpDir: string;
}

const pendingAuths = new Map<string, PendingAuth>();

export const generateAuthCode = async (telegramId: string) => {
  const existing = pendingAuths.get(telegramId);
  if (existing) {
    try { await existing.client.close(); } catch (_) {}
    cleanupFakeHome(existing.fakeHomePath);
    pendingAuths.delete(telegramId);
  }

  const isDarwinArm64 = process.platform === 'darwin' && process.arch === 'arm64';
  
  if (!isDarwinArm64) {
    throw new Error(`Newton School authentication currently only supports Apple Silicon Mac (darwin/arm64). Your current platform is ${process.platform}/${process.arch}. Please login on a Mac and sync your account.`);
  }

  const { fakeHomePath, newtonMcpDir } = createFakeHome('newton-auth-');
  console.log(`-> [Auth] Created fake home at: ${fakeHomePath}`);

  const transport = new StdioClientTransport({
    command: 'npx',
    args: ['-y', '@newtonschool/newton-mcp@latest'],
    env: { ...process.env, HOME: fakeHomePath, USERPROFILE: fakeHomePath } as Record<string, string>
  });

  const client = new Client({ name: 'NewtonClaw-Auth', version: '1.0.0' });
  
  try {
    console.log("-> [Auth] Connecting to MCP server via npx...");
    await client.connect(transport);
    console.log("-> [Auth] Connected to MCP server.");

    console.log("-> [Auth] Calling list_courses to trigger auth...");
    const result = await client.callTool({ name: 'list_courses', arguments: {} });
    const content = result.content as Array<{ text: string }>;
    const errorText = content[0]?.text ?? '';
    console.log("-> [Auth] MCP Response length:", errorText.length);

    const codeMatch = errorText.match(/code:\s*([A-Z0-9-]+)/i)
      ?? errorText.match(/([A-Z0-9]{4}-[A-Z0-9]{4})/);

    if (!codeMatch) {
      console.error("-> [Auth] Code Match Failed. MCP Output:", errorText);
      await client.close();
      cleanupFakeHome(fakeHomePath);
      throw new Error(`Could not extract auth code. MCP said: ${errorText.slice(0, 200)}`);
    }

    console.log("-> [Auth] Successfully extracted code.");
    pendingAuths.set(telegramId, { client, fakeHomePath, newtonMcpDir });
    return { code: codeMatch[1], url: 'https://my.newtonschool.co/mcp/activate' };
  } catch (err) {
    console.error("-> [Auth] Error in generateAuthCode:", err);
    try { await client.close(); } catch (_) {}
    cleanupFakeHome(fakeHomePath);
    throw err;
  }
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
