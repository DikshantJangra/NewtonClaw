import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { createFakeHome, writeCredentialsToFakeHome, cleanupFakeHome } from '../../utils/tempEnv.js';

interface PoolEntry {
  client: Client;
  transport: StdioClientTransport;
  fakeHomePath: string;
  timeout: NodeJS.Timeout;
}

export class McpPool {
  private static instance: McpPool;
  private pool: Map<string, PoolEntry> = new Map();
  private readonly IDLE_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes

  private constructor() {}

  public static getInstance(): McpPool {
    if (!McpPool.instance) {
      McpPool.instance = new McpPool();
    }
    return McpPool.instance;
  }

  public async getClientForUser(user: any): Promise<Client> {
    const userId = user.telegramId.toString();

    // 1. If we already have an active client for this user, reuse it!
    if (this.pool.has(userId)) {
      const entry = this.pool.get(userId)!;
      // Reset the idle timeout
      clearTimeout(entry.timeout);
      entry.timeout = this.createTimeout(userId, entry);
      return entry.client;
    }

    // 2. Otherwise, we need to spawn a new one (Boot time penalty)
    if (!user.accessToken) throw new Error("User has no access token.");

    const isDarwinArm64 = process.platform === 'darwin' && process.arch === 'arm64';
    if (!isDarwinArm64) {
      throw new Error(`Newton School features currently only support Apple Silicon Mac (darwin/arm64). Your platform is ${process.platform}/${process.arch}. Please run the bot on a Mac or contact support.`);
    }

    const { fakeHomePath, newtonMcpDir } = createFakeHome(`nclaw-${userId}-`);
    writeCredentialsToFakeHome(newtonMcpDir, user.accessToken, user.expiresAt);

    // Spawn the MCP with the hijacked HOME variable
    const transport = new StdioClientTransport({
      command: "npx",
      args: ["-y", "@newtonschool/newton-mcp@latest"],
      env: {
        ...process.env,
        HOME: fakeHomePath,        // Trick Mac/Linux
        USERPROFILE: fakeHomePath  // Trick Windows
      }
    });

    const client = new Client({ name: `NewtonClaw-${userId}`, version: "1.0.0" }, {
      capabilities: {}
    });

    await client.connect(transport);

    const entry: PoolEntry = {
      client,
      transport,
      fakeHomePath,
      timeout: null as any // Set below
    };

    entry.timeout = this.createTimeout(userId, entry);
    // Add to pool
    this.pool.set(userId, entry);

    return client;
  }

  private createTimeout(userId: string, entry: PoolEntry): NodeJS.Timeout {
    return setTimeout(() => {
      console.log(`⏱️ Connection idle timeout reached for user ${userId}. Cleaning up...`);
      this.cleanupUser(userId);
    }, this.IDLE_TIMEOUT_MS);
  }

  public async cleanupUser(userId: string) {
    if (!this.pool.has(userId)) return;

    const entry = this.pool.get(userId)!;
    this.pool.delete(userId);

    clearTimeout(entry.timeout);

    try {
      await entry.transport.close();
    } catch (e) {
      // Ignore close errors
    }
    
    cleanupFakeHome(entry.fakeHomePath);
  }

  public async shutdownAll() {
    console.log("🛑 Shutting down McpPool and closing all active connections...");
    const userIds = Array.from(this.pool.keys());
    for (const userId of userIds) {
      await this.cleanupUser(userId);
    }
  }
}
