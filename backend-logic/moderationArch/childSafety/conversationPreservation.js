// CS-3 (PS-SAFE-API-908; migration PLATFORM_SWEEP 18): a child-safety report or a known-content match in a
// conversation preserves the related DM conversation window, in the database, atomically with the report or the
// match record (two triggers). A trigger never blocks its event: a preservation that fails there is recorded and
// retried here, by the essential known-content recovery job. This module reads no conversation, text or id: the
// retry answers counts only, and nothing it logs names a person, a report or a message.
import { supabaseAdmin } from "../../shared/supabaseAdmin.js";
import { logger } from "../../shared/logger.js";

/** A preservation still failing after this many attempts makes the job fail, so the operator is alerted. */
export const STUCK_AFTER_ATTEMPTS = 3;
const MISSING = new Set(["PGRST202", "42883"]);

export async function retryConversationPreservations({ db = supabaseAdmin, log = logger, limit = 20 } = {}) {
  const { data, error } = await db.rpc("retry_child_safety_conversation_preservations_v1", { p_limit: limit });
  if (error) {
    // Before migration 18 is applied there is nothing to retry (no trigger records anything).
    if (MISSING.has(String(error.code))) return { applied: false };
    throw Object.assign(new Error("Conversation preservation retry unavailable"), { code: "child_safety_preservation_retry_unavailable" });
  }
  const row = Array.isArray(data) ? data[0] : data;
  const stuck = Number(row?.stuck || 0);
  if (stuck > 0) {
    log.error({ context: "childSafety.conversationPreservation", stuck }, "A child-safety conversation preservation keeps failing; it needs a person");
    throw Object.assign(new Error("Child-safety conversation preservation keeps failing"), { code: "child_safety_preservation_stuck" });
  }
  return { applied: true };
}
