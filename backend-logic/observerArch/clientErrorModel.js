// RORA CONTROL PLANE — Closure phase. FRONTEND ERROR EVIDENCE.
//
// Closes Phase 3's third declared-unimplemented source, `frontend.main:
// frontend.error_stream`. The frontend runs on Vercel, in a browser, in a
// process this backend cannot observe — so the only way to know it is failing
// is for it to say so.
//
// ═══════════════════════════════════════════════════════════════════════════
// §14's PROHIBITION IS THE DESIGN, NOT A CHECK
// ═══════════════════════════════════════════════════════════════════════════
//
// "Do not send private user content, tokens, cookies, credentials or Verse
// internals into operational telemetry."
//
// The way to honour that is not to validate a rich payload — it is to accept a
// payload with nowhere to put those things. This module takes four fields:
//
//     surface       a route pattern, with ids collapsed before storage
//     errorClass    an Error subclass name, letters and digits only
//     message       SANITIZED and truncated here, not by the caller
//     releaseId     a build identifier
//
// There is no `payload`, no `context`, no `props`, no `user`, no `stack`. A
// caller wanting to send a token would have to put it in `message`, which is
// scrubbed of anything token-shaped and cut to 200 characters before storage.
//
// ─── AND WHY IT IS AGGREGATED RATHER THAN AN EVENT LOG ──────────────────────
//
// A bad deploy produces one error per render per user. Storing events would
// turn a frontend bug into a database incident, which is a spectacular way for
// an observability feature to cause the outage it exists to report. So the
// store is keyed by (fingerprint, release, surface) and carries a count, a
// first-seen and a last-seen — which is also the shape an operator actually
// reads.

import crypto from "node:crypto";
import { supabase } from "../shared/db.js";
import { logger as defaultLogger } from "../shared/logger.js";

export const CLIENT_ERROR_TABLE = "platform_client_errors";

const MAX_MESSAGE = 200;
const RETENTION_DAYS = 30;

/** Route patterns only. A path with ids in it is collapsed before storage. */
export function normalizeSurface(value) {
  const raw = String(value || "").trim().slice(0, 120);
  if (!raw) return "unknown";
  const collapsed = raw
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, ":uuid")
    .replace(/\/\d+/g, "/:id")
    .replace(/[^A-Za-z0-9/:._-]/g, "")
    .slice(0, 120);
  return collapsed || "unknown";
}

/**
 * Scrub, then truncate. Order matters: truncating first could cut a token in
 * half and leave the half that still looks like a secret.
 */
export function sanitizeMessage(value) {
  return String(value || "")
    // Anything that looks like a JWT, key, bearer token or long opaque blob.
    .replace(/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}\b/g, "[redacted-jwt]")
    .replace(/\b(?:sk|pk|rk|key|token|secret|password|bearer)[-_ :=]+\S+/gi, "[redacted]")
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, "[redacted-opaque]")
    // Email addresses are user content.
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, "[redacted-email]")
    // Long quoted strings are where user content ends up inside a message.
    .replace(/"[^"]{24,}"/g, "\"[redacted-content]\"")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_MESSAGE);
}

export function normalizeErrorClass(value) {
  const raw = String(value || "Error").trim().replace(/[^A-Za-z0-9_]/g, "").slice(0, 60);
  return raw || "Error";
}

/**
 * The identity of an error, which deliberately does NOT include the message.
 *
 * Two renders of the same bug produce messages that differ by an id, a count or
 * a timestamp. Fingerprinting on class and surface groups them; fingerprinting
 * on the message would produce one row per occurrence and defeat the whole
 * aggregation.
 */
export function errorFingerprint({ surface, errorClass }) {
  return crypto.createHash("sha256")
    .update(`${normalizeSurface(surface)} ${normalizeErrorClass(errorClass)}`)
    .digest("hex").slice(0, 32);
}

export function createClientErrorModel({ db = supabase, logger = defaultLogger } = {}) {
  /**
   * Record one occurrence. Increments if the error is already known.
   *
   * Never throws: the caller is an intake route that answers 202 regardless,
   * because a browser cannot do anything useful with a telemetry failure and
   * should not be told about one.
   */
  async function record({ surface, errorClass, message, releaseId = null, now = new Date() }) {
    const row = {
      fingerprint: errorFingerprint({ surface, errorClass }),
      release_id: String(releaseId || "unknown").slice(0, 60),
      surface: normalizeSurface(surface),
      error_class: normalizeErrorClass(errorClass),
      message: sanitizeMessage(message) || "(no message)",
      last_seen_at: new Date(now).toISOString(),
      retain_until: new Date(new Date(now).getTime() + RETENTION_DAYS * 86_400_000).toISOString(),
    };
    const { data: existing, error: readError } = await db.from(CLIENT_ERROR_TABLE)
      .select("occurrences")
      .eq("fingerprint", row.fingerprint).eq("release_id", row.release_id).eq("surface", row.surface)
      .maybeSingle();
    if (readError) {
      logger.warn({ err: readError, context: "clientError" }, "client error read failed");
      return { ok: false };
    }
    const { error } = existing
      ? await db.from(CLIENT_ERROR_TABLE)
        .update({
          occurrences: Number(existing.occurrences || 0) + 1,
          last_seen_at: row.last_seen_at,
          message: row.message,
          retain_until: row.retain_until,
        })
        .eq("fingerprint", row.fingerprint).eq("release_id", row.release_id).eq("surface", row.surface)
      : await db.from(CLIENT_ERROR_TABLE).insert({ ...row, occurrences: 1, first_seen_at: row.last_seen_at });
    if (error) {
      logger.warn({ err: error, context: "clientError" }, "client error write failed");
      return { ok: false };
    }
    return { ok: true, fingerprint: row.fingerprint, surface: row.surface };
  }

  /** The collector's view: distinct errors and total occurrences in a window. */
  async function summary({ sinceMinutes = 60, limit = 50 } = {}) {
    const since = new Date(Date.now() - Math.max(1, sinceMinutes) * 60_000).toISOString();
    const { data, error } = await db.from(CLIENT_ERROR_TABLE)
      .select("fingerprint, release_id, surface, error_class, message, occurrences, first_seen_at, last_seen_at")
      .gte("last_seen_at", since)
      .order("last_seen_at", { ascending: false })
      .limit(Math.max(1, Math.min(200, limit)));
    if (error) {
      logger.warn({ err: error, context: "clientError" }, "client error summary failed");
      return { ok: false, distinct: 0, occurrences: 0, errors: [] };
    }
    const rows = data || [];
    return {
      ok: true,
      distinct: rows.length,
      occurrences: rows.reduce((total, row) => total + Number(row.occurrences || 0), 0),
      newestAt: rows[0]?.last_seen_at ?? null,
      errors: rows,
    };
  }

  async function pruneExpired({ now = new Date() } = {}) {
    const { error } = await db.from(CLIENT_ERROR_TABLE).delete().lt("retain_until", new Date(now).toISOString());
    if (error) logger.warn({ err: error, context: "clientError" }, "client error prune failed");
    return { ok: !error };
  }

  return Object.freeze({ record, summary, pruneExpired });
}

export const clientErrorModel = createClientErrorModel();
