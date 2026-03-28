import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

let mcpClient: Client | null = null;

export const getLocalMcpClient = async (): Promise<Client> => {
  if (mcpClient) return mcpClient;

  const transport = new StdioClientTransport({
    command: "npx",
    args: ["-y", "@newtonschool/newton-mcp@latest"]
  });

  mcpClient = new Client(
    { name: "NewtonClaw-CLI", version: "1.0.0" },
    { capabilities: {} }
  );
  
  await mcpClient.connect(transport);
  return mcpClient;
};
