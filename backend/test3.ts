import { executeMcpTool } from './src/core/mcp-runner.js';
import { getLocalUser } from './src/config/store.js';

async function run() {
  const user = getLocalUser();
  try {
     const getMe = await executeMcpTool(user, 'get_me', {});
     console.log('Username from get_me:', getMe);
  } catch(e) {
     console.error('Error with get_me', e);
  }
}
run();
