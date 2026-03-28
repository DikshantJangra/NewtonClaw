export const getHintForTool = (toolName: string): string => {
  const hints: Record<string, string> = {
    get_assignments: `Advanced Filter Usage for get_assignments:
- By default, it returns all assignments without filters.
- To filter by date range, pass \`start_timestamp\` and/or \`end_timestamp\` (in milliseconds, e.g. 1774000000000). Use the current time to calculate these if the user asks for "last week" or "next 3 days".
- Use \`limit\` to restrict the number of returned items (e.g. limit: 10).
- If filtering for a specific subject, provide its \`subject_hash\`.
- \`include_contests\` (boolean) to include or exclude contests.`,
    get_schedule: `Advanced Filter Usage for get_schedule:
- You can filter by \`start_date\` and \`end_date\` (e.g., timestamps in ms).`,
  };

  return hints[toolName] || `No advanced hints available for ${toolName}. Use the base parameters provided in the tool schema.`;
};
