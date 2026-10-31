// CS-2 / 16-6b (PS-AGE-API-907): a person reported from inside a call (migration PLATFORM_SWEEP 17). The report is
// the ordinary POST /rora/main/moderation/report; the client may add the call's session id, and the database attaches
// the call's details ONLY when its own rows prove the reporter's account and the reported person were both in that
// call (record_report_call_context_v1). The report never depends on it: it is filed first, and a context that
// can't be attached or proven changes nothing about the report. Moderators see the details beside the report
// (reportContext.describeReportContexts → context.call).
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

/** What the reporter's client is told (never why a context wasn't attached, never a row). */
export const CALL_CONTEXT_ANSWER = Object.freeze({ ATTACHED: "attached", NOT_ATTACHED: "not_attached", UNAVAILABLE: "unavailable" });
const ATTACHED = new Set(["attached", "already_attached"]);
const NOT_ATTACHED = new Set(["report_unknown", "unsupported_subject", "session_unknown", "not_in_call"]);

export function callSessionIdOf(value) {
  const text = String(value ?? "").trim();
  return /^[1-9][0-9]{0,17}$/.test(text) && Number.isSafeInteger(Number(text)) ? Number(text) : null;
}

/** Attach the call's details to a report just filed. Never throws. */
export async function attachReportCallContext({ reportId, callSessionId }, { db = supabase, log = logger } = {}) {
  const session = callSessionIdOf(callSessionId);
  if (!reportId || !session) return CALL_CONTEXT_ANSWER.NOT_ATTACHED;
  try {
    const { data, error } = await db.rpc("record_report_call_context_v1", { p_report: String(reportId), p_session: session });
    if (error) throw error;
    const outcome = typeof data === "string" ? data : data?.record_report_call_context_v1;
    if (ATTACHED.has(outcome)) return CALL_CONTEXT_ANSWER.ATTACHED;
    if (NOT_ATTACHED.has(outcome)) {
      log.info({ context: "moderation.report.callContext", outcome }, "Report filed without call details");
      return CALL_CONTEXT_ANSWER.NOT_ATTACHED;
    }
    throw Object.assign(new Error("unexpected call context outcome"), { code: "call_context_unexpected" });
  } catch (err) {
    log.warn({ code: err?.code, context: "moderation.report.callContext" }, "Call details could not be attached; the report stands");
    return CALL_CONTEXT_ANSWER.UNAVAILABLE;
  }
}

const projectCall = (row) => ({
  sessionId: String(row.call_session_id), scope: row.scope, verseKey: row.verse_key ?? null, threadId: row.thread_id ?? null, mode: row.mode ?? null,
  startedAt: row.session_started_at, endedAt: row.session_ended_at ?? null,
  reporterJoinedAt: row.reporter_joined_at, reporterLeftAt: row.reporter_left_at ?? null,
  subjectJoinedAt: row.subject_joined_at, subjectLeftAt: row.subject_left_at ?? null,
  participantCount: Number(row.participant_count), recordedAt: row.recorded_at,
});

/** The attached call details for these reports: Map report id → details (missing = none attached). Throws on failure. */
export async function readReportCallContexts(reportIds, { db = supabase } = {}) {
  const ids = [...new Set((reportIds || []).map(String).filter(Boolean))];
  const out = new Map();
  if (!ids.length) return out;
  const { data, error } = await db.from("content_report_call_contexts")
    .select("report_id, call_session_id, scope, verse_key, thread_id, mode, session_started_at, session_ended_at, reporter_joined_at, reporter_left_at, subject_joined_at, subject_left_at, participant_count, recorded_at")
    .in("report_id", ids);
  if (error) throw error;
  for (const row of data || []) out.set(String(row.report_id), projectCall(row));
  return out;
}
