/**
 * The installation registry.
 *
 * ─── HOW A TOKEN IS STORED ─────────────────────────────────────────────────
 *
 * Sealed with `encryptField` under its own purpose and bound to the row's own
 * installation id as additional authenticated data, so a ciphertext copied
 * into another row will not open. Found by `lookupHash` — plain
 * domain-separated SHA-256, which is what `protectedData.js` prescribes for a
 * high-entropy identifier and what `verse_outreach_drafts` already does with
 * its preview token. A keyed index would add a key whose loss would orphan
 * every registration, for no gain against a value nobody can guess.
 *
 * The plaintext token is returned by exactly one function, `readToken`, which
 * the sender calls. Nothing else in Rora ever sees it.
 *
 * ─── WHY EVERY WRITE IS CONDITIONAL ────────────────────────────────────────
 *
 * PostgREST cannot express `revision = revision + 1`, and a read-then-write
 * would let two racing requests both think they won. Every mutation here is
 * therefore `... .eq("attachment_revision", expected)` and reports whether it
 * actually matched a row. A caller holding a stale revision writes nothing —
 * which is precisely the defence against a late callback from account A
 * landing on account B's binding.
 */
import { randomUUID } from "node:crypto";
import { supabase } from "../shared/db.js";
import { decryptField, encryptField, lookupHash } from "../shared/protectedData.js";
import { logger } from "../shared/logger.js";
import { ATTACHMENT_TTL_DAYS } from "./pushContract.js";

const TOKEN_PURPOSE = "push-device-token";
const TOKEN_LOOKUP_LABEL = "push_device_token";

/** Columns a caller may see. `token_sealed` is deliberately absent. */
const SAFE_COLUMNS = [
  "id", "installation_id", "platform", "provider", "app_namespace", "environment",
  "token_hash", "token_updated_at", "user_id", "attachment_revision", "attached_at",
  "detached_at", "detached_reason", "notifications_enabled", "expires_at",
  "last_seen_at", "failure_count", "disabled_at", "disabled_reason", "created_at",
].join(", ");

export function hashToken(token) {
  return lookupHash(token, TOKEN_LOOKUP_LABEL);
}

export function sealToken({ installationId, token }) {
  return encryptField({ purpose: TOKEN_PURPOSE, context: String(installationId), plaintext: token });
}

export function attachmentExpiry(from = Date.now()) {
  return new Date(from + ATTACHMENT_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Has the migration been applied?
 *
 * A missing table must make push honestly unavailable, never a 500 on a
 * settings read and never a retry storm in the worker. The two codes are
 * Postgres `undefined_table` and PostgREST's own "unknown relation".
 */
export function isPushStoreMissing(error) {
  const code = String(error?.code || "").toUpperCase();
  const message = String(error?.message || "").toLowerCase();
  return code === "42P01" || code === "PGRST205" ||
    (message.includes("push_installations") && message.includes("does not exist"));
}

export async function findByInstallationId(installationId, db = supabase) {
  const { data, error } = await withSessionRefColumn((columns) => db
    .from("push_installations").select(columns)
    .eq("installation_id", installationId).maybeSingle());
  if (error) throw error;
  return data || null;
}

export async function findLiveByTokenHash({ provider, appNamespace, environment, tokenHash }, db = supabase) {
  const { data, error } = await withSessionRefColumn((columns) => db
    .from("push_installations").select(columns)
    .eq("provider", provider).eq("app_namespace", appNamespace)
    .eq("environment", environment).eq("token_hash", tokenHash)
    .is("disabled_at", null).maybeSingle());
  if (error) throw error;
  return data || null;
}

/**
 * Mint a new installation, already attached to the account that asked.
 *
 * The id is generated HERE, not accepted from the client. A client that could
 * name its own installation id could name someone else's and take it over.
 */
export async function createAttachedInstallation({
  platform, provider, appNamespace, environment, token, userId, sessionRef = null,
}, db = supabase) {
  const installationId = randomUUID();
  const now = new Date().toISOString();
  const { data, error } = await withSessionRef({
    installation_id: installationId,
    platform, provider,
    app_namespace: appNamespace,
    environment,
    token_hash: hashToken(token),
    token_sealed: sealToken({ installationId, token }),
    token_updated_at: now,
    user_id: userId,
    attached_at: now,
    attachment_revision: 1,
    expires_at: attachmentExpiry(),
    last_seen_at: now,
  }, sessionRef, (row) => db.from("push_installations").insert(row).select(SAFE_COLUMNS).single());
  if (error) throw error;
  return data;
}

/**
 * Point an existing installation at an account.
 *
 * Bumps the revision whether or not the account changed, because a re-attach
 * is a new binding: anything issued under the old revision — a queued
 * delivery, an in-flight detach, a provider answer about the old token — must
 * stop applying.
 */
export async function attachAccount({ installation, userId, token = null, sessionRef = null }, db = supabase) {
  const now = new Date().toISOString();
  const patch = {
    user_id: userId,
    attached_at: now,
    detached_at: null,
    detached_reason: null,
    attachment_revision: Number(installation.attachment_revision) + 1,
    expires_at: attachmentExpiry(),
    last_seen_at: now,
    // A fresh attachment is a fresh start for a device the provider may have
    // been rejecting under a previous binding.
    failure_count: 0,
    disabled_at: null,
    disabled_reason: null,
  };
  if (token) {
    patch.token_hash = hashToken(token);
    patch.token_sealed = sealToken({ installationId: installation.installation_id, token });
    patch.token_updated_at = now;
  }

  const { data, error } = await withSessionRef(patch, sessionRef, (values) => db
    .from("push_installations").update(values)
    .eq("installation_id", installation.installation_id)
    .eq("attachment_revision", installation.attachment_revision)
    .select(SAFE_COLUMNS).maybeSingle());
  if (error) throw error;
  return data || null;
}

/**
 * Replace the provider token under an unchanged binding.
 *
 * A new token is NOT a new device and NOT a new user: the registration
 * callback fires again on reinstall, on OS restore and on ordinary rotation.
 * The revision is untouched, so queued work for this installation survives.
 */
export async function replaceToken({ installation, token, sessionRef = null }, db = supabase) {
  const now = new Date().toISOString();
  const { data, error } = await withSessionRef({
    token_hash: hashToken(token),
    token_sealed: sealToken({ installationId: installation.installation_id, token }),
    token_updated_at: now,
    last_seen_at: now,
    failure_count: 0,
    disabled_at: null,
    disabled_reason: null,
  }, sessionRef, (values) => db
    .from("push_installations").update(values)
    .eq("installation_id", installation.installation_id)
    .eq("attachment_revision", installation.attachment_revision)
    .select(SAFE_COLUMNS).maybeSingle());
  if (error) throw error;
  return data || null;
}

/**
 * Detach, conditional on the revision the caller was issued.
 *
 * This is what makes a replayed detach harmless. A phone that went offline
 * during logout may deliver its detach minutes later, after another account
 * has attached; that request carries the OLD revision, matches nothing, and
 * changes nothing.
 *
 * `boundTo` narrows it to one session's binding. A renewal (same account,
 * same token) keeps the revision, so the revision alone cannot tell a stale
 * sign-out from the same phone's new sign-in; the session that last wrote the
 * binding can. `{ sessionRef }` matches only that session's binding;
 * `{ sessionRef, allowUnknown: true }` also matches a binding that names no
 * session (written before `session_ref` existed).
 */
export async function detachAccount({ installationId, expectedRevision, reason, boundTo = null }, db = supabase, now = Date.now()) {
  const run = (scoped) => {
    let query = db
      .from("push_installations")
      .update({
        user_id: null,
        attached_at: null,
        detached_at: new Date(now).toISOString(),
        detached_reason: String(reason || "detached").slice(0, 120),
        attachment_revision: Number(expectedRevision) + 1,
      })
      .eq("installation_id", installationId)
      .eq("attachment_revision", expectedRevision)
      .not("user_id", "is", null);
    if (scoped) {
      query = boundTo.allowUnknown
        ? query.or(`session_ref.is.null,session_ref.eq.${boundTo.sessionRef}`)
        : query.eq("session_ref", boundTo.sessionRef);
    }
    return query.select(SAFE_COLUMNS).maybeSingle();
  };
  const ref = boundTo?.sessionRef;
  if (ref != null && !SESSION_REF_SHAPE.test(String(ref))) return null; // names no binding this store could hold
  let { data, error } = await run(ref != null && sessionRefMissingUntil <= now);
  if (error && ref != null && isSessionRefMissing(error)) {
    // Before the column existed nothing recorded the session; the revision is
    // the whole condition, as it always was.
    sessionRefMissingUntil = now + 60_000;
    ({ data, error } = await run(false));
  }
  if (error) throw error;
  return data || null;
}

/**
 * Detach every installation an account holds.
 *
 * The server-side half of logout, session revocation, restriction and
 * deletion. A client calling `unregister()` is not enough and never was: the
 * phone may be offline, may be gone, may be someone else's now.
 */
export async function detachAllForUser(userId, reason, db = supabase) {
  const { data, error } = await db
    .from("push_installations").select("installation_id, attachment_revision")
    .eq("user_id", userId);
  if (error) throw error;

  let detached = 0;
  for (const row of data || []) {
    const result = await detachAccount({
      installationId: row.installation_id,
      expectedRevision: row.attachment_revision,
      reason,
    }, db);
    if (result) detached += 1;
  }
  return detached;
}

/** Every installation eligible to be sent to for this account, right now. */
export async function listDispatchable(userId, db = supabase) {
  const { data, error } = await db
    .from("push_installations").select(SAFE_COLUMNS)
    .eq("user_id", userId)
    .eq("notifications_enabled", true)
    .is("disabled_at", null)
    .gt("expires_at", new Date().toISOString());
  if (error) throw error;
  return data || [];
}

/** What the settings screen shows a person about their own devices. */
export async function listForUser(userId, db = supabase) {
  const { data, error } = await db
    .from("push_installations")
    .select("installation_id, platform, notifications_enabled, disabled_at, disabled_reason, expires_at, last_seen_at, created_at")
    .eq("user_id", userId)
    .order("last_seen_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function setDevicePreference({ installationId, userId, notificationsEnabled }, db = supabase) {
  const { data, error } = await db
    .from("push_installations")
    .update({ notifications_enabled: Boolean(notificationsEnabled) })
    .eq("installation_id", installationId)
    .eq("user_id", userId)
    .select(SAFE_COLUMNS).maybeSingle();
  if (error) throw error;
  return data || null;
}

/**
 * Renew an attachment a live client still holds.
 *
 * This is the only thing standing between a bounded attachment and an
 * unbounded one: a device that keeps checking in keeps its binding, and one
 * that stops eventually stops being notified.
 */
export async function touchAttachment({ installationId, userId, sessionRef = null }, db = supabase) {
  const { data, error } = await withSessionRef({ last_seen_at: new Date().toISOString(), expires_at: attachmentExpiry() }, sessionRef, (values) => db
    .from("push_installations").update(values)
    .eq("installation_id", installationId)
    .eq("user_id", userId)
    .select(SAFE_COLUMNS).maybeSingle());
  if (error) throw error;
  return data || null;
}

/**
 * Retire a registration the provider says is gone.
 *
 * Conditional on the revision AND on the token hash the sender actually used.
 * Between the send and this call the device may have rotated its token; a
 * provider's verdict about the old one must not retire the new one.
 */
export async function disableInstallation({ installationId, expectedRevision, tokenHash, reason }, db = supabase) {
  const { data, error } = await db
    .from("push_installations")
    .update({ disabled_at: new Date().toISOString(), disabled_reason: String(reason || "provider_invalid").slice(0, 120) })
    .eq("installation_id", installationId)
    .eq("attachment_revision", expectedRevision)
    .eq("token_hash", tokenHash)
    .is("disabled_at", null)
    .select(SAFE_COLUMNS).maybeSingle();
  if (error) throw error;
  if (!data) {
    logger.info(
      { context: "push.disableInstallation", installationId },
      "Provider reported an invalid token for a binding that has since changed; the live registration was left alone",
    );
  }
  return data || null;
}

export async function noteFailure({ installationId }, db = supabase) {
  const { data, error } = await db
    .from("push_installations").select("failure_count")
    .eq("installation_id", installationId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { error: updateError } = await db
    .from("push_installations")
    .update({ failure_count: Number(data.failure_count || 0) + 1 })
    .eq("installation_id", installationId);
  if (updateError) throw updateError;
  return Number(data.failure_count || 0) + 1;
}

/**
 * The plaintext token, for the sender and nothing else.
 *
 * Separated from every other read so that "who can see a device token" is one
 * short list of callers rather than a property of the row shape.
 */
export async function readToken(installationId, db = supabase) {
  const { data, error } = await db
    .from("push_installations").select("installation_id, token_sealed")
    .eq("installation_id", installationId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  try {
    return decryptField({
      purpose: TOKEN_PURPOSE,
      context: String(data.installation_id),
      ciphertext: data.token_sealed,
    });
  } catch (err) {
    // A token that will not open is unusable. Say so without the ciphertext.
    logger.error({ context: "push.readToken", installationId }, "Stored device token could not be opened");
    return null;
  }
}

// ─── Which session registered the installation (contract r5 §8) ───────────
//
// Ending one session from the account-security page must stop that device's
// notifications; nothing else on the row says which session registered it.
// `session_ref` is the session store's row key (a lookup hash of the session
// id, never the id). Added by TRACK_B_2026-10-03_push_session_ref.sql; until
// it exists both functions are no-ops, which is exactly the old behaviour.

let sessionRefMissingUntil = 0;
// What `sessionRowKey` produces (a lookup hash), and what the column's CHECK allows.
const SESSION_REF_SHAPE = /^[A-Za-z0-9_-]{16,128}$/;

/**
 * Read a binding with the session that last wrote it (`session_ref`), so a
 * registration can tell renewing its own binding from re-labelling one another
 * session wrote. The value is a one-way digest and never leaves the server
 * (`registrationView` picks its own fields). Without the column (an older
 * schema) the row comes back without the field, which callers read as
 * "unknown".
 */
async function withSessionRefColumn(read, now = Date.now()) {
  if (sessionRefMissingUntil <= now) {
    const result = await read(`${SAFE_COLUMNS}, session_ref`);
    if (!result.error || !isSessionRefMissing(result.error)) return result;
    sessionRefMissingUntil = now + 60_000;
  }
  return read(SAFE_COLUMNS);
}

/**
 * Write `values` plus the session that is writing them, in the same statement.
 *
 * Every write that creates or renews a binding names its session (r5 §8). A
 * logout that deletes its session and THEN looks for that session's bindings
 * therefore finds every binding the session wrote, including one written by a
 * registration that was still in flight. Without the column (an older schema),
 * the write goes ahead without it.
 */
async function withSessionRef(values, sessionRef, write, now = Date.now()) {
  if (!sessionRef || sessionRefMissingUntil > now || !SESSION_REF_SHAPE.test(String(sessionRef))) return write(values);
  const result = await write({ ...values, session_ref: sessionRef });
  if (!result.error || !isSessionRefMissing(result.error)) return result;
  sessionRefMissingUntil = now + 60_000;
  return write(values);
}

function isSessionRefMissing(error) {
  const code = String(error?.code || "").toUpperCase();
  const message = String(error?.message || "").toLowerCase();
  // Only an error that names this column. Another column's 42703 must not
  // switch the session scoping off for a minute.
  return message.includes("session_ref")
    && (code === "42703" || code === "PGRST204" || message.includes("does not exist") || message.includes("could not find"));
}

/** Record the registering session. Writes only when it changed; never throws for a missing column. */
export async function recordSessionRef({ installationId, userId, sessionRef }, db = supabase, now = Date.now()) {
  if (!installationId || !userId || !sessionRef || sessionRefMissingUntil > now) return false;
  const { error } = await db
    .from("push_installations").update({ session_ref: sessionRef })
    .eq("installation_id", installationId).eq("user_id", userId)
    .filter("session_ref", "isdistinct", sessionRef);
  if (error) {
    if (isSessionRefMissing(error)) { sessionRefMissingUntil = now + 60_000; return false; }
    throw error;
  }
  return true;
}

/**
 * Detach this account's installations registered by any of these sessions
 * (row keys). Revision-conditional like every other detach, so a device that
 * has since been re-attached by a newer binding is left alone.
 */
export async function detachForSessionRefs({ userId, sessionRefs, reason }, db = supabase, now = Date.now()) {
  const refs = [...new Set((sessionRefs || []).filter((ref) => typeof ref === "string" && ref.length >= 16))];
  if (!userId || !refs.length || sessionRefMissingUntil > now) return 0;
  const { data, error } = await db
    .from("push_installations").select("installation_id, attachment_revision, session_ref")
    .eq("user_id", userId).in("session_ref", refs);
  if (error) {
    if (isSessionRefMissing(error)) { sessionRefMissingUntil = now + 60_000; return 0; }
    throw error;
  }
  let detached = 0;
  for (const row of data || []) {
    // Still that session's binding: a renewal by a newer session in between
    // keeps the revision but names the newer session, and is left alone.
    const result = await detachAccount({
      installationId: row.installation_id, expectedRevision: row.attachment_revision, reason,
      boundTo: { sessionRef: row.session_ref },
    }, db, now);
    if (result) detached += 1;
  }
  return detached;
}

export function resetSessionRefState() {
  sessionRefMissingUntil = 0;
}

/** Account deletion and the retention sweep. */
export async function purgeForUser(userId, db = supabase) {
  const { error } = await db.from("push_installations").delete().eq("user_id", userId);
  if (error) throw error;
}

export async function deleteRetiredBefore(cutoffIso, db = supabase) {
  const { data, error } = await db
    .from("push_installations").delete()
    .or(`disabled_at.lt.${cutoffIso},and(user_id.is.null,detached_at.lt.${cutoffIso})`)
    .select("id");
  if (error) throw error;
  return (data || []).length;
}
