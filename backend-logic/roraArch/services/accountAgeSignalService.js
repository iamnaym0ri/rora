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
  return { ok: true, ageStatus: { band: status.band, minorMode: status.minorMode, restricted: status.restricted, refused: status.refused,
    consentRevoked: status.consentRevoked, verificationRequired: status.verificationRequired } };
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
