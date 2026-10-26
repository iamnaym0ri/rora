// parking2 §7 — verse audit event helper + reader.
//
// Writes to `verse_audit_events` (see migration 062). All writes are
// best-effort: an audit insert failure must never block the user-facing
// mutation that triggered it (moderation writes are a partial exception
// — caller may decide). When the table is missing (e.g. migration not
// yet applied), reads return an empty list flagged `available: false`
// and writes log-and-skip without throwing.

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205"]);

function isMissingTable(error) {
  if (!error) return false;
  const code = String(error.code || "").trim();
  if (MISSING_TABLE_CODES.has(code)) return true;
  const msg = String(error.message || "").toLowerCase();
  return msg.includes("verse_audit_events") && msg.includes("does not exist");
}

export async function recordVerseAuditEvent({
  verseId,
  actorUserId = null,
  eventType,
  entityType = null,
  entityId = null,
  summary,
  metadata = {},
}) {
  if (!verseId || !eventType || !summary) {
    logger.warn(
      { verseId, eventType, summaryPresent: !!summary },
      "recordVerseAuditEvent missing required fields — skipping",
    );
    return { recorded: false, available: true };
  }
  try {
    const row = {
      verse_id: Number(verseId),
      actor_user_id: actorUserId != null ? Number(actorUserId) : null,
      event_type: String(eventType),
      entity_type: entityType != null ? String(entityType) : null,
      entity_id: entityId != null ? String(entityId) : null,
      summary: String(summary).slice(0, 500),
      metadata: metadata && typeof metadata === "object" ? metadata : {},
    };
    const { data, error } = await supabase
      .from("verse_audit_events")
      .insert(row)
      .select("id")
      .maybeSingle();
    if (error) {
      if (isMissingTable(error)) {
        logger.warn(
          { verseId, eventType },
          "verse_audit_events table missing — skipping audit write",
        );
        return { recorded: false, available: false };
      }
      logger.error(
        { err: error, verseId, eventType },
        "recordVerseAuditEvent failed",
      );
      return { recorded: false, available: true };
    }
    return { recorded: true, available: true, id: data?.id || null };
  } catch (err) {
    logger.error({ err, verseId, eventType }, "recordVerseAuditEvent threw");
    return { recorded: false, available: true };
  }
}

export async function listVerseAuditEvents({
  verseId,
  eventType = null,
  // VERSE-B6S2 (R3): events about one member (`metadata.target_subaccount_id`).
  targetSubaccountId = null,
  limit = 50,
  beforeId = null,
}) {
  if (!verseId) {
    return { available: true, events: [], nextCursor: null };
  }
  const cappedLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  try {
    let query = supabase
      .from("verse_audit_events")
      .select("id, verse_id, actor_user_id, event_type, entity_type, entity_id, summary, created_at, metadata")
      .eq("verse_id", Number(verseId))
      .order("id", { ascending: false })
      .limit(cappedLimit);
    if (eventType) query = query.eq("event_type", String(eventType));
    if (targetSubaccountId != null) query = query.eq("metadata->>target_subaccount_id", String(targetSubaccountId));
    if (beforeId) query = query.lt("id", Number(beforeId));
    const { data, error } = await query;
    if (error) {
      if (isMissingTable(error)) {
        return { available: false, events: [], nextCursor: null };
      }
      logger.error({ err: error, verseId }, "listVerseAuditEvents failed");
      return { available: true, events: [], nextCursor: null, error: "read_failed" };
    }
    const rows = Array.isArray(data) ? data : [];
    const nextCursor = rows.length === cappedLimit ? rows[rows.length - 1]?.id || null : null;
    return { available: true, events: rows, nextCursor };
  } catch (err) {
    logger.error({ err, verseId }, "listVerseAuditEvents threw");
    return { available: true, events: [], nextCursor: null, error: "read_failed" };
  }
}
