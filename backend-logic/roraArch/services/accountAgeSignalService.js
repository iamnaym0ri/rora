import crypto from "node:crypto";
import { supabase } from "../../shared/db.js";
import { AGE_STATUS_COLUMNS, readAgeStatus } from "../contracts/ageRepresentation.js";
import { effectiveAgeStatus, mergeAgeSignal, PLAY_INSTALL_ID } from "../contracts/storeAgeSignal.js";

/**
 * PS-AGE-API-031: keep the store age signals per account and platform and
 * answer the account's effective age status under the lowest-age rule.
 * Contract: contracts/age-signal-contract.json.
 *
 * Each report is MERGED into the stored record (mergeAgeSignal: protection is
 * retained, revocation is sticky, stale reports cannot weaken), under a
 * revision check so two concurrent reports both apply. Play's installIds live
 * in account_age_install_ids, one association per account and installation.
 */
// The rule's inputs. The installIds are deliberately NOT here: they are read
// only by installAccountsForRevocation(), never on a request path.
const SIGNAL_COLUMNS = "platform,source,status,lower_bound,upper_bound,provenance,consent_status,observed_at,age_range_source,significant_change_status,significant_change_approved_on";
const RECORD_COLUMNS = `${SIGNAL_COLUMNS},app_version,revision`;
const SIGNALS = "account_age_signals";
const INSTALLS = "account_age_install_ids";
/** Merge attempts against concurrent reports before answering 503 (the app re-sends). */
export const MERGE_ATTEMPTS = 4;
/** Retirement: the most recently seen installations kept per account. */
export const MAX_INSTALLS_PER_ACCOUNT = 20;
/** The hold a sign-up is CREATED with when its store signal adds protection (migration 09 reason). */
export const UNRECORDED_SIGNAL_REASON = "store_signal_unrecorded";

function fail(status, code, message) { return Object.assign(new Error(message), { status, code }); }
const unavailable = () => fail(503, "age_signal_unavailable", "The age signal could not be recorded");

// Before migration 07 the table is absent, so no signal can have been stored:
// the birthday alone decides. Any other read failure stays a 503.
function signalTableMissing(error) {
  return ["42P01", "PGRST205"].includes(String(error?.code || "")) && String(error?.message || "").includes("account_age_signals");
}

export function signalFromRow(row) {
  return { platform: row.platform, source: row.source, status: row.status, lowerBound: row.lower_bound, upperBound: row.upper_bound,
    provenance: row.provenance, consentStatus: row.consent_status, observedAt: row.observed_at,
    ageRangeSource: row.age_range_source ?? null, significantChangeStatus: row.significant_change_status ?? null,
    significantChangeApprovalDate: row.significant_change_approved_on ?? null };
}

export async function readEffectiveAgeStatus(userId, { db = supabase, now = new Date() } = {}) {
  const [{ data: account, error: accountError }, { data: rows, error: signalError }] = await Promise.all([
    db.from("rora").select(`${AGE_STATUS_COLUMNS}, eligibility_review_reason`).eq("id", userId).maybeSingle(),
    db.from(SIGNALS).select(SIGNAL_COLUMNS).eq("user_id", userId),
  ]);
  if (accountError || (signalError && !signalTableMissing(signalError))) throw fail(503, "age_status_unavailable", "Age status is unavailable");
  if (!account) throw fail(404, "account_not_found", "Account not found");
  const status = effectiveAgeStatus({ birthdayStatus: readAgeStatus(account, now), signals: (rows || []).map(signalFromRow) });
  // The account's eligibility hold, whatever placed it (requireAuth enforces it).
  return { ...status, held: account.eligibility_review_required === true, heldReason: account.eligibility_review_required === true ? account.eligibility_review_reason ?? null : null };
}

/**
 * readEffectiveAgeStatus for many accounts at once (PS-SAFE-API-014 discovery
 * filters): Map id → status. An account with no row is absent; the caller
 * treats absence as protected.
 */
export async function readEffectiveAgeStatuses(userIds, { db = supabase, now = new Date() } = {}) {
  const ids = [...new Set((userIds || []).map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))];
  const out = new Map();
  if (!ids.length) return out;
  const [{ data: accounts, error: accountError }, { data: rows, error: signalError }] = await Promise.all([
    db.from("rora").select(`id, ${AGE_STATUS_COLUMNS}`).in("id", ids),
    db.from(SIGNALS).select(`user_id,${SIGNAL_COLUMNS}`).in("user_id", ids),
  ]);
  if (accountError || (signalError && !signalTableMissing(signalError))) throw fail(503, "age_status_unavailable", "Age status is unavailable");
  const signals = new Map();
  for (const row of (signalError ? [] : rows) || []) {
    const id = Number(row.user_id);
    if (!signals.has(id)) signals.set(id, []);
    signals.get(id).push(signalFromRow(row));
  }
  for (const account of accounts || []) {
    const id = Number(account.id);
    out.set(id, effectiveAgeStatus({ birthdayStatus: readAgeStatus(account, now), signals: signals.get(id) || [] }));
  }
  return out;
}

/** Merge one report into the stored record for its account and platform. */
async function mergeIntoRecord(db, userId, signal, receivedAt) {
  for (let attempt = 0; attempt < MERGE_ATTEMPTS; attempt += 1) {
    const { data: existing, error } = await db.from(SIGNALS).select(RECORD_COLUMNS)
      .eq("user_id", userId).eq("platform", signal.platform).maybeSingle();
    if (error) throw unavailable();
    const values = mergeAgeSignal(existing, signal, receivedAt);
    if (!existing) {
      const { error: insertError } = await db.from(SIGNALS).insert({ user_id: userId, platform: signal.platform, ...values, revision: 1 });
      if (!insertError) return;
      // A concurrent first report created the record: merge into it.
      if (String(insertError.code) === "23505") continue;
      throw unavailable();
    }
    const { data: moved, error: updateError } = await db.from(SIGNALS).update({ ...values, revision: Number(existing.revision) + 1 })
      .eq("user_id", userId).eq("platform", signal.platform).eq("revision", existing.revision).select("revision");
    if (updateError) throw unavailable();
    if ((moved || []).length) return;
    // A concurrent report moved the record first: merge again against it.
  }
  throw unavailable();
}

/**
 * Play's installId: one association per account and installation, kept while
 * the account exists (deletion cascades and purges it), retired beyond the
 * MAX_INSTALLS_PER_ACCOUNT most recently seen. A report without an installId
 * (an error, another device's report) never removes one.
 */
async function rememberInstall(db, userId, installId, receivedAt) {
  const { error } = await db.from(INSTALLS).upsert({ user_id: userId, provider_install_id: installId, last_seen_at: receivedAt },
    { onConflict: "user_id,provider_install_id" });
  if (error) throw unavailable();
  const { data: older, error: readError } = await db.from(INSTALLS).select("provider_install_id").eq("user_id", userId)
    .order("last_seen_at", { ascending: false }).order("provider_install_id", { ascending: true })
    .range(MAX_INSTALLS_PER_ACCOUNT, MAX_INSTALLS_PER_ACCOUNT + 99);
  if (readError) throw unavailable();
  if ((older || []).length) {
    const { error: retireError } = await db.from(INSTALLS).delete().eq("user_id", userId).in("provider_install_id", older.map((row) => row.provider_install_id));
    if (retireError) throw unavailable();
  }
}

/** Whether a store has answered with age evidence (a band, or "verification required"). */
function storeHasAnswered(status) {
  return (status.signals || []).some((s) => s.band !== null || s.status === "verification_required");
}

export async function recordAgeSignal({ userId, signal }, { db = supabase, now = new Date() } = {}) {
  const receivedAt = now.toISOString();
  await mergeIntoRecord(db, userId, signal, receivedAt);
  if (signal.platform === "android" && signal.installId) await rememberInstall(db, userId, signal.installId, receivedAt);
  const status = await readEffectiveAgeStatus(userId, { db, now });
  let held = status.held;
  // PS-AGE-API-031 part 2b: a restricted status binds through the legal
  // eligibility hold (requireAuth, the session guard and push already enforce
  // it). Only an operator's review lifts it; a later signal never does.
  if (status.restricted) {
    await holdForAge(db, userId, holdReason(status));
    held = true;
  } else if (held && status.heldReason === UNRECORDED_SIGNAL_REASON && storeHasAnswered(status) && status.minorMode === true) {
    // The one hold a report may lift: the one a sign-up was CREATED with
    // because its store signal added protection, once a stored store answer
    // keeps the account protected (16-17 or verification required). An adult
    // answer leaves it for the operator's review (the iMac's review of 7d5d944b, C).
    held = !(await releaseUnrecordedSignalHold(db, userId));
  }
  return { ok: true, ageStatus: { band: status.band, minorMode: status.minorMode, restricted: status.restricted || held, refused: status.refused,
    consentRevoked: status.consentRevoked, verificationRequired: status.verificationRequired } };
}

/** The hold reason for a restricted status (migration 09 adds the store reasons). */
export function holdReason(status) {
  if (status.refused) return status.decidedBy === "birthday" ? "self_declared_under_16" : "store_signal_under_16";
  return "store_consent_revoked";
}

async function holdForAge(db, userId, reason) {
  const { error } = await db.rpc("hold_account_eligibility_v1", { p_user_id: userId, p_reason: reason });
  // The signal is stored, but the account is not yet held: answer 503 so the
  // app re-sends (each launch); never report success for an unapplied hold.
  if (error) throw fail(503, "age_hold_unavailable", "The age signal could not be applied");
}

async function releaseUnrecordedSignalHold(db, userId) {
  const { data, error } = await db.rpc("release_store_signal_unrecorded_hold_v1", { p_user_id: userId });
  // The signal is stored; the account stays held until a re-send releases it.
  if (error) throw fail(503, "age_hold_unavailable", "The age signal could not be applied");
  return data === true;
}

/** One submission's ceiling (Play lists a revocation for 90 days). */
export const MAX_REVOCATIONS_PER_SUBMIT = 5000;

/**
 * The exact id set an execution intent binds: unique valid ids, sorted, one
 * per line (rora-admin-portal/src/lib/storeRevocations.js builds the same text).
 */
export function installIdsDigestInput(installIds) {
  return [...new Set((installIds || []).filter((id) => typeof id === "string" && PLAY_INSTALL_ID.test(id)))].sort().join("\n");
}
export function installIdsDigest(installIds) {
  return crypto.createHash("sha256").update(installIdsDigestInput(installIds)).digest("hex");
}

/**
 * Play's revoked-app-approval list (installIds; Play Console CSV, O-15 for the
 * console access): mark the matching Android signals' consent revoked and hold
 * each account. Counts out, never ids. Every account is attempted; any failed
 * hold fails the run with the counts, so the operator re-runs it (idempotent).
 */
export async function applyPlayRevocations(installIds, { db = supabase } = {}) {
  const ids = [...new Set((installIds || []).filter((id) => typeof id === "string" && PLAY_INSTALL_ID.test(id)))];
  const accounts = await installAccountsForRevocation(ids, { db });
  if (!accounts.length) return { submitted: ids.length, matched: 0, held: 0 };
  // Sticky: no later report clears it (mergeAgeSignal); an operator does. Each
  // record is revised under the same revision check every report uses, so a
  // report that read the record before the revocation re-merges against it
  // (the iMac's review of 7d5d944b, A). All are recorded before any hold.
  for (const userId of accounts) await revokeOnRecord(db, userId);
  let held = 0;
  for (const userId of accounts) {
    try { await holdForAge(db, userId, "store_consent_revoked"); held += 1; } catch { /* counted below */ }
  }
  if (held < accounts.length) {
    throw Object.assign(fail(503, "revocation_hold_incomplete", "Some revoked accounts could not be held"), { submitted: ids.length, matched: accounts.length, held });
  }
  return { submitted: ids.length, matched: accounts.length, held };
}

/**
 * Mark one account's Android record revoked: the same read, revise and
 * write-under-revision loop as mergeIntoRecord. An account with a kept
 * installation but no record yet gets one holding only the revocation.
 */
async function revokeOnRecord(db, userId) {
  for (let attempt = 0; attempt < MERGE_ATTEMPTS; attempt += 1) {
    const { data: existing, error } = await db.from(SIGNALS).select("consent_status,revision")
      .eq("user_id", userId).eq("platform", "android").maybeSingle();
    if (error) throw fail(503, "age_signal_unavailable", "Revocations could not be recorded");
    if (!existing) {
      const now = new Date().toISOString();
      const { error: insertError } = await db.from(SIGNALS).insert({ user_id: userId, platform: "android", source: "google_play_age_signals",
        status: "unavailable", observed_at: now, received_at: now, last_report_status: "unavailable", consent_status: "revoked", revision: 1 });
      if (!insertError) return;
      if (String(insertError.code) === "23505") continue;
      throw fail(503, "age_signal_unavailable", "Revocations could not be recorded");
    }
    if (existing.consent_status === "revoked") return;
    const { data: moved, error: updateError } = await db.from(SIGNALS).update({ consent_status: "revoked", revision: Number(existing.revision) + 1 })
      .eq("user_id", userId).eq("platform", "android").eq("revision", existing.revision).select("revision");
    if (updateError) throw fail(503, "age_signal_unavailable", "Revocations could not be recorded");
    if ((moved || []).length) return;
  }
  throw fail(503, "age_signal_unavailable", "Revocations could not be recorded");
}

/**
 * Revocation correlation (Play's "Revoked app approvals" list names installIds,
 * never accounts): every account with a kept association to one of these
 * installations, whichever device reported last. Ids in, account ids out; the
 * ids are never logged or returned.
 */
export async function installAccountsForRevocation(installIds, { db = supabase } = {}) {
  const ids = [...new Set((installIds || []).filter((id) => typeof id === "string" && PLAY_INSTALL_ID.test(id)))];
  if (!ids.length) return [];
  const { data, error } = await db.from(INSTALLS).select("user_id").in("provider_install_id", ids);
  if (error) throw fail(503, "age_signal_unavailable", "Revocation correlation is unavailable");
  return [...new Set((data || []).map((row) => Number(row.user_id)))];
}
