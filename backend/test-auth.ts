import { generateAuthCode } from './src/services/mcp/auth.js';

async function testAuth() {
  try {
    console.log("Testing generateAuthCode...");
    const result = await generateAuthCode("test-user");
    console.log("Result:", result);
  } catch (error) {
    console.error("Auth Test Failed:", error);
  }
}

testAuth();
