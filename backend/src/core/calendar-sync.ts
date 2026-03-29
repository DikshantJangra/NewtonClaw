import { getLocalUser } from '../config/store.js';
import { executeMcpTool } from './mcp-runner.js';
import { upsertEvent, base32Id } from '../interfaces/google-calendar.js';

export const performSync = async (): Promise<{ synced: number, errors: number, skipped: number }> => {
  const user = getLocalUser();
  if (!user.googleAuth || !user.googleAuth.refresh_token) {
    throw new Error('User is not authenticated with Google Calendar.');
  }

  // 1. Fetch from MCP
  const mcpResponse = await executeMcpTool(user, 'get_calendar', {});
  let eventsData: any;
  try {
    // Attempt to parse the MCP response based on standard Model Context Protocol formats
    if (typeof mcpResponse === 'string') {
      eventsData = JSON.parse(mcpResponse);
    } else if (Array.isArray(mcpResponse) && mcpResponse.length > 0 && mcpResponse[0].text) {
      eventsData = JSON.parse(mcpResponse[0].text);
    } else {
      eventsData = mcpResponse;
    }
  } catch (error) {
    throw new Error('Failed to parse MCP calendar data.');
  }

  const eventsList = Array.isArray(eventsData) ? eventsData : (eventsData.events || []);

  let synced = 0;
  let errors = 0;
  let skipped = 0;

  for (const event of eventsList) {
    if (event.type !== 'lecture_slot') {
      skipped++;
      continue;
    }

    try {
      const gcalId = base32Id(event.hash);

      const eventDetails = {
        summary: `🎓 ${event.subject_name}`,
        description: `Lecture Type: ${event.type}\nHash: ${event.hash}\n\nSynced by NewtonClaw.`,
        start: {
          dateTime: new Date(event.start_timestamp).toISOString() // Assuming timestamp is provided as a number or valid ISO string
        },
        end: {
          dateTime: new Date(event.end_timestamp).toISOString()
        }
      };

      await upsertEvent(user.googleAuth.calendar_id || 'primary', gcalId, eventDetails);
      synced++;
    } catch (err: any) {
      console.error(`Error syncing event ${event.hash}:`, err.message);
      errors++;
    }
  }

  return { synced, errors, skipped };
};
