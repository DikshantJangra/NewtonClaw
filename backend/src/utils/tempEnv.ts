import fs from 'fs';
import path from 'path';
import os from 'os';

export const createTempDir = (prefix = 'newton-mcp-') => {
  const tempHome = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const credsDir = path.join(tempHome, '.newton-mcp');
  fs.mkdirSync(credsDir, { recursive: true });
  return { tempHome, credsDir };
};

export const cleanupTempDir = (tempHome: string) => {
  try {
    if (fs.existsSync(tempHome)) {
      fs.rmSync(tempHome, { recursive: true, force: true });
    }
  } catch (error) {
    console.error(`Failed to cleanup ${tempHome}:`, error);
  }
};

export const readCredentials = () => {
  // The newton-mcp binary always writes to ~/.newton-mcp regardless of NEWTON_MCP_HOME
  const credPath = path.join(os.homedir(), '.newton-mcp', 'credentials.json');
  if (fs.existsSync(credPath)) {
    return JSON.parse(fs.readFileSync(credPath, 'utf8'));
  }
  return null;
};
