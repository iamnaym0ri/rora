import crypto from "node:crypto";
import { supabase } from "../../shared/db.js";
import { AGE_STATUS_COLUMNS, readAgeStatus } from "../contracts/ageRepresentation.js";
import { effectiveAgeStatus, PLAY_INSTALL_ID } from "../contracts/storeAgeSignal.js";

/**
 * PS-AGE-API-031: store the device's latest store age signal (one row per
 * account and platform) and answer the account's effective age status under
 * the lowest-age rule. Contract: contracts/age-signal-contract.json.
 */
// The rule's inputs. provider_install_id is deliberately NOT here: it is read
// only by installAccountsForRevocation(), never on a request path.
const SIGNAL_COLUMNS = "platform,source,status,lower_bound,upper_bound,provenance,consent_status,observed_at,age_range_source,significant_change_status,significant_change_approved_on";

function fail(status, code, message) { return Object.assign(new Error(message), { status, code }); }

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
    db.from("rora").select(AGE_STATUS_COLUMNS).eq("id", userId).maybeSingle(),
    db.from("account_age_signals").select(SIGNAL_COLUMNS).eq("user_id", userId),
  ]);
  if (accountError || (signalError && !signalTableMissing(signalError))) throw fail(503, "age_status_unavailable", "Age status is unavailable");
  if (!account) throw fail(404, "account_not_found", "Account not found");
  return effectiveAgeStatus({ birthdayStatus: readAgeStatus(account, now), signals: (rows || []).map(signalFromRow) });
}

export async function recordAgeSignal({ userId, signal }, { db = supabase, now = new Date() } = {}) {
  const { error } = await db.from("account_age_signals").upsert({
    user_id: userId, platform: signal.platform, source: signal.source, status: signal.status,
    lower_bound: signal.lowerBound ?? null, upper_bound: signal.upperBound ?? null,
    provenance: signal.provenance ?? null, consent_status: signal.consentStatus ?? null,
    observed_at: signal.observedAt, received_at: now.toISOString(), app_version: signal.appVersion ?? null,
    // Google Play Age Signals 0.0.4 (android only; the schema and the table refuse them elsewhere).
    age_range_source: signal.ageRangeSource ?? null,
    significant_change_status: signal.significantChangeStatus ?? null,
    significant_change_approved_on: signal.significantChangeApprovalDate ?? null,
    // Replaced by every new signal: the latest install for this account only.
    provider_install_id: signal.installId ?? null,
  }, { onConflict: "user_id,platform" });
  if (error) throw fail(503, "age_signal_unavailable", "The age signal could not be recorded");
  const status = await readEffectiveAgeStatus(userId, { db, now });
  // PS-AGE-API-031 part 2b: a restricted status binds through the legal
  // eligibility hold (requireAuth, the session guard and push already enforce
  // it). Only an operator's review lifts it; a later signal never does.
  if (status.restricted) await holdForAge(db, userId, holdReason(status));
  return { ok: true, ageStatus: { band: status.band, minorMode: status.minorMode, restricted: status.restricted, refused: status.refused,
    consentRevoked: status.consentRevoked, verificationRequired: status.verificationRequired } };
}

/** The hold reason for a restricted status (migration 09 adds the two store reasons). */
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
  const { error } = await db.from("account_age_signals").update({ consent_status: "revoked" })
    .eq("platform", "android").in("provider_install_id", ids);
  if (error) throw fail(503, "age_signal_unavailable", "Revocations could not be recorded");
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
 * Revocation correlation (Play's "Revoked app approvals" list names installIds,
 * never accounts): the accounts whose latest Android signal carries one of
 * these ids. Ids in, account ids out; the ids are never logged or returned.
 * The revocation flow that uses it (marking consent revoked) follows with O-15.
 */
export async function installAccountsForRevocation(installIds, { db = supabase } = {}) {
  const ids = [...new Set((installIds || []).filter((id) => typeof id === "string" && PLAY_INSTALL_ID.test(id)))];
  if (!ids.length) return [];
  const { data, error } = await db.from("account_age_signals").select("user_id")
    .eq("platform", "android").in("provider_install_id", ids);
  if (error) throw fail(503, "age_signal_unavailable", "Revocation correlation is unavailable");
  return [...new Set((data || []).map((row) => Number(row.user_id)))];
}
