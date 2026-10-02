/**
 * Which notification protocol an installation receives.
 *
 * Two facts decide it, and both must hold for protocol 2:
 *
 *   1. The installation's latest registration advertised it
 *      (`capabilities.notifications >= 2`), stored in
 *      `push_installations.protocol`. Latest registration wins, so a build that
 *      stops advertising it drops back to 1 at its next registration.
 *   2. The account is in the server's activation cohort,
 *      `RORA_PUSH_V2_COHORT`: unset or empty is off, `all` is everyone, or a
 *      comma-separated list of account ids.
 *
 * Everything else receives protocol 1, byte for byte what it received before
 * this file existed. That includes every installation while the column is
 * missing: the code ships dormant ahead of the migration, so a missing column
 * is an expected state here, not an error.
 *
 * See docs/mobile/phase8b-notification-contract-v2.md §2–3.
 */
import crypto from "node:crypto";
import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";

export const PROTOCOL_V1 = 1;
export const PROTOCOL_V2 = 2;
/** The highest protocol this server speaks. A newer client is answered with this. */
export const SERVER_MAX_PROTOCOL = PROTOCOL_V2;
export const COHORT_ENV = "RORA_PUSH_V2_COHORT";

/** The cohort, parsed. Anything unparseable in the list is ignored, never widened. */
export function parseCohort(raw = process.env[COHORT_ENV]) {
  const text = String(raw ?? "").trim();
  if (!text) return { all: false, users: new Set() };
  if (text.toLowerCase() === "all") return { all: true, users: new Set() };
  const users = new Set(
    text.split(",").map((part) => part.trim()).filter((part) => /^\d{1,18}$/.test(part)).map(Number),
  );
  return { all: false, users };
}

export function cohortAllows(userId, raw = process.env[COHORT_ENV]) {
  const id = Number(userId);
  if (!Number.isSafeInteger(id) || id <= 0) return false;
  const cohort = parseCohort(raw);
  return cohort.all || cohort.users.has(id);
}

/** What a registration's `capabilities` asks for, capped at what this server speaks. */
export function requestedProtocol(capabilities) {
  const requested = Number(capabilities?.notifications);
  if (!Number.isInteger(requested) || requested < PROTOCOL_V2) return PROTOCOL_V1;
  return Math.min(requested, SERVER_MAX_PROTOCOL);
}

// ─── Keys ────────────────────────────────────────────────────────────────────
//
// Derived from SESSION_SECRET under labels of their own, the way the D3
// session-installation cookie is. Without it there is nothing to sign a
// credential or key a conversation with, so protocol 2 is simply unavailable.

export function derivedKey(label, secret = process.env.SESSION_SECRET) {
  const material = String(secret || "").trim();
  return material ? crypto.createHmac("sha256", material).update(label).digest() : null;
}

export function protocolKeysAvailable(secret = process.env.SESSION_SECRET) {
  return Boolean(String(secret || "").trim());
}

// ─── The column ──────────────────────────────────────────────────────────────

/** Postgres `undefined_column`, or PostgREST's schema-cache miss on a write. */
export function isProtocolColumnMissing(error) {
  const code = String(error?.code || "").toUpperCase();
  const message = String(error?.message || "").toLowerCase();
  return code === "42703" || code === "PGRST204" ||
    (message.includes("protocol") && (message.includes("does not exist") || message.includes("could not find")));
}

// A missing column is remembered briefly, so a dormant deployment does not send
// a failing query on every registration, and is looked for again soon enough
// that applying the migration needs no restart.
const COLUMN_RECHECK_MS = 60_000;
let columnMissingUntil = 0;

function noteColumnMissing(now = Date.now()) {
  if (columnMissingUntil <= now) {
    logger.debug({ context: "push.protocol" }, "push_installations.protocol is not present; every installation is protocol 1");
  }
  columnMissingUntil = now + COLUMN_RECHECK_MS;
}

export function resetProtocolColumnState() {
  columnMissingUntil = 0;
}

/**
 * The protocol an installation's latest registration stored: 1 or 2.
 *
 * 1 while the column is missing. Any other failure is thrown: the dispatcher
 * retries rather than guess, because guessing wrong splits one conversation
 * into two notifications on the phone.
 */
export async function readStoredProtocol(installationId, db = supabase, now = Date.now()) {
  if (columnMissingUntil > now) return PROTOCOL_V1;
  const { data, error } = await db
    .from("push_installations").select("protocol")
    .eq("installation_id", installationId).maybeSingle();
  if (error) {
    if (isProtocolColumnMissing(error)) { noteColumnMissing(now); return PROTOCOL_V1; }
    throw error;
  }
  return Number(data?.protocol) === PROTOCOL_V2 ? PROTOCOL_V2 : PROTOCOL_V1;
}

/**
 * Store what the latest registration advertised.
 *
 * Writes only when the value changes (`neq`), so an ordinary launch adds no
 * row write, and never touches the attachment revision: advertising a
 * capability is not a new binding.
 *
 * Returns `{ stored, protocol }`: `stored: false` with protocol 1 means the
 * column is missing, so the installation stays protocol 1 for now.
 */
export async function writeStoredProtocol({ installationId, userId, protocol }, db = supabase, now = Date.now()) {
  const value = protocol === PROTOCOL_V2 ? PROTOCOL_V2 : PROTOCOL_V1;
  if (columnMissingUntil > now) return { stored: false, protocol: PROTOCOL_V1 };
  const { error } = await db
    .from("push_installations").update({ protocol: value })
    .eq("installation_id", installationId).eq("user_id", userId).neq("protocol", value);
  if (error) {
    if (isProtocolColumnMissing(error)) { noteColumnMissing(now); return { stored: false, protocol: PROTOCOL_V1 }; }
    throw error;
  }
  return { stored: true, protocol: value };
}

/**
 * The protocol a send to this installation uses right now.
 *
 * The cohort is checked first, so with activation off (the default) this costs
 * no query at all.
 */
export async function effectiveProtocol(installation, { db = supabase, cohort = process.env[COHORT_ENV], now = Date.now() } = {}) {
  if (!installation?.user_id || !cohortAllows(installation.user_id, cohort) || !protocolKeysAvailable()) return PROTOCOL_V1;
  return readStoredProtocol(installation.installation_id, db, now);
}
