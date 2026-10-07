// SCHEMA CAPABILITIES (media safety rollback behaviour, brief item 14)
// ============================================================================
// The media-admission release adds columns and tables (visible_at, the
// media_admission columns, media_admissions, the outbox, operation tombstones).
// Code that ships with it must keep text messaging working against a schema
// that does not have them — a rolled-back or not-yet-migrated database — and
// must fail CLOSED for media there: never publish first.
//
// One cached probe per (table, column). A probe that cannot reach the database
// is not an answer: it throws, and the caller treats the capability as unknown
// (media refused, reads retried).
import { supabase } from "./db.js";

const POSITIVE_TTL_MS = 5 * 60_000;
const NEGATIVE_TTL_MS = 30_000;
const cache = new Map();
const overrides = new Map();

/** PostgREST/Postgres answers that mean "that relation or column is not in this schema". */
export function isMissingSchemaObject(error) {
  const code = String(error?.code || "");
  const text = String(error?.message || "");
  return code === "42703" || code === "42P01" || code === "PGRST204" || code === "PGRST205" || code === "PGRST202"
    || /does not exist|could not find the .*(column|table|function)|schema cache/i.test(text);
}

async function probe(key, query, column = null) {
  if (overrides.has(key)) return overrides.get(key);
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.until > now) return hit.value;
  const { data, error } = await query();
  if (error && !isMissingSchemaObject(error)) throw error;
  // A returned row must actually carry the column (PostgREST always returns
  // selected columns; a stub or proxy that ignores the select does not).
  const row = Array.isArray(data) ? data[0] : data;
  const value = !error && !(column && row && typeof row === "object" && !Object.prototype.hasOwnProperty.call(row, column));
  cache.set(key, { value, until: now + (value ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS) });
  return value;
}

export function columnAvailable(table, column, { db = supabase } = {}) {
  return probe(`column:${table}.${column}`, () => db.from(table).select(column).limit(1), column);
}

export function tableAvailable(table, { db = supabase, column = "*" } = {}) {
  return probe(`table:${table}`, () => db.from(table).select(column).limit(1));
}

/** Like columnAvailable, but an unreachable database answers `fallback`. */
export async function columnAvailableOr(table, column, fallback, options) {
  try {
    return await columnAvailable(table, column, options);
  } catch {
    return fallback;
  }
}

/** Test seam: pin a capability (`null` clears every override and the cache). */
export function __setSchemaCapability(key, value) {
  if (key === null) { overrides.clear(); cache.clear(); return; }
  if (value === undefined) overrides.delete(key);
  else overrides.set(key, value);
}

export const CAPABILITY_KEYS = Object.freeze({
  mainVisibleAt: "column:main_messages.visible_at",
  dmVisibleAt: "column:dm_messages.visible_at",
  dmMediaAdmission: "column:dm_messages.media_admission",
  mediaAdmissions: "table:media_admissions",
  tombstones: "table:client_operation_tombstones",
});

/**
 * Optimistic form for hot read paths: assume the column exists unless a recent
 * answer said otherwise, run the query, and on a missing-column error remember
 * that and run it again without the column. No probe query is issued.
 * `build(column|null)` returns a PostgREST builder (or its `{data, error}`).
 */
export async function withOptionalColumn(table, column, build) {
  const key = `column:${table}.${column}`;
  const pinned = overrides.has(key) ? overrides.get(key) : null;
  const hit = cache.get(key);
  const assume = pinned ?? (hit && hit.until > Date.now() ? hit.value : true);
  if (!assume) return build(null);
  const result = await build(column);
  if (result?.error && isMissingSchemaObject(result.error) && pinned === null) {
    cache.set(key, { value: false, until: Date.now() + NEGATIVE_TTL_MS });
    return build(null);
  }
  return result;
}
