// SELF-VERSE REBUILD — PHASE 11A Task 2
// Owner: self-verse-only (control-plane authoring engine)
// Policy: Durable owner-side audit log for verse owner actions.
//   This is the OWNER counterpart to `privilegeAuditService.js` (admin
//   audit). Backed by the `verse_owner_audit_events` table from migration
//   062.
//
//   Public surface:
//     recordOwnerAuditEvent({ verseId, actorUserId, ... })
//        → fire-and-forget Promise. Logs but never throws on failure.
//        → returns the inserted row on success or null on failure.
//     listOwnerAuditEvents({ verseId, limit, offset })
//        → returns { available, entries, ... } shaped for the owner
//          control-room overview. On read failure returns
//          `{ available: false, reason }` (HONEST UNAVAILABLE STATE).
//
//   Sanitation:
//     `sanitizeStateSnapshot` strips obviously-secret keys and clamps
//     extreme payload sizes so we don't accidentally store API keys or
//     megabyte-sized config blobs in the audit row.

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

const TABLE = "verse_owner_audit_events";

// Stable action-type tokens. Callers should use these constants instead
// of free-form strings so the action_type column stays a finite enum.
export const OWNER_AUDIT_ACTIONS = Object.freeze({
  CONFIG_PATCHED:        "owner.config.patched",
  GOVERNANCE_CHANGED:    "owner.governance.changed",
  BEHAVIOR_CHANGED:      "owner.behavior.changed",
  SUPPORT_TOGGLE:        "owner.support.toggled",
  SLUG_CHANGED:          "owner.slug.changed",
  VISIBILITY_CHANGED:    "owner.visibility.changed",
  RUNTIME_CHANGED:       "owner.runtime.changed",
  CAPABILITY_CHANGED:    "owner.capability.changed",
  MEMBER_JOINED:         "owner.member.joined",
  MEMBER_LEFT:           "owner.member.left",
  // Translation Layer V2 / workstream A — Verse lifecycle. `verse_events` is
  // written only from inside the Config Core apply RPCs (there is no JS-side
  // writer for it), so the owner audit log is the supported durable record for
  // a lifecycle transition. DISCARDED is platform-initiated, not owner-initiated,
  // and is recorded with the owner as actor only when a reroll caused it.
  LIFECYCLE_ARCHIVED:    "owner.lifecycle.archived",
  LIFECYCLE_RESTORED:    "owner.lifecycle.restored",
  LIFECYCLE_DISCARDED:   "owner.lifecycle.discarded",
  // Release 2.2.19e (owner brief B3): a discarded Verse's address was freed (migration 57, release_verse_address_v1).
  LIFECYCLE_ADDRESS_RELEASED: "owner.lifecycle.address_released",
});

const MAX_FIELD_BYTES = 64 * 1024;          // 64KB per before/after JSON
const MAX_SUMMARY_LEN = 1000;
const SECRET_KEY_PATTERNS = [
  /token/i,
  /secret/i,
  /password/i,
  /api[_-]?key/i,
  /authorization/i,
  /bearer/i,
];

function isSecretKey(key) {
  if (typeof key !== "string") return false;
  return SECRET_KEY_PATTERNS.some((rx) => rx.test(key));
}

// Walks an object/array and replaces values under any obviously-secret
// key with a redaction marker. Mutates a deep clone, never the original.
function sanitizeStateSnapshot(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (depth > 6) return "[depth-limit]";
  if (Array.isArray(value)) {
    return value.slice(0, 200).map((v) => sanitizeStateSnapshot(v, depth + 1));
  }
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (isSecretKey(k)) {
        out[k] = "[redacted]";
        continue;
      }
      out[k] = sanitizeStateSnapshot(v, depth + 1);
    }
    return out;
  }
  if (typeof value === "string" && value.length > 4096) {
    return `${value.slice(0, 4096)}…[truncated]`;
  }
  return value;
}

function clampJsonField(value) {
  const sanitized = sanitizeStateSnapshot(value);
  if (sanitized === null || sanitized === undefined) return null;
  try {
    const serialized = JSON.stringify(sanitized);
    if (typeof serialized !== "string") return null;
    if (serialized.length > MAX_FIELD_BYTES) {
      return { __truncated: true, reason: "exceeded_max_bytes", bytes: serialized.length };
    }
    return sanitized;
  } catch {
    return { __truncated: true, reason: "serialize_failed" };
  }
}

function clampSummary(summary) {
  if (typeof summary !== "string") return null;
  const trimmed = summary.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, MAX_SUMMARY_LEN);
}

/**
 * Record one owner-side audit event. Fire-and-forget safe — never throws.
 *
 * @param {Object} params
 * @param {number|string} params.verseId         numeric verse id (required)
 * @param {number|string|null} [params.actorUserId]   acting owner user id
 * @param {number|string|null} [params.actorSubaccountId]
 * @param {string} params.actionType             one of OWNER_AUDIT_ACTIONS
 * @param {string|null} [params.targetType]
 * @param {string|null} [params.targetId]
 * @param {string|null} [params.summary]
 * @param {Object|null} [params.beforeState]
 * @param {Object|null} [params.afterState]
 * @param {Object|null} [params.impact]
 * @param {Object} [params.metadata]
 * @param {string|null} [params.traceId]
 * @param {"error"|"ignore"} [params.duplicate] "ignore": a unique-index duplicate (23505) is an existing entry
 * @returns {Promise<Object|null>} inserted row or null on failure
 */
export async function recordOwnerAuditEvent({
  verseId,
  actorUserId = null,
  actorSubaccountId = null,
  actionType,
  targetType = null,
  targetId = null,
  summary = null,
  beforeState = null,
  afterState = null,
  impact = null,
  metadata = {},
  traceId = null,
  // PS-FUNC-API-767 (migration 46): "ignore" when a once-only index guards this entry. A duplicate (23505) then
  // means the entry already exists: null, and nothing is logged as an error.
  duplicate = "error",
} = {}) {
  try {
    const numericVerseId = Number(verseId);
    if (!Number.isFinite(numericVerseId) || numericVerseId <= 0) {
      logger.error(
        { verseId, actionType, context: "ownerAudit.record" },
        "Refusing to record owner audit event without numeric verseId"
      );
      return null;
    }
    if (typeof actionType !== "string" || !actionType) {
      logger.error(
        { verseId, context: "ownerAudit.record" },
        "Refusing to record owner audit event without actionType"
      );
      return null;
    }

    const row = {
      verse_id:           numericVerseId,
      actor_user_id:      actorUserId !== null && actorUserId !== undefined ? Number(actorUserId) : null,
      actor_subaccount_id:
        actorSubaccountId !== null && actorSubaccountId !== undefined ? Number(actorSubaccountId) : null,
      action_type:        actionType,
      target_type:        typeof targetType === "string" ? targetType : null,
      target_id:          targetId !== null && targetId !== undefined ? String(targetId) : null,
      summary:            clampSummary(summary),
      before_state:       clampJsonField(beforeState),
      after_state:        clampJsonField(afterState),
      impact:             clampJsonField(impact),
      metadata:           clampJsonField(metadata) || {},
      trace_id:           typeof traceId === "string" ? traceId : null,
    };

    // Coerce NaN actor_user_id back to null (Number(null) === 0, but
    // Number(undefined) === NaN). We want NULL on the wire when no actor.
    if (!Number.isFinite(row.actor_user_id) || row.actor_user_id <= 0) row.actor_user_id = null;
    if (!Number.isFinite(row.actor_subaccount_id) || row.actor_subaccount_id <= 0) row.actor_subaccount_id = null;

    const { data, error } = await supabase
      .from(TABLE)
      .insert(row)
      .select()
      .single();

    if (error) {
      if (duplicate === "ignore" && error.code === "23505") return null;
      logger.error({ err: error, context: "ownerAudit.record" }, "Failed to record owner audit event");
      return null;
    }
    return data || null;
  } catch (err) {
    logger.error({ err, context: "ownerAudit.record" }, "Unexpected error recording owner audit event");
    return null;
  }
}

// PS-FUNC-WEB-487 (android #2216): a keyset cursor over (created_at, id), newest first, so entries written while the
// owner pages are never repeated or skipped (rows written in one transaction share created_at). Opaque: base64url of
// {v:1,t,i}, the last listed entry's instant and id. Offset paging stays for existing callers, now with the id
// tie-break so a page boundary inside one instant is stable.
const AUDIT_TIME = /^\d{4}-\d{2}-\d{2}[T ][\d:.]+([Zz]|[+-]\d{2}(:?\d{2})?)?$/;
const encodeOwnerAuditCursor = (row) => Buffer.from(JSON.stringify({ v: 1, t: String(row.created_at), i: String(row.id) }), "utf8").toString("base64url");

/** The cursor's position, or null when it is not one this reader issued. */
export function decodeOwnerAuditCursor(cursor) {
  let c = null;
  try { c = JSON.parse(Buffer.from(String(cursor), "base64url").toString("utf8")); } catch { c = null; }
  if (!c || c.v !== 1 || !AUDIT_TIME.test(String(c.t ?? "")) || !/^[1-9][0-9]{0,18}$/.test(String(c.i ?? ""))) return null;
  return { t: String(c.t), i: String(c.i) };
}

const AUDIT_COLUMNS = "id, verse_id, actor_user_id, actor_subaccount_id, action_type, target_type, target_id, summary, before_state, after_state, impact, metadata, trace_id, created_at";

/**
 * List recent owner audit events for a verse. Shaped for the owner
 * control-room overview: returns `{ available, entries, ... }`. On read
 * failure returns `{ available: false, reason }` rather than empty
 * entries, so the UI does not lie.
 *
 * `actionTypes` (optional) lists only those action types. `cursor` (optional,
 * from a previous `nextCursor`) pages on the keyset instead of `offset`.
 */
export async function listOwnerAuditEvents({ verseId, limit = 25, offset = 0, cursor = null, actionTypes = null } = {}) {
  const numericVerseId = Number(verseId);
  if (!Number.isFinite(numericVerseId) || numericVerseId <= 0) {
    return { available: false, reason: "invalid verseId", entries: [], limit: 0, offset: 0 };
  }
  const safeLimit  = Math.min(Math.max(Number(limit) || 25, 1), 200);
  const safeOffset = Math.max(Number(offset) || 0, 0);
  const types = Array.isArray(actionTypes) && actionTypes.length ? actionTypes.map(String) : null;
  let at = cursor ? decodeOwnerAuditCursor(cursor) : null;
  if (cursor && !at) return { available: false, reason: "invalid cursor", entries: [], limit: safeLimit, offset: 0 };

  try {
    const base = () => {
      const q = supabase.from(TABLE).select(AUDIT_COLUMNS).eq("verse_id", numericVerseId);
      return types ? q.in("action_type", types) : q;
    };
    const read = async (query) => { const { data, error } = await query; if (error) throw error; return Array.isArray(data) ? data : []; };
    if (!cursor) {
      const rows = await read(base().order("created_at", { ascending: false }).order("id", { ascending: false })
        .range(safeOffset, safeOffset + safeLimit));
      const page = rows.slice(0, safeLimit);
      return {
        available: true,
        entries: page.map(rowToEntry),
        limit:   safeLimit,
        offset:  safeOffset,
        count:   page.length,
        nextCursor: rows.length > safeLimit ? encodeOwnerAuditCursor(page[page.length - 1]) : null,
      };
    }
    // Up to n entries strictly after `at` in (created_at desc, id desc): the rest of its instant, then older instants.
    const after = async (n) => {
      const ties = await read(base().eq("created_at", at.t).lt("id", at.i).order("id", { ascending: false }).limit(n));
      if (ties.length) return ties;
      return read(base().lt("created_at", at.t).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(n));
    };
    const page = [];
    while (page.length < safeLimit) {
      const got = await after(safeLimit - page.length);
      if (!got.length) break;
      page.push(...got);
      const last = got[got.length - 1];
      at = { t: String(last.created_at), i: String(last.id) };
    }
    const more = page.length === safeLimit && (await after(1)).length > 0;
    return {
      available: true,
      entries: page.map(rowToEntry),
      limit:   safeLimit,
      offset:  0,
      count:   page.length,
      nextCursor: more ? encodeOwnerAuditCursor(page[page.length - 1]) : null,
    };
  } catch (err) {
    logger.error({ err, verseId: numericVerseId, context: "ownerAudit.list" }, "Failed to list owner audit events");
    return {
      available: false,
      reason:    `Owner audit read failed: ${err?.message || "unknown"}`,
      entries:   [],
      limit:     safeLimit,
      offset:    safeOffset,
    };
  }
}

// VERSE-B6S2 (LG-ALL-LOG-01/02, CP-06): the owner's log mixes what people did
// with what Rora did on its own. These action types are Rora's own bookkeeping
// (a starter set seeded at creation, a recipe instance created or migrated, a
// drift reading); their `actor_user_id` is whoever happened to trigger the
// write (often the owner opening a page), not someone who acted. The Activity
// page lists `authored` entries; `system` ones belong in a technical view.
// iMac SR-D55-03: `resource.resource_created` is bookkeeping too (brief CP-06
// names it with drift and seeding: it is also written by pack imports and
// creation visuals, and the person-made change is the item itself, which the
// Resources page shows). And an entry with no actor is never "authored".
export const SYSTEM_OWNER_AUDIT_ACTIONS = Object.freeze([
  "owner.recipe.drift.detected",
  "owner.recipe.starter.seeded",
  "owner.recipe.instance.created",
  "owner.recipe.instance.migrated",
  "resource.resource_created",
  // Release 2.2.19e: freeing a discarded Verse's address is Rora's own bookkeeping, never something a person did.
  "owner.lifecycle.address_released",
]);

/** The structured Activity fields of one entry (additive). Exported for tests. */
export function projectAuditActivity(row) {
  const actorUserId = row?.actor_user_id != null ? Number(row.actor_user_id) : null;
  const system = actorUserId == null || SYSTEM_OWNER_AUDIT_ACTIONS.includes(String(row?.action_type || ""));
  return {
    kind: system ? "system" : "authored",
    action: String(row?.action_type || ""),
    actor: system || actorUserId == null
      ? { kind: "system" }
      : { kind: "person", userId: actorUserId, subaccountId: row?.actor_subaccount_id != null ? Number(row.actor_subaccount_id) : null },
    target: { type: row?.target_type || null, id: row?.target_id != null ? String(row.target_id) : null },
    at: row?.created_at || null,
  };
}

function rowToEntry(row) {
  if (!row || typeof row !== "object") return null;
  return {
    activity:          projectAuditActivity(row),
    id:                String(row.id),
    verseId:           Number(row.verse_id),
    actorUserId:       row.actor_user_id !== null ? Number(row.actor_user_id) : null,
    actorSubaccountId: row.actor_subaccount_id !== null ? Number(row.actor_subaccount_id) : null,
    actionType:        row.action_type,
    targetType:        row.target_type || null,
    targetId:          row.target_id || null,
    summary:           row.summary || null,
    beforeState:       row.before_state ?? null,
    afterState:        row.after_state ?? null,
    impact:            row.impact ?? null,
    metadata:          row.metadata ?? {},
    traceId:           row.trace_id || null,
    createdAt:         row.created_at,
  };
}
