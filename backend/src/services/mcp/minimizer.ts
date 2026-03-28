/**
 * MCP Data Minimizer Middleware
 * ─────────────────────────────────────────────────────────────────────────────
 * Strips non-essential fields from raw MCP tool responses BEFORE they enter
 * the LLM context window.
 *
 * Why this matters:
 *  - Raw Newton MCP payloads contain internal IDs, audit timestamps, Mongoose
 *    versioning fields (__v), computed hash fields, and deeply-nested metadata
 *    that the LLM never needs to answer a student's question.
 *  - For large collections (150+ assignments), dumping raw JSON wastes thousands
 *    of tokens on syntax overhead alone and can overflow local model contexts.
 *
 * Strategy:
 *  1. TOOL-SPECIFIC WHITELISTS: Each known Newton tool gets a curated list of
 *     the exact fields an LLM needs. Everything else is dropped.
 *  2. UNIVERSAL BLACKLIST FALLBACK: For unknown / future tools, we strip only
 *     well-known noise fields (IDs, timestamps, internal flags).
 *  3. SMART TRUNCATION: Collections are capped at a sensible per-tool limit
 *     so a "get_all_assignments" call doesn't explode the context.
 * ─────────────────────────────────────────────────────────────────────────────
 */

// ─── Universal noise keys ────────────────────────────────────────────────────
// These keys are stripped from EVERY object regardless of tool
const UNIVERSAL_NOISE_KEYS = new Set([
  '_id', 'id', '__v',
  'instructor_id', 'course_hash', 'user_id', 'student_id',
  'updatedAt', 'updated_at', 'deletedAt', 'deleted_at',
  'createdAt', 'created_at',
  'isDeleted', 'isActive',
  'organizationId', 'orgId',
  'metadata', '__typename',
]);

// ─── Per-tool whitelist registry ─────────────────────────────────────────────
// Keys NOT in this set are dropped wholesale for the given tool.
// null  → no whitelist, fall back to universal blacklist only
// Set   → keep ONLY these keys (plus any nested objects also processed)
const TOOL_WHITELISTS: Record<string, Set<string> | null> = {
  // ── Schedule / Calendar ────────────────────────────────────────────────────
  get_schedule: new Set([
    'date', 'day', 'sessions', 'title', 'subject', 'course',
    'startTime', 'endTime', 'start_time', 'end_time',
    'type', 'room', 'location', 'instructor', 'name',
  ]),
  get_calendar: new Set([
    'date', 'title', 'type', 'description', 'startDate', 'endDate',
    'start_date', 'end_date', 'isHoliday',
  ]),

  // ── Assignments ────────────────────────────────────────────────────────────
  get_assignments: new Set([
    'title', 'subject', 'course', 'dueDate', 'due_date',
    'status', 'submissionStatus', 'submission_status',
    'maxScore', 'max_score', 'obtainedScore', 'obtained_score',
    'description', 'link', 'url', 'type',
  ]),
  get_assignment_details: new Set([
    'title', 'subject', 'course', 'dueDate', 'due_date',
    'description', 'instructions', 'link', 'url',
    'status', 'submissionStatus', 'maxScore', 'obtainedScore',
    'rubric', 'attachments',
  ]),

  // ── Courses / Subjects ─────────────────────────────────────────────────────
  get_courses: new Set([
    'name', 'title', 'code', 'subject', 'instructor',
    'credits', 'semester', 'status', 'type',
    'hash', 'course_hash', 'subject_hash', // hashes ARE needed for chained calls
  ]),
  list_courses: new Set([
    'name', 'title', 'code', 'hash', 'course_hash', 'subject_hash',
    'credits', 'semester', 'instructor',
  ]),
  get_subject_progress: new Set([
    'subject', 'course', 'name', 'title',
    'totalTopics', 'completedTopics', 'total_topics', 'completed_topics',
    'progress', 'progressPercent', 'progress_percent',
    'grade', 'score',
  ]),

  // ── Question of the Day ────────────────────────────────────────────────────
  get_question_of_the_day: new Set([
    'question', 'title', 'topic', 'difficulty',
    'streak', 'bestStreak', 'best_streak',
    'link', 'url', 'hasAttempted', 'has_attempted',
  ]),

  // ── User profile ───────────────────────────────────────────────────────────
  get_me: new Set([
    'firstName', 'first_name', 'lastName', 'last_name',
    'email', 'rollNumber', 'roll_number',
    'batch', 'semester', 'program', 'branch',
  ]),

  // ── Grades / Marks ─────────────────────────────────────────────────────────
  get_grades: new Set([
    'subject', 'course', 'name', 'title',
    'grade', 'score', 'maxScore', 'max_score',
    'semester', 'credits',
  ]),
  get_marks: new Set([
    'subject', 'course', 'name', 'title',
    'marksObtained', 'marks_obtained', 'maxMarks', 'max_marks',
    'examType', 'exam_type', 'semester',
  ]),

  // ── Announcements / Notices ────────────────────────────────────────────────
  get_announcements: new Set([
    'title', 'content', 'message', 'body',
    'postedAt', 'posted_at', 'date',
    'author', 'subject', 'course', 'priority',
  ]),

  // ── Resources / Study material ─────────────────────────────────────────────
  get_resources: new Set([
    'title', 'name', 'type', 'link', 'url',
    'subject', 'course', 'topic', 'uploadedAt', 'uploaded_at',
  ]),
};

// ─── Per-tool max array length ────────────────────────────────────────────────
const TOOL_ARRAY_LIMITS: Record<string, number> = {
  get_assignments:   25,  // Show up to 25 assignments
  get_schedule:      14,  // ~2 weeks of schedule days
  get_calendar:      20,
  get_announcements: 10,
  get_resources:     15,
  get_courses:       30,
  list_courses:      30,
  get_grades:        30,
  get_marks:         30,
  get_subject_progress: 20,
  // default for anything not listed: see below
};
const DEFAULT_ARRAY_LIMIT = 20;

// ─── Core recursive minimizer ─────────────────────────────────────────────────

function minimizeObject(
  obj: any,
  whitelist: Set<string> | null,
  depth = 0,
): any {
  // Primitive passthrough
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== 'object') return obj;

  // Arrays: recurse but don't truncate here (caller handles truncation)
  if (Array.isArray(obj)) {
    return obj.map(item => minimizeObject(item, whitelist, depth));
  }

  const result: Record<string, any> = {};

  for (const [key, value] of Object.entries(obj)) {
    // Always drop universal noise
    if (UNIVERSAL_NOISE_KEYS.has(key)) continue;

    // If we have a whitelist, only keep whitelisted keys
    if (whitelist && !whitelist.has(key)) continue;

    // Recurse into nested objects (whitelist still applies)
    result[key] = minimizeObject(value, whitelist, depth + 1);
  }

  return result;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Minimize raw MCP tool output before inserting into the LLM context window.
 *
 * @param toolName   The MCP function name (e.g. "get_assignments")
 * @param rawContent The raw content array returned by client.callTool()
 * @returns          A compact string safe to push into LLM messages
 */
export function minimizeToolResult(toolName: string, rawContent: any): string {
  // Step 1: Parse the raw MCP content into a usable JS value
  let parsed: any;
  try {
    if (Array.isArray(rawContent)) {
      // MCP returns an array of content blocks; extract text payload
      const textBlock = rawContent.find((c: any) => c.text);
      const jsonStr = textBlock?.text ?? JSON.stringify(rawContent);
      parsed = JSON.parse(jsonStr);
    } else if (typeof rawContent === 'string') {
      parsed = JSON.parse(rawContent);
    } else {
      parsed = rawContent;
    }
  } catch {
    // If it's not JSON at all (e.g. a plain error string), return as-is
    if (typeof rawContent === 'string') return rawContent;
    return JSON.stringify(rawContent);
  }

  // Step 2: Unwrap common Newton envelope shapes
  //   { success: true, data: [...] }  →  use data
  //   { data: [...] }                 →  use data
  //   { result: [...] }               →  use result
  let payload = parsed;
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    payload = payload.data ?? payload.result ?? payload.items ?? payload;
  }

  // Step 3: Choose whitelist
  const whitelist = TOOL_WHITELISTS[toolName] ?? null;

  // Step 4: Minimize
  const arrayLimit = TOOL_ARRAY_LIMITS[toolName] ?? DEFAULT_ARRAY_LIMIT;

  let minimized: any;
  if (Array.isArray(payload)) {
    const truncated = payload.slice(0, arrayLimit);
    const wasClipped = payload.length > arrayLimit;
    minimized = truncated.map(item => minimizeObject(item, whitelist));
    if (wasClipped) {
      // Append a sentinel so the LLM knows there's more
      const hiddenCount = payload.length - arrayLimit;
      minimized.push({ _note: `...and ${hiddenCount} more items not shown to save context.` });
    }
  } else {
    minimized = minimizeObject(payload, whitelist);
  }

  const output = JSON.stringify(minimized);

  // Emit a compact diagnostic log (not pushed to LLM)
  const originalSize = JSON.stringify(parsed).length;
  const newSize = output.length;
  const reduction = Math.round((1 - newSize / originalSize) * 100);
  console.log(
    `   📦 [minimizer] ${toolName}: ${originalSize} → ${newSize} chars` +
    (reduction > 0 ? ` (${reduction}% reduction)` : ''),
  );

  return output;
}
