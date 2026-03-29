import { getLocalUser } from './src/config/store.js';
import { fetchTop20 } from './src/core/mcp-runner.js';

async function test() {
  const user = getLocalUser();
  if (!user.accessToken) {
    console.log("No access token. Launch CLI and login first.");
    return;
  }
  const top20 = await fetchTop20(user);
  console.log("TOP 20 ENTRIES:");
  console.log(JSON.stringify(top20.slice(0, 2), null, 2));

  const hash = user.course_hash || '8adqgomb044s';
  console.log(`\nFETCHING MY STATS FOR: ${hash}...`);
  const { executeMcpTool } = await import('./src/core/mcp-runner.js');
  const response = await executeMcpTool(user, 'get_course_overview', { course_hash: hash });
  console.log("MY STATS RESPONSE:");
  console.log(JSON.stringify(response, null, 2));
}

test().catch(console.error);
