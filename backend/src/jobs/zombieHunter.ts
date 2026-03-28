import os from 'os';
import fs from 'fs';
import path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export const runZombieHunter = async () => {
    if (process.env.DEBUG) console.log("🧟 Running Zombie Hunter job...");
    const tmpDir = os.tmpdir();
    
    // 1. Delete orphaned nclaw-* or newton-user-* directories
    try {
        const files = await fs.promises.readdir(tmpDir);
        for (const file of files) {
            if (file.startsWith('nclaw-') || file.startsWith('newton-user-')) {
                const fullPath = path.join(tmpDir, file);
                try {
                    await fs.promises.rm(fullPath, { recursive: true, force: true });
                    if (process.env.DEBUG) console.log(`🧹 Cleaned up orphaned temp dir: ${fullPath}`);
                } catch(e) {
                    console.error(`❌ Failed to clean ${fullPath}:`, e);
                }
            }
        }
    } catch (e) {
        console.error("❌ Error finding orphaned directories:", e);
    }

    // 2. Kill orphaned processes
    try {
        const { stdout } = await execAsync("ps -eo pid,command | grep 'npx.*@newtonschool/newton-mcp' | grep -v grep");
        const lines = stdout.trim().split('\n').filter(Boolean);
        let killedCount = 0;
        for (const line of lines) {
            const match = line.trim().match(/^(\d+)\s+/);
            if (match) {
                const pid = match[1];
                console.log(`🔫 Terminating zombie MCP process PID: ${pid}`);
                try {
                    process.kill(parseInt(pid, 10), 'SIGKILL');
                    killedCount++;
                } catch(e) {
                    console.error(`❌ Failed to kill process ${pid}:`, e);
                }
            }
        }
        if (killedCount === 0) {
            if (process.env.DEBUG) console.log("✅ No zombie processes found.");
        } else {
            if (process.env.DEBUG) console.log(`✅ Hunted down ${killedCount} zombie(s).`);
        }
    } catch (e: any) {
         // grep exits with 1 if no matches found
         if (e.code === 1) {
             if (process.env.DEBUG) console.log("✅ No zombie processes found.");
         } else {
             console.error("❌ Error finding zombie processes:", e);
         }
    }
};
