// SELF-VERSE REBUILD — PHASE 11A Task 1 (durable upgrade of 10B-A3 Task 5)
// Owner: self-verse-only (control-plane authoring engine)
// Policy: Durable admin overlay store for the Rora support catalog.
//   The catalog (`roraSupportCatalog.js`) is the static contract; this
//   module holds the runtime *admin policy* layer that admins mutate
//   through the privilege portal at `/admin/support-services`.
//
//   Storage is the `rora_support_service_policies` Supabase table
//   (migration 061). Reads always go to the table; writes upsert into
//   the table and return before/after for the privilege-portal audit
//   trail. Missing rows fall back to the catalog default through
//   `normalizeAdminSupportPolicy(...)`.
//
//   An in-memory cache (`_CACHE`) is kept ONLY as an emergency fallback
//   when a Supabase read fails — the catalog defaults still apply when
//   the cache is empty, so a cold node with a degraded DB returns honest
//   defaults rather than fabricated state.
//
//   All public functions are async. Callers must await:
//     loadSupportPolicy()           → Promise<normalized overlay>
//     getSupportServicePolicy(id)   → Promise<entry|null>
//     setSupportServicePolicy(...)  → Promise<{ ok, before, after }>

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { listSupportServices, normalizeAdminSupportPolicy } from "./roraSupportCatalog.js";

const TABLE = "rora_support_service_policies";

// Emergency fallback only — populated on every successful read; consulted
// only when the Supabase read fails. NOT the source of truth.
const _CACHE = new Map();
let _cacheWarmedOnce = false;
let _lastReadStatus = {
  available: false,
  source: "not_read",
  reason: "Support policy store has not been read in this process yet.",
  cacheWarmed: false,
};

function isoNow() {
  return new Date().toISOString();
}

function clampNote(note) {
  if (typeof note !== "string") return null;
  const trimmed = note.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, 500);
}

function rowToEntry(row) {
  if (!row || typeof row !== "object") return null;
  return {
    platformEnabled: typeof row.platform_enabled === "boolean" ? row.platform_enabled : null,
    note:            clampNote(row.note),
    updatedAt:       row.updated_at || null,
    updatedBy:       typeof row.updated_by === "string" ? row.updated_by : null,
  };
}

async function readAllRows() {
  const { data, error } = await supabase
    .from(TABLE)
    .select("service_id, platform_enabled, note, updated_at, updated_by");
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

async function readRow(serviceId) {
  const { data, error } = await supabase
    .from(TABLE)
    .select("service_id, platform_enabled, note, updated_at, updated_by")
    .eq("service_id", serviceId)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

// Returns the canonical admin overlay map: every catalog id is keyed,
// missing entries fall back to the catalog default through normalization.
// Reads from the durable table on every call. On read failure, falls back
// to the in-memory emergency cache, then to catalog defaults.
export async function loadSupportPolicy() {
  let raw = {};
  try {
    const rows = await readAllRows();
    _CACHE.clear();
    for (const row of rows) {
      const entry = rowToEntry(row);
      if (entry && row?.service_id) {
        raw[row.service_id] = entry;
        _CACHE.set(row.service_id, entry);
      }
    }
    _cacheWarmedOnce = true;
    _lastReadStatus = {
      available: true,
      source: "durable_store",
      reason: null,
      cacheWarmed: _cacheWarmedOnce,
    };
  } catch (err) {
    logger.error(
      { err, context: "supportPolicyStore.loadSupportPolicy" },
      "Durable support policy read failed — falling back to emergency in-memory cache"
    );
    raw = {};
    for (const [id, entry] of _CACHE.entries()) {
      raw[id] = entry;
    }
    _lastReadStatus = {
      available: false,
      source: _CACHE.size > 0 ? "emergency_cache" : "catalog_defaults",
      reason: err?.message || "Durable support policy read failed.",
      cacheWarmed: _cacheWarmedOnce,
    };
  }
  return normalizeAdminSupportPolicy(raw);
}

export async function getSupportServicePolicy(serviceId) {
  if (typeof serviceId !== "string" || !serviceId) return null;
  // Resolve through the normalizer so absent rows return the catalog
  // default rather than null (matches the previous semantics: callers
  // always get a populated entry for a known catalog id).
  const policy = await loadSupportPolicy();
  return policy[serviceId] || null;
}

// PHASE 10B-A3 Task 5 / PHASE 11A Task 1 — admin mutation surface.
// Validates the patch against the catalog (refuses unknown ids) and
// upserts into the durable table. The privilege-portal route audits the
// call via privilege_audit_log; this function does not reach into audit
// itself. Returns { ok, before, after } so the router can record the
// transition.
export async function setSupportServicePolicy(serviceId, patch, actor = null) {
  const services = listSupportServices();
  const def = services.find((s) => s.id === serviceId);
  if (!def) {
    return { ok: false, errorCode: "support.service.unknown", message: `Unknown support service '${serviceId}'.` };
  }
  if (!patch || typeof patch !== "object") {
    return { ok: false, errorCode: "support.policy.invalid_patch", message: "Patch must be an object." };
  }

  // Read the current row so we can return an honest before-state and so
  // partial patches preserve untouched fields.
  let existing = null;
  try {
    existing = await readRow(serviceId);
  } catch (err) {
    logger.error(
      { err, serviceId, context: "supportPolicyStore.setSupportServicePolicy.read" },
      "Durable support policy read-before-write failed"
    );
    return {
      ok: false,
      errorCode: "support.policy.read_failed",
      message: "Could not read current policy from durable store.",
    };
  }
  const before = rowToEntry(existing);

  const builtIsActive = def.implementationStatus === "active" || def.implementationStatus === "partial";
  const nextEntry = {
    platformEnabled:
      typeof patch.platformEnabled === "boolean"
        ? patch.platformEnabled
        : (typeof before?.platformEnabled === "boolean" ? before.platformEnabled : builtIsActive),
    note: patch.note !== undefined ? clampNote(patch.note) : (before?.note ?? null),
    updatedAt: isoNow(),
    updatedBy: typeof actor === "string" && actor ? actor : (actor?.id ? String(actor.id) : null),
  };

  const upsertRow = {
    service_id:       serviceId,
    platform_enabled: nextEntry.platformEnabled,
    note:             nextEntry.note,
    policy:           {},
    updated_at:       nextEntry.updatedAt,
    updated_by:       nextEntry.updatedBy,
  };

  const { data, error } = await supabase
    .from(TABLE)
    .upsert(upsertRow, { onConflict: "service_id" })
    .select("service_id, platform_enabled, note, updated_at, updated_by")
    .single();

  if (error) {
    logger.error(
      { err: error, serviceId, context: "supportPolicyStore.setSupportServicePolicy.write" },
      "Durable support policy write failed"
    );
    return {
      ok: false,
      errorCode: "support.policy.write_failed",
      message: "Could not persist policy to durable store.",
    };
  }

  const after = rowToEntry(data) || nextEntry;
  // Refresh the emergency cache so a subsequent read failure still
  // serves the most recent successful write.
  _CACHE.set(serviceId, after);
  _cacheWarmedOnce = true;
  _lastReadStatus = {
    available: true,
    source: "durable_store",
    reason: null,
    cacheWarmed: _cacheWarmedOnce,
  };

  return { ok: true, before, after };
}

// Test hook: reset the in-memory emergency cache. Does NOT clear the
// durable table; callers that want to reset the table should do so
// explicitly via supabase. Not exposed through any router.
export function _resetSupportPolicyStoreForTests() {
  _CACHE.clear();
  _cacheWarmedOnce = false;
  _lastReadStatus = {
    available: false,
    source: "not_read",
    reason: "Support policy store has not been read in this process yet.",
    cacheWarmed: false,
  };
}

// Diagnostic: returns true once the cache has been populated by at least
// one successful durable read. Useful for probes that want to confirm
// the durable path is reachable before asserting outcomes.
export function _supportPolicyCacheWarmedForTests() {
  return _cacheWarmedOnce;
}

export function getSupportPolicyStoreStatus() {
  return { ..._lastReadStatus, cacheSize: _CACHE.size };
}
