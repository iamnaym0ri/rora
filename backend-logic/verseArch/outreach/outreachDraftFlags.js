// =====================================================================
// Outreach drafts — the feature flag and the operator gate (Track A / A2a)
// =====================================================================
//
// RORA_OUTREACH_DRAFTS_ENABLED — server-side, DEFAULT OFF, read on every call
// (the `verseArch/configCore/rolloutFlags.js` pattern: only "1", "true" or
// "on" enable it). Off means no behaviour change anywhere: every draft route
// falls through to whatever answered that path before, draft mode is ignored
// by the generate route, and the exclusion guard makes no query.
//
// RORA_OUTREACH_OPERATOR_USER_IDS — the operator allowlist, a comma-separated
// list of Rora user ids. Server-side only; never a VITE_* variable, and a
// frontend flag is never authorization.
//
// WHY AN ALLOWLIST AND NOT A PRIVILEGE (brief A2a R2, reported): the privilege
// system (`moderationArch/privilege/*`) authenticates a SEPARATE principal —
// its own login, TOTP, cookie scoped to the portal path — and grants actions by
// tier (mod/admin/root), not per account. The only bridge to a normal user,
// `privileged_accounts.linked_user_id`, is null on the live root account and
// has no edit path. Carrying `manage_outreach_drafts` there would need a
// production data write, would grant every account at that tier, and would
// make the main app trust a portal identity without its TOTP. An explicit,
// server-side user-id allowlist is the smaller and more honest gate.

export const OUTREACH_DRAFTS_FLAG = "RORA_OUTREACH_DRAFTS_ENABLED";
export const OUTREACH_OPERATOR_IDS_ENV = "RORA_OUTREACH_OPERATOR_USER_IDS";

export function outreachDraftsEnabled(env = process.env) {
  const value = String(env[OUTREACH_DRAFTS_FLAG] || "").trim().toLowerCase();
  return value === "1" || value === "true" || value === "on";
}

export function outreachOperatorIds(env = process.env) {
  return new Set(
    String(env[OUTREACH_OPERATOR_IDS_ENV] || "")
      .split(",")
      .map((entry) => Number(entry.trim()))
      .filter((id) => Number.isInteger(id) && id > 0),
  );
}

export function isOutreachOperator(userId, env = process.env) {
  const id = Number(userId);
  return Number.isInteger(id) && id > 0 && outreachOperatorIds(env).has(id);
}

/** Flag on AND the caller is on the allowlist. The one predicate routes use. */
export function canManageOutreachDrafts(userId, env = process.env) {
  return outreachDraftsEnabled(env) && isOutreachOperator(userId, env);
}
