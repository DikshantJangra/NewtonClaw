import fs from 'fs';
import path from 'path';
import os from 'os';

export const createFakeHome = (prefix = 'newton-user-') => {
  // 1. Create a temporary folder acting as the user's entire "Home" drive
  const fakeHomePath = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  
  // 2. Create the specific folder the binary expects INSIDE the fake home
  const newtonMcpDir = path.join(fakeHomePath, '.newton-mcp');
  fs.mkdirSync(newtonMcpDir, { recursive: true });

  return { fakeHomePath, newtonMcpDir };
};

export const writeCredentialsToFakeHome = (newtonMcpDir: string, accessToken: string, expiresAt: number) => {
  const credPath = path.join(newtonMcpDir, 'credentials.json');
  fs.writeFileSync(credPath, JSON.stringify({
    access_token: accessToken,
    expires_at: expiresAt
  }));
};

export const cleanupFakeHome = (fakeHomePath: string) => {
  try {
    if (fs.existsSync(fakeHomePath)) {
      fs.rmSync(fakeHomePath, { recursive: true, force: true });
    }
  } catch (error) {
    console.error(`Failed to cleanup ${fakeHomePath}:`, error);
  }
};

export const readCredentialsFromFakeHome = (newtonMcpDir: string) => {
  const credPath = path.join(newtonMcpDir, 'credentials.json');
  if (fs.existsSync(credPath)) {
    return JSON.parse(fs.readFileSync(credPath, 'utf8'));
  }
  return null;
};
