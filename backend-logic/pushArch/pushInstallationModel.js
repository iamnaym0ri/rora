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
import { isValidTimeZone } from "../roraArch/contracts/minorQuietHours.js";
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

/**
 * PS-AGE-API-903 (the iMac's review of 7d5d944b, D): the `last_seen_at` a
 * registration writes is that registration's generation, so no two writes may
 * share one. Microsecond precision (timestamptz keeps it), strictly
 * increasing within this process, so two registrations inside one
 * millisecond still get distinct generations.
 */
let lastRegistrationStampMicros = 0n;
export function registrationStamp(nowMs = Date.now(), after = null) {
  let micros = BigInt(nowMs) * 1000n;
  // Strictly after the generation the writer read (the iMac's review of
  // 35a36bb9, D), so another process's clock never makes a fresh registration
  // look older than the row it renews.
  const floor = after == null ? NaN : stampMicros(after);
  if (Number.isFinite(floor) && micros <= BigInt(floor)) micros = BigInt(floor) + 1n;
  if (micros <= lastRegistrationStampMicros) micros = lastRegistrationStampMicros + 1n;
  lastRegistrationStampMicros = micros;
  const seconds = new Date(Number(micros / 1000000n) * 1000).toISOString().slice(0, 19);
  return `${seconds}.${String(micros % 1000000n).padStart(6, "0")}Z`;
}

/** A timestamptz as written or as read back (any offset, 0-6 fraction digits) in whole microseconds; NaN if unreadable. */
export function stampMicros(value) {
  if (value == null) return NaN;
  const text = String(value);
  const ms = Date.parse(text);
  if (!Number.isFinite(ms)) return NaN;
  const fraction = /^\.(\d+)/.exec(text.slice(19));
  return Math.floor(ms / 1000) * 1e6 + Number(((fraction ? fraction[1] : "") + "000000").slice(0, 6));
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
  const { data, error } = await withBindingColumns((columns) => db
    .from("push_installations").select(columns)
    .eq("installation_id", installationId).maybeSingle());
  if (error) throw error;
  return data || null;
}

export async function findLiveByTokenHash({ provider, appNamespace, environment, tokenHash }, db = supabase) {
  const { data, error } = await withBindingColumns((columns) => db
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
 *
 * `unconfirmed` writes the binding as not yet confirmed: the dispatcher does
 * not send to it until the request that wrote it has seen its session live
 * after the write (`confirmBinding`). Every write a registration makes that
 * creates, attaches, transfers or re-labels a binding passes it.
 */
export async function createAttachedInstallation({
  platform, provider, appNamespace, environment, token, userId, sessionRef = null, unconfirmed = false,
}, db = supabase) {
  const installationId = randomUUID();
  const now = registrationStamp();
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
    ...(unconfirmed ? { binding_confirmed_at: null } : {}),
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
 *
 * `from` makes it a TRANSFER: the write applies only while the binding is
 * still `from.userId`'s, still live, and still labelled by the session read
 * (`from.sessionRef`; null matches a binding that names no session). The
 * registration decides whether a transfer is allowed; this only makes sure
 * the binding it decided about is the one it moves.
 */
export async function attachAccount({ installation, userId, token = null, sessionRef = null, from = null, unconfirmed = false }, db = supabase) {
  const now = registrationStamp(Date.now(), installation.last_seen_at);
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
    ...(unconfirmed ? { binding_confirmed_at: null } : {}),
  };
  if (token) {
    patch.token_hash = hashToken(token);
    patch.token_sealed = sealToken({ installationId: installation.installation_id, token });
    patch.token_updated_at = now;
    // A new token may come from another build (#2704): its APNs host is learned again.
    if (hashToken(token) !== installation.token_hash) patch.apns_environment = null;
  }

  const { data, error } = await withSessionRef(patch, sessionRef, (values) => {
    let query = db
      .from("push_installations").update(values)
      .eq("installation_id", installation.installation_id)
      .eq("attachment_revision", installation.attachment_revision)
      // Generation fence (903): a registration never moves last_seen_at back.
      .lt("last_seen_at", now);
    if (from) {
      query = query.eq("user_id", from.userId).is("disabled_at", null);
      // Undefined: the row was read without the column (an older schema);
      // the revision and the account are then the whole condition.
      if (from.sessionRef === null) query = query.is("session_ref", null);
      else if (from.sessionRef !== undefined) query = query.eq("session_ref", from.sessionRef);
    }
    return query.select(SAFE_COLUMNS).maybeSingle();
  });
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
export async function replaceToken({ installation, token, sessionRef = null, unconfirmed = false }, db = supabase) {
  const now = registrationStamp(Date.now(), installation.last_seen_at);
  const { data, error } = await withSessionRef({
    token_hash: hashToken(token),
    token_sealed: sealToken({ installationId: installation.installation_id, token }),
    token_updated_at: now,
    last_seen_at: now,
    failure_count: 0,
    disabled_at: null,
    disabled_reason: null,
    // A new token may come from another build (#2704): its APNs host is learned again.
    ...(hashToken(token) !== installation.token_hash ? { apns_environment: null } : {}),
    ...(unconfirmed ? { binding_confirmed_at: null } : {}),
  }, sessionRef, (values) => scopedToRead(db
    .from("push_installations").update(values)
    .eq("installation_id", installation.installation_id)
    .lt("last_seen_at", now), {
    expectedRevision: installation.attachment_revision,
    // The label as read, too: a rotation written late must not re-label a
    // binding a newer sign-in has since written.
    expectedLabel: installation.session_ref,
  }).select(SAFE_COLUMNS).maybeSingle());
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

/**
 * Every installation eligible to be sent to for this account, right now.
 *
 * Release 2.2.19k S3: also every installation that carries this account as a
 * SECONDARY binding (another account is active on that device; this one is
 * linked to it, migration 64). Such a row is the binding, not the
 * installation: `attachment_revision` is the secondary binding's own revision,
 * NEGATED, so a delivery queued under it can never be mistaken for one queued
 * under the installation's own (primary) binding, whose revisions are >= 0;
 * `attached_at` is when the secondary binding was attached. A one-account
 * device has no secondary binding, so its answer is exactly what it was. The
 * secondary read failing (or migration 64 absent) costs only the secondary
 * rows: the primary ones are answered as before.
 */
export async function listDispatchable(userId, db = supabase) {
  const { data, error } = await db
    .from("push_installations").select(SAFE_COLUMNS)
    .eq("user_id", userId)
    .eq("notifications_enabled", true)
    .is("disabled_at", null)
    .gt("expires_at", new Date().toISOString());
  if (error) throw error;
  const primary = data || [];
  const secondary = await listSecondaryDispatchable(userId, db);
  if (!secondary.length) return primary;
  const held = new Set(primary.map((row) => String(row.installation_id)));
  return [...primary, ...secondary.filter((row) => !held.has(String(row.installation_id)))];
}

/** A delivery revision that names a secondary binding (2.2.19k S3): negative. */
export function isSecondaryRevision(revision) {
  return Number(revision) < 0;
}

let secondaryMissingUntil = 0;
function isSecondaryStoreMissing(error) {
  const code = String(error?.code || "").toUpperCase();
  const message = String(error?.message || "").toLowerCase();
  return code === "PGRST202" || code === "42883" || code === "42P01" || code === "PGRST205"
    || (message.includes("push_") && (message.includes("does not exist") || message.includes("could not find")));
}

async function listSecondaryDispatchable(userId, db, now = Date.now()) {
  if (secondaryMissingUntil > now || typeof db?.rpc !== "function") return [];
  try {
    const { data, error } = await db.rpc("push_secondary_dispatchable_v1", { p_user: Number(userId) });
    if (error) throw error;
    return (Array.isArray(data) ? data : data ? [data] : [])
      .filter((row) => row?.installation_id && Number(row.attachment_revision) >= 1)
      .map((row) => ({
        installation_id: row.installation_id,
        attachment_revision: -Number(row.attachment_revision),
        attached_at: row.attached_at,
        binding: "secondary",
      }));
  } catch (error) {
    if (isSecondaryStoreMissing(error)) { secondaryMissingUntil = now + 60_000; return []; }
    logger.warn({ context: "push.listDispatchable", code: error?.code || null }, "Secondary push bindings could not be read; the account's own devices are still notified");
    return [];
  }
}

/**
 * Which binding of `userId` this installation carries (2.2.19k S3), for a
 * delivery's eligibility and its payload's account label:
 *   { binding: "secondary", linkId, username, revision }  a live secondary binding;
 *   { binding: "primary", linkId, username }               the installation's own account on a device that
 *                                                          carries other accounts too;
 *   null                                                   a one-account device (or migration 64 absent).
 * Throws when it cannot be read, so a secondary delivery retries rather than
 * guesses.
 */
export async function findAccountBinding({ installationId, userId }, db = supabase, now = Date.now()) {
  if (secondaryMissingUntil > now || typeof db?.rpc !== "function") return null;
  const { data, error } = await db.rpc("push_binding_account_v1", { p_installation: installationId, p_user: Number(userId) });
  if (error) {
    if (isSecondaryStoreMissing(error)) { secondaryMissingUntil = now + 60_000; return null; }
    throw error;
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || !row.binding) return null;
  return {
    binding: row.binding === "secondary" ? "secondary" : "primary",
    linkId: row.link_id ? String(row.link_id) : null,
    username: typeof row.username === "string" ? row.username : null,
    revision: row.attachment_revision == null ? null : Number(row.attachment_revision),
  };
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
export async function touchAttachment({
  installationId, userId, sessionRef = null, unconfirmed = false, expectedRevision = undefined, expectedLabel = undefined, expectedSeen = null,
}, db = supabase) {
  const stamp = registrationStamp(Date.now(), expectedSeen);
  const { data, error } = await withSessionRef({
    last_seen_at: stamp,
    expires_at: attachmentExpiry(),
    ...(unconfirmed ? { binding_confirmed_at: null } : {}),
  }, sessionRef, (values) => scopedToRead(db
    .from("push_installations").update(values)
    .eq("installation_id", installationId)
    .eq("user_id", userId)
    // Generation fence (903): an older renewal that completes after a newer
    // registration matches nothing instead of putting its generation back.
    .lt("last_seen_at", stamp), { expectedRevision, expectedLabel })
    .select(SAFE_COLUMNS).maybeSingle());
  if (error) throw error;
  return data || null;
}

/**
 * Narrow a write to the binding as the caller read it: its revision and the
 * session that labelled it (null matches a binding that names none; undefined
 * -- read without the column -- adds no label condition). A renewal written
 * late, after a sign-out and a newer sign-in rewrote the binding, then matches
 * nothing instead of putting its own (dead) session's label back on it.
 */
function scopedToRead(query, { expectedRevision = undefined, expectedLabel = undefined } = {}) {
  let scoped = query;
  if (expectedRevision !== undefined && expectedRevision !== null) scoped = scoped.eq("attachment_revision", expectedRevision);
  if (expectedLabel === null) scoped = scoped.is("session_ref", null);
  else if (expectedLabel !== undefined) scoped = scoped.eq("session_ref", expectedLabel);
  return scoped;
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
 * 2.2.19z (#2704): remember the APNs host that accepted this token. Only while
 * the row still holds the token that was sent (a rotation in between keeps the
 * new token's environment unknown), and only a value the column allows.
 * Answers whether a row matched; no column (an older schema) is `false`.
 */
export async function rememberApnsEnvironment({ installationId, tokenHash, environment }, db = supabase, now = Date.now()) {
  if (environment !== "development" && environment !== "production") return false;
  if (apnsEnvironmentMissingUntil > now) return false;
  const { data, error } = await db
    .from("push_installations").update({ apns_environment: environment })
    .eq("installation_id", installationId).eq("token_hash", tokenHash)
    .select("installation_id").maybeSingle();
  if (error && isColumnMissing(error, "apns_environment")) { apnsEnvironmentMissingUntil = now + 60_000; return false; }
  if (error) throw error;
  return Boolean(data);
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

// `binding_confirmed_at` (TRACK_B_2026-10-03_push_binding_confirmation.sql):
// NULL while the request that wrote a binding has not yet seen its session
// live after the write. Without the column every binding reads as confirmed,
// which is the behaviour before it existed.
let confirmationMissingUntil = 0;

/**
 * Read a binding with the session that last wrote it (`session_ref`), so a
 * registration can tell renewing its own binding from re-labelling one another
 * session wrote, and with whether that write was confirmed
 * (`binding_confirmed_at`). The digest never leaves the server
 * (`registrationView` picks its own fields). Without a column (an older
 * schema) the row comes back without the field, which callers read as
 * "unknown" (`session_ref`) or "confirmed" (`binding_confirmed_at`).
 */
let timeZoneMissingUntil = 0;
let apnsEnvironmentMissingUntil = 0;
async function withBindingColumns(read, now = Date.now()) {
  const optional = [];
  if (sessionRefMissingUntil <= now) optional.push("session_ref");
  if (confirmationMissingUntil <= now) optional.push("binding_confirmed_at");
  // PS-AGE-API-903 (migration 07). Before 07 is applied the column is absent:
  // the zone reads as unknown, which only ever suppresses a minor's push.
  if (timeZoneMissingUntil <= now) optional.push("time_zone", "time_zone_reported_at");
  // 2.2.19z (#2704, migration 70): the APNs host that last accepted this
  // token. Absent (an older schema), every send starts at production.
  if (apnsEnvironmentMissingUntil <= now) optional.push("apns_environment");
  for (;;) {
    const result = await read([SAFE_COLUMNS, ...optional].join(", "));
    if (!result.error) return result;
    if (optional.includes("binding_confirmed_at") && isConfirmationMissing(result.error)) {
      confirmationMissingUntil = now + 60_000;
      optional.splice(optional.indexOf("binding_confirmed_at"), 1);
    } else if (optional.includes("session_ref") && isSessionRefMissing(result.error)) {
      sessionRefMissingUntil = now + 60_000;
      optional.splice(optional.indexOf("session_ref"), 1);
    } else if (optional.includes("time_zone") && (isColumnMissing(result.error, "time_zone") || isColumnMissing(result.error, "time_zone_reported_at"))) {
      timeZoneMissingUntil = now + 60_000;
      optional.splice(optional.indexOf("time_zone"), 2);
    } else if (optional.includes("apns_environment") && isColumnMissing(result.error, "apns_environment")) {
      apnsEnvironmentMissingUntil = now + 60_000;
      optional.splice(optional.indexOf("apns_environment"), 1);
    } else {
      return result;
    }
  }
}

/**
 * Write `values` plus the session that is writing them, in the same statement.
 *
 * Every write that creates or renews a binding names its session (r5 §8). A
 * logout that deletes its session and THEN looks for that session's bindings
 * therefore finds every binding the session wrote, including one written by a
 * registration that was still in flight. Without the column (an older schema),
 * the write goes ahead without it; likewise a `binding_confirmed_at` the
 * schema does not have yet.
 */
async function withSessionRef(values, sessionRef, write, now = Date.now()) {
  const row = { ...values };
  if ("binding_confirmed_at" in row && confirmationMissingUntil > now) delete row.binding_confirmed_at;
  if ("apns_environment" in row && apnsEnvironmentMissingUntil > now) delete row.apns_environment;
  if (sessionRef && sessionRefMissingUntil <= now && SESSION_REF_SHAPE.test(String(sessionRef))) row.session_ref = sessionRef;
  for (;;) {
    const result = await write({ ...row });
    if (!result.error) return result;
    if ("session_ref" in row && isSessionRefMissing(result.error)) {
      sessionRefMissingUntil = now + 60_000;
      delete row.session_ref;
    } else if ("binding_confirmed_at" in row && isConfirmationMissing(result.error)) {
      confirmationMissingUntil = now + 60_000;
      delete row.binding_confirmed_at;
    } else if ("apns_environment" in row && isColumnMissing(result.error, "apns_environment")) {
      apnsEnvironmentMissingUntil = now + 60_000;
      delete row.apns_environment;
    } else {
      return result;
    }
  }
}

function isColumnMissing(error, column) {
  const code = String(error?.code || "").toUpperCase();
  const message = String(error?.message || "").toLowerCase();
  // Only an error that names this column. Another column's 42703 must not
  // switch this column's handling off for a minute.
  return message.includes(column)
    && (code === "42703" || code === "PGRST204" || message.includes("does not exist") || message.includes("could not find"));
}

function isSessionRefMissing(error) {
  return isColumnMissing(error, "session_ref");
}

function isConfirmationMissing(error) {
  return isColumnMissing(error, "binding_confirmed_at");
}

/**
 * Mark a binding this request wrote as confirmed: its session was seen live
 * AFTER the write. Conditional on everything the write produced (installation,
 * revision, account, session label) and on not being confirmed yet, so it can
 * never confirm a binding someone else has since written. Answers whether it
 * matched; a schema without the column has nothing to confirm (`true`).
 */
export async function confirmBinding({ installationId, expectedRevision, userId, sessionRef = null }, db = supabase, now = Date.now()) {
  if (confirmationMissingUntil > now) return true;
  let query = db
    .from("push_installations").update({ binding_confirmed_at: new Date(now).toISOString() })
    .eq("installation_id", installationId)
    .eq("attachment_revision", expectedRevision)
    .eq("user_id", userId)
    .is("binding_confirmed_at", null);
  if (sessionRef && sessionRefMissingUntil <= now && SESSION_REF_SHAPE.test(String(sessionRef))) query = query.eq("session_ref", sessionRef);
  const { data, error } = await query.select("installation_id").maybeSingle();
  if (error) {
    if (isConfirmationMissing(error)) { confirmationMissingUntil = now + 60_000; return true; }
    throw error;
  }
  return Boolean(data);
}

/**
 * The dispatcher's sweep: settle bindings left unconfirmed past `minAgeSeconds`
 * (the request that wrote them could neither confirm nor undo). Confirmed
 * when the session that wrote one is still live and the account's; detached
 * otherwise. Answers `{ confirmed, detached }`, or null before the migration.
 */
export async function settleUnconfirmedBindings({ minAgeSeconds = 120, limit = 200 } = {}, db = supabase) {
  const { data, error } = await db.rpc("push_settle_unconfirmed_bindings_v1", { p_min_age_seconds: minAgeSeconds, p_limit: limit });
  if (error) {
    const code = String(error?.code || "").toUpperCase();
    if (code === "PGRST202" || code === "42883" || isPushStoreMissing(error)) return null;
    throw error;
  }
  return data || { confirmed: 0, detached: 0 };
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

/**
 * The push half of an explicit sign-out, run by the session store INSIDE the
 * transaction that deletes the session row(s) (`ProtectedSessionStore.signOut`,
 * `deleteForUser`, `deleteOthersForUser`), on that transaction's own
 * connection. Detaches -- revision bump, which also revokes display
 * credentials -- the account's bindings that:
 *   - name one of the ended sessions (`sessionRefs`, row keys), or
 *   - name no session and are one of `installationIds` (the logout carriers
 *     for bindings written before bindings named their session), or
 *   - all of them, when `all` (sign out everywhere, password change or reset).
 * Same scope as the follow-up detaches through PostgREST, which still run
 * afterwards; this one cannot be lost between the delete and them. Never
 * called for a sign-in's regenerate or an idle expiry (contract r5).
 */
export async function revokeSignedOutBindings(client, { userId, sessionRefs = [], installationIds = [], all = false, reason }) {
  const id = Number(userId);
  if (!Number.isInteger(id) || id <= 0) return 0;
  const refs = [...new Set((sessionRefs || []).filter((ref) => typeof ref === "string" && SESSION_REF_SHAPE.test(ref)))];
  const ids = [...new Set((installationIds || []).filter((value) => typeof value === "string" && /^[A-Za-z0-9-]{1,64}$/.test(value)))];
  if (!all && !refs.length && !ids.length) return 0;
  await client.query("SET LOCAL lock_timeout = '3s'");
  const { rowCount } = await client.query(
    `UPDATE public.push_installations
        SET user_id = NULL, attached_at = NULL, detached_at = now(),
            detached_reason = $5, attachment_revision = attachment_revision + 1
      WHERE user_id = $1
        AND ($2::boolean
             OR session_ref = ANY($3::text[])
             OR (session_ref IS NULL AND installation_id::text = ANY($4::text[])))`,
    [id, Boolean(all), refs, ids, String(reason || "signed_out").slice(0, 120)],
  );
  return rowCount;
}

export function resetSessionRefState() {
  sessionRefMissingUntil = 0;
  confirmationMissingUntil = 0;
  timeZoneMissingUntil = 0;
  secondaryMissingUntil = 0;
}

/**
 * 2.2.19k S3: delete the account-switch devices (with their links and push
 * secondary bindings) not seen for 400 days, the lifetime of their cookie. The
 * push dispatcher runs it on a timer so the deletion happens whatever the
 * device traffic. Bounded: at most `maxBatches` of 100. Answers how many went,
 * or null before migration 64. Never throws.
 */
export async function pruneAccountDevices({ maxBatches = 10 } = {}, db = supabase) {
  let total = 0;
  try {
    for (let batch = 0; batch < maxBatches; batch += 1) {
      const { data, error } = await db.rpc("account_device_prune_v1", {});
      if (error) throw error;
      const n = Number(Array.isArray(data) ? data[0] : data) || 0;
      total += n;
      if (n < 100) break;
    }
    return total;
  } catch (error) {
    if (isSecondaryStoreMissing(error)) return null;
    logger.warn({ context: "push.pruneAccountDevices", code: error?.code || null }, "Account-switch devices past 400 days were not pruned this time; the next pass tries again");
    return total || null;
  }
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

/**
 * PS-AGE-API-903: record the device's IANA time zone on the account's own
 * installation, for ONE registration: stamped with that registration's
 * generation (the `last_seen_at` its write set) and written only while the
 * row still carries it, so an older registration's delayed write changes
 * nothing. An invalid or absent zone is stored as unknown (NULL), which
 * suppresses a minor's push. Returns { zone, recorded }.
 */
export async function recordInstallationTimeZone({ installationId, userId, timeZone, generation }, db = supabase) {
  const zone = isValidTimeZone(timeZone) ? timeZone : null;
  if (!generation) return { zone, recorded: false };
  const { data, error } = await db.from("push_installations").update({ time_zone: zone, time_zone_reported_at: generation })
    .eq("installation_id", installationId).eq("user_id", userId).eq("last_seen_at", generation).select("installation_id");
  if (error) throw error;
  return { zone, recorded: (data || []).length > 0 };
}

/**
 * The zone dispatch may use, or null (unknown). A zone is stamped with the
 * generation of the registration that carried it; it is current only while
 * that registration is still the latest refresh (stamp >= last_seen_at). A
 * later registration that did not record a zone (a failed or superseded
 * write) makes the older zone unknown.
 */
export function currentInstallationTimeZone(installation) {
  if (!installation?.time_zone || !installation.time_zone_reported_at) return null;
  // Microseconds: two generations inside one millisecond still compare apart.
  const reported = stampMicros(installation.time_zone_reported_at);
  const seen = stampMicros(installation.last_seen_at);
  if (!Number.isFinite(reported)) return null;
  if (Number.isFinite(seen) && reported < seen) return null;
  return installation.time_zone;
}
