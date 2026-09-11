// RORA CONTROL PLANE — Phase 4. USER ERASURE.
//
// The most destructive operation in the registry, and the one whose migration
// buys the most.
//
// ─── WHY THIS ONE IS WORTH MIGRATING DESPITE BEING IRREVERSIBLE ─────────────
//
// The instinct is that an irreversible operation should be touched least. The
// opposite is true here, and the reason is the RPC:
//
//     erase_user_cascade  is a single atomic database transaction.
//
// Atomicity is what makes the effect state KNOWABLE. Almost every other
// dangerous operation can fail with an effect half-applied, which is why the
// two-axis run model exists at all. This one cannot: either the transaction
// committed and the user is gone, or it raised and nothing was deleted. So the
// engine can say `failed_before_effect` and mean it, and `completed` can rest
// on a read-back rather than on the call returning.
//
// Phase 1 left the audit here fire-and-forget. Migrating makes it REQUIRED —
// for the single operation where "we deleted a person's account and cannot
// prove who authorised it" is the worst sentence the console could produce.

import { supabase } from "../../shared/db.js";

export async function executeEraseUser({ params = {} } = {}) {
  const userId = Number(params.userId);
  if (!Number.isInteger(userId) || userId <= 0) {
    throw Object.assign(new Error("A numeric user id is required."), {
      status: 400, code: "user_id_required", preEffect: true,
    });
  }

  const { data, error } = await supabase.rpc("erase_user_cascade", { p_user_id: userId });
  if (error) {
    // The RPC raised, so the transaction rolled back and NOTHING was deleted.
    // `preEffect` is the flag the engine reads to record `failed_before_effect`
    // rather than the honest-but-weaker `effect_possible`, and it is only
    // legitimate here because the atomicity guarantee is real.
    throw Object.assign(new Error(error.message), {
      status: error.message?.includes("not found") ? 404 : 500,
      code: "erase_user_failed",
      preEffect: true,
    });
  }

  return {
    userId: String(userId),
    username: data?.username || null,
    subAccountsErased: data?.sub_accounts_erased || 0,
    postsErased: data?.posts_erased || 0,
    boardsErased: data?.boards_erased || 0,
  };
}

/**
 * Verify by looking for the user.
 *
 * A `completed` erase must mean the row is gone, not that the RPC returned.
 * `PGRST116`/no-row is the success case here, which is why the read is written
 * as `maybeSingle` and judged on `data` rather than on `error`.
 */
export async function verifyEraseUser({ params }) {
  try {
    const { data, error } = await supabase
      .from("rora").select("id").eq("id", Number(params.userId)).maybeSingle();
    if (error) {
      return { outcome: "inconclusive", evidence: { error: error.message, note: "The user table could not be re-read." } };
    }
    return data
      ? { outcome: "failed", evidence: { userId: String(params.userId), stillPresent: true } }
      : { outcome: "verified", evidence: { userId: String(params.userId), stillPresent: false } };
  } catch (error) {
    return { outcome: "inconclusive", evidence: { error: error?.message || String(error) } };
  }
}

// ════════════════════════════════════════════════════════════════════════════
// CLOSURE PHASE — TEMPORARY USER RESTRICTION
// ════════════════════════════════════════════════════════════════════════════
//
// Phase 4 declared this operation and refused to migrate it. The refusal was
// correct and the blocker was real: `sensitive_mutation` demands a bound
// execution intent, and a moderator performing twenty restrictions in a shift
// cannot complete twenty password+TOTP step-ups.
//
// The closure pass resolved it by classifying the action rather than by
// weakening the level — see `RISK_LEVEL.MODERATED_SUBJECT_MUTATION`. What the
// migration buys, measured against the Phase 1 route it replaces:
//
//     Phase 1              tier gate · best-effort audit · moderation event
//                          · session revocation
//     After migration      tier gate · REQUIRED REASON · DURABLE RUN BEFORE
//                          EFFECT · REQUIRED DURABLE AUDIT (refuses on failure)
//                          · REQUIRED VERIFICATION read back from the
//                          enforcement point · RECONCILIATION on uncertainty
//                          · evidence correlation across five stores
//
// Strictly stronger on five axes and weaker on none. That is the invariant the
// closure brief demanded, and it is why this is a migration rather than a
// relaxation.

import * as repository from "../../moderationArch/moderation/repository.js";
import {
  DECISION_STATES,
  MOD_EVENT_TYPES,
  VISIBILITY_STATES,
} from "../../moderationArch/shared/contracts.js";
import { recordPrivilegedEvent } from "../../moderationArch/shared/audit.js";
import { assertCan } from "../../moderationArch/privilege/privilegePolicyGate.js";
import { logger } from "../../shared/logger.js";

const MIN_HOURS = 1;
const MAX_HOURS = 365 * 24;

function normalizeHours(value) {
  return Math.max(MIN_HOURS, Math.min(MAX_HOURS, Number.parseInt(value, 10) || 24));
}

/** >24h is a materially different decision, and Phase 1 already said so. */
function actionForDuration(hours) {
  return hours > 24 ? "temp_restrict_user_long" : "temp_restrict_user_short";
}

export function previewRestrictUser(params = {}) {
  const durationHours = normalizeHours(params.durationHours ?? params.duration);
  return {
    userId: String(params.userId ?? ""),
    durationHours,
    restrictedUntil: new Date(Date.now() + durationHours * 3_600_000).toISOString(),
    action: actionForDuration(durationHours),
    reasonCodes: normalizeReasons(params.reasons),
    effect:
      "Writes the suspension state main-user authentication enforces, and revokes this user's live sessions. "
      + "Reversible by lifting the restriction; nothing is deleted.",
  };
}

function normalizeReasons(reasons) {
  return Array.isArray(reasons) && reasons.length ? reasons.slice(0, 8).map(String) : ["other"];
}

/**
 * Restrict one user, temporarily.
 *
 * The order inside is load-bearing and matches the Phase 1 route exactly: the
 * suspension state is written FIRST and the sessions are revoked second.
 * Revoking first would log the user out while they were still permitted to log
 * straight back in — a gap of exactly the width of the second write.
 */
export async function executeRestrictUser({ legacyActor, params = {}, ctx = {} }) {
  const userId = String(params.userId ?? "").trim();
  if (!userId) {
    throw Object.assign(new Error("A user id is required."), {
      status: 400, code: "user_id_required", preEffect: true,
    });
  }
  const durationHours = normalizeHours(params.durationHours ?? params.duration);

  // The long-duration action, asserted separately. The engine already checked
  // `temp_restrict_user_short` — the floor — and this preserves Phase 1's
  // distinction so that if the two actions' tiers ever diverge, the longer
  // restriction is refused here rather than silently permitted.
  if (durationHours > 24) {
    assertCan(legacyActor, "temp_restrict_user_long", { ipAddress: ctx.ipAddress, sessionId: ctx.sessionId });
  }

  const restrictedUntil = new Date(Date.now() + durationHours * 3_600_000).toISOString();
  const reasonCodes = normalizeReasons(params.reasons);

  await repository.upsertSubjectState({
    subjectType: "user_profile",
    subjectId: userId,
    originArchitecture: "main",
    ownerUserId: Number(userId),
    visibilityState: VISIBILITY_STATES.REMOVED,
    decisionState: DECISION_STATES.ACTIONED,
    reasonCodes,
    actionedBy: legacyActor?.id ?? null,
    metadata: {
      ban_type: "suspension",
      restriction_kind: "temporary_access_block",
      suspended_until: restrictedUntil,
    },
  });

  const sessionRevocation = await revokeSessions(userId);

  // The moderation-domain event. Best-effort exactly as in Phase 1: the
  // control-plane audit is the required record, and this is the moderation
  // timeline's copy. Making it fatal would let a moderation-store hiccup
  // refuse a restriction whose effect had already been applied.
  recordPrivilegedEvent({
    subjectType: "user_profile",
    subjectId: userId,
    eventType: MOD_EVENT_TYPES.ACCOUNT_RESTRICTED,
    actor: legacyActor,
    newState: { visibility: VISIBILITY_STATES.REMOVED, decision: DECISION_STATES.ACTIONED },
    reasonCodes,
    ipAddress: ctx.ipAddress,
    sessionId: ctx.sessionId,
  }).catch((err) => logger.error({ err, context: "controlPlane" }, "moderation event write failed after restriction"));

  return {
    userId,
    restricted: true,
    durationHours,
    restrictedUntil,
    action: actionForDuration(durationHours),
    reasonCodes,
    ...sessionRevocation,
  };
}

async function revokeSessions(userId) {
  try {
    const { data, error } = await supabase.rpc("revoke_user_sessions", { p_user_id: Number(userId) });
    if (error) throw error;
    return { sessionsRevoked: data ?? 0, sessionRevocationFailed: false };
  } catch (error) {
    // NOT fatal, and not silent. The suspension state is already written and is
    // what authentication enforces; a failed revocation means live sessions
    // survive until they expire, which the verifier reports rather than hides.
    logger.error({ err: error, userId, context: "controlPlane" }, "session revocation failed after restriction");
    return { sessionsRevoked: null, sessionRevocationFailed: true };
  }
}

/**
 * Verify by reading back THE ENFORCEMENT POINT, not the write.
 *
 * `moderated_subject_mutation` requires verification, and the only verification
 * worth the name here answers "is this person actually locked out?" — which is
 * a question about the row main-user authentication consults, not about whether
 * an upsert returned. So the verifier re-reads the subject state and checks the
 * three facts that together mean "restricted": the visibility state, the
 * decision state, and a `suspended_until` still in the future.
 *
 * A failed session revocation makes the result INCONCLUSIVE rather than
 * verified: the account is restricted, but existing sessions may still be
 * carrying it, and that uncertainty belongs in an operator's open-runs list.
 */
export async function verifyRestrictUser({ params, result }) {
  try {
    const state = await repository.getSubjectState("user_profile", String(params.userId ?? result?.userId ?? ""));
    if (!state) {
      return { outcome: "failed", evidence: { userId: String(params.userId), reason: "no_subject_state_after_write" } };
    }
    const suspendedUntil = state.metadata?.suspended_until ?? null;
    const enforced = state.visibility_state === VISIBILITY_STATES.REMOVED
      && state.decision_state === DECISION_STATES.ACTIONED
      && Boolean(suspendedUntil)
      && new Date(suspendedUntil).getTime() > Date.now();

    if (!enforced) {
      return {
        outcome: "failed",
        evidence: {
          userId: String(params.userId),
          visibilityState: state.visibility_state,
          decisionState: state.decision_state,
          suspendedUntil,
        },
      };
    }
    if (result?.sessionRevocationFailed) {
      return {
        outcome: "inconclusive",
        evidence: {
          userId: String(params.userId),
          restricted: true,
          suspendedUntil,
          note: "The restriction is enforced, but this user's live sessions could not be revoked and may persist until they expire.",
        },
      };
    }
    return {
      outcome: "verified",
      evidence: {
        userId: String(params.userId),
        restricted: true,
        suspendedUntil,
        sessionsRevoked: result?.sessionsRevoked ?? null,
      },
    };
  } catch (error) {
    return { outcome: "inconclusive", evidence: { error: error?.message || String(error) } };
  }
}
