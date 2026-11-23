import * as deletionVerification from "./deletionVerificationService.js";
import { getPostReviewSnapshot, decideReviewedPost } from "./reviewedPostService.js";
import { executeReviewedErasure } from "./reviewedErasureService.js";
import * as deletionReview from "./accountDeletionReviewService.js";
import * as takedownRequests from "../../roraArch/services/takedownRequestService.js";
import { findIdenticalCopies, parseNamedSubjects, removeTakedownContent, resolveTakedownSubjectOwner,
  TAKEDOWN_REASON_CODES, parseManualResolved, parseWithdrawals } from "./takedownCopyRemoval.js";
import * as heldTexts from "../textSafety/heldTextService.js";
import { dispatchHeldRelease } from "../textSafety/heldTextRelease.js";
import { auditedChange } from "./auditedChange.js";
import * as accountAgeSignals from "../../roraArch/services/accountAgeSignalService.js";
import { runCaseNoteTask, CASE_NOTES_APPROVED, CASE_NOTES_NOTICE } from "./caseNoteService.js";
import { lookupTaskContact, CONTACT_LOOKUP_APPROVED } from "./contactAccessService.js";
import {
  describeAdmissionMediaReview,
  describeSubjectMediaReview,
  serveAdmissionMediaForReview,
  serveSubjectMediaForReview,
} from "./subjectMediaReviewService.js";
import {
  DECISION_CAPABILITY,
  HELD_MEDIA_SUBJECT_TYPES,
  HELD_MEDIA_VIEWS,
  decideHeldMedia,
  getHeldMedia,
  listHeldMedia,
} from "../mediaSafety/heldMediaService.js";
import {
  describeClassification,
  isClassification,
  isLowering,
  parsePostId,
  readPostClassification,
  setPostClassification,
} from "./contentClassificationService.js";
/**
 * Privilege Router — Hidden Portal API
 *
 * All privileged API endpoints for the moderation review queue,
 * account management, policy management, and emergency controls.
 *
 * Mounted at /p/:portalToken — path is a server-side secret.
 * Every route goes through privilegeSessionMiddleware except login/csrf.
 */

import { Router } from "express";
import crypto from "crypto";
import privilegeSessionMiddleware, { cookieOptions, getCookieName } from "./privilegeSessionMiddleware.js";
import { revokeAccountSessionCache } from "../../roraArch/services/sessionCache.js";
import * as authService from "./privilegeAuthService.js";
import * as managementService from "./privilegeManagementService.js";
import * as accountModel from "./privilegeAccountModel.js";
import * as auditService from "./privilegeAuditService.js";
import * as childSafety from "./childSafetyCaseService.js";
import * as emergencyService from "./emergencyService.js";
import { assertCan, getAvailableActions, canDo } from "./privilegePolicyGate.js";
import * as repository from "../moderation/repository.js";
import { childSafetyReasonCodes, countReportsByReason, describeChildSafetyReports, describeReportContexts,
  resolveReportSubjectOwner } from "../moderation/reportContext.js";
import * as policyService from "../moderation/policyService.js";
import { recordPrivilegedEvent } from "../shared/audit.js";
import { getSubjectAuditTrail } from "../shared/audit.js";
import { fetchAndNormalize } from "../moderation/subjectNormalizer.js";
import { projectMediaDeep } from "../../mediaArch/mediaProjection.js";
import { invalidateEmergencyCache } from "../emergencyMiddleware.js";
import * as bugReportService from "../bugReport/bugReportService.js";
import * as feedbackService from "../feedback/feedbackService.js";
import * as intelligenceMutations from "../../intelligenceArch/policy/policyMutations.mjs";
import * as appealService from "../appeals/appealService.js";
import {
  applySeedAssetModerationAction,
  buildSeedAssetAuditState,
  isSeedAssetSubjectType,
  restoreSeedAssetModerationAction,
} from "./seedAssetModerationService.js";
import {
  cleanupSelfVerseTargetOnModeration,
  resolveVerseRecipeKeyLazy,
} from "../../verseArch/discoveryLoop/discoveryLoopModerationCleanup.js";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import {
  resolveSignupMode,
  getSignupModeOverride,
  setSignupMode,
  resolveWaitlistUrl,
  getWaitlistUrlOverride,
  setWaitlistUrl,
  resolveBackerClaimMode,
  getBackerClaimModeOverride,
  setBackerClaimMode,
  resolveEmailSenderMode,
  getEmailSenderModeOverride,
  setEmailSenderMode,
} from "../../roraArch/contracts/systemSettings.js";
import * as adminOpsService from "../../roraArch/services/adminOpsService.js";
import * as audienceMetricsService from "../../roraArch/services/audienceMetricsService.js";
import * as platformGrowthService from "../../roraArch/services/platformGrowthService.js";
import * as uptimeService from "../../roraArch/services/uptimeService.js";
import { DEFAULT_INACTIVE_AFTER_DAYS } from "../../roraArch/contracts/audienceMetrics.js";
import * as executionIntentService from "./executionIntentService.js";
import * as opsRunLedger from "./opsRunLedgerService.js";
import * as privilegeSafety from "./privilegeSafetyGuard.js";
import {
  SAFETY_OPERATOR_TIER,
  assertMayDecideSubject,
  preserveRestrictedCodes,
  readOpenChildSafetyCases,
  recordDecisionAudit,
  validateHumanReasonCodes,
} from "./moderationDecisionGuard.js";
import { admissionMarkerOf, decideHeldAdmission, HUMAN_DECISIONS } from "../mediaSafety/humanAdmissionDecision.js";
import { wakeMediaReleaseDrainer } from "../../roraArch/services/mediaReleaseDrainer.js";
import opsRouter from "./router/opsRouter.js";
import privStreamRouter, { notifyPrivilegedChange } from "./privStreamRouter.js";
import { PRIV_TOPIC } from "./privStreamContract.js";
import supportServicesRouter from "./router/supportServicesRouter.js";
import controlPlaneRouter from "./router/controlPlaneRouter.js";
// PHASE 2 — the Control-Plane Core. Three representative routes below now run
// their lifecycle through the engine instead of hand-writing it; every other
// route is unchanged Phase 1 code.
import { actorFromPrivilegedRequest } from "../../controlPlaneArch/actor.js";
import { listSystems } from "../../controlPlaneArch/systemRegistry.js";
import { discoverOperations, executeOperation, previewOperation } from "../../controlPlaneArch/operationEngine.js";
import { inspectConfirmationBlast, inspectReopenBlast } from "../../controlPlaneArch/adapters/fulfillmentAdapter.js";
import { MATCH_MODE, escapeLikePattern, matchesRegistryTerm, parseUserQuery } from "./privSearchContract.js";
import { endAccountStreams } from "../../realtimeArch/realtimeSessions.js";
import { revokeAccountLinks } from "../../roraArch/services/accountDevices.js";
import {
  ACTOR_TIER_VOCABULARY,
  AUDIT_ACTION_VOCABULARY,
  AUDIT_TARGET_VOCABULARY,
  QUEUE_ORIGIN_VOCABULARY,
  QUEUE_SORT_VOCABULARY,
  describePage,
  parseEnum,
  parseIdentifier,
  parseInstant,
  parsePage,
} from "./privQueryContract.js";
import {
  POLICY_FIELD_SPEC,
  diffPolicyConfig,
  validatePolicyConfig,
  validatePolicyVersionLabel,
} from "../moderation/policyContract.js";
import {
  PRIV_AUDIT_ACTIONS,
  PRIV_AUDIT_TARGETS,
  VISIBILITY_STATES,
  DECISION_STATES,
  MOD_EVENT_TYPES,
  REPORT_STATUSES,
  APPEAL_STATUSES,
  PRIVILEGE_TIERS,
  BUG_SEVERITY_LEVELS,
  BUG_STATUSES,
  NOTIFICATION_TYPES,
  SUBJECT_TYPES,
  ALL_SUBJECT_TYPES,
  ALL_REASON_CODES,
  EMITTED_REASON_CODES,
  hasRestrictedChildSafetyCode,
  isTierAtLeast,
} from "../shared/contracts.js";

const router = Router();

// ─── Fulfillment bulk-action rate limits ────────────────────────────
//
// Blast and batch endpoints trigger outbound emails or DB bulk inserts. A
// misclick, a refresh-loop, or a compromised session should not be able to
// replay them without a per-actor throttle. The rate limit is scoped to the
// privileged actor id so separate operators aren't starved by each other, and
// to the specific bucket so the three buckets don't contend for the same slot.
function makeBulkRateLimitMiddleware({ bucket, windowSec, limit }) {
  return async function bulkRateLimit(req, res, next) {
    try {
      const actorId = req.privilegedActor?.id;
      if (!actorId) {
        return res.status(401).json({ error: "No privileged actor on request" });
      }
      const decision = await rateLimitKeyed({
        key: `priv:bulk:${bucket}:actor:${actorId}`,
        windowSec,
        limit,
      });
      if (!decision.allowed) {
        const retrySec = Math.max(1, Math.ceil((decision.resetAt - Date.now()) / 1000));
        res.setHeader("Retry-After", String(retrySec));
        return res.status(429).json({
          code: "rate_limited",
          error: `Too many ${bucket} requests — retry in ${retrySec}s`,
        });
      }
      return next();
    } catch (err) {
      logger.error({ err, context: "privilegeRouter.rateLimit" }, "Bulk rate-limit check failed");
      // Fail-closed: if the limiter blows up, we'd rather block the action
      // than let a bulk email blast through unthrottled.
      return res.status(503).json({ error: "Rate limit unavailable" });
    }
  };
}

// Bucket budgets: conservative on purpose. Each bucket hits exactly one route.
const confirmationBlastLimiter = makeBulkRateLimitMiddleware({ bucket: "confirmation_blast", windowSec: 60, limit: 2 });
const reopenBlastLimiter = makeBulkRateLimitMiddleware({ bucket: "reopen_blast", windowSec: 60, limit: 2 });
const backerCodeGenerateLimiter = makeBulkRateLimitMiddleware({ bucket: "backer_code_generate", windowSec: 60, limit: 3 });

async function stepUpAttemptLimiter(req, res, next) {
  try {
    const actorId = req.privilegedActor?.id;
    const sessionId = req.privilegedSession?.id;
    if (!actorId || !sessionId) return res.status(401).json({ error: "No privileged session" });
    const decision = await rateLimitKeyed({
      key: `priv:step-up:actor:${actorId}:session:${sessionId}`,
      windowSec: 5 * 60,
      limit: 5,
    });
    if (decision.allowed) return next();

    const retrySec = Math.max(1, Math.ceil((decision.resetAt - Date.now()) / 1000));
    res.setHeader("Retry-After", String(retrySec));
    await auditService.recordAuditEventRequired({
      actorAccountId: actorId,
      actorTier: req.privilegedActor.tier,
      actionType: "step_up_auth_rate_limited",
      targetType: PRIV_AUDIT_TARGETS.SESSION,
      targetId: sessionId,
      payload: { retryAfterSeconds: retrySec, limit: 5, windowSeconds: 300 },
      ipAddress: req.ip,
      sessionId,
    });
    return res.status(429).json({
      code: "step_up_rate_limited",
      error: `Too many step-up attempts — retry in ${retrySec}s`,
    });
  } catch (error) {
    logger.error({ err: error, context: "privilegeRouter.stepUpRateLimit" }, "Step-up rate-limit check failed");
    return res.status(error.status || 503).json({
      code: error.code || "step_up_rate_limit_unavailable",
      error: "Step-up protection unavailable",
    });
  }
}

// 2.2.19k S3: a banned or suspended account's sessions end, and so do its
// device links (the account switch), so no device can switch back into it.
// The links end whatever the session revocation answered; that never throws.
async function revokeMainUserAccess(userId, context) {
  const outcome = await revokeMainUserSessions(userId, context);
  await revokeAccountLinks(userId, "account_restricted");
  return outcome;
}

async function revokeMainUserSessions(userId, context) {
  try {
    const { data, error } = await supabase.rpc("revoke_user_sessions", {
      p_user_id: Number(userId),
    });
    if (error) throw error;
    // The rows are gone in SQL; the Redis copies of their lookups end now too (never throws).
    await revokeAccountSessionCache(userId);
    // The deleted rows sign out every later request; the account's open
    // realtime streams are closed now too, rather than at their next check.
    endAccountStreams({ userId });
    logger.info({ userId, sessionsRevoked: data, context }, "Sessions revoked after user account action");
    return {
      sessionsRevoked: data ?? 0,
      sessionRevocationFailed: false,
    };
  } catch (err) {
    logger.error({ err, userId, context }, "Failed to revoke sessions after user account action");
    return {
      sessionsRevoked: null,
      sessionRevocationFailed: true,
    };
  }
}

// ─── CSRF for the portal ────────────────────────────────────────────

const PORTAL_CSRF_COOKIE = "priv_csrf";
const PORTAL_CSRF_HEADER = "x-priv-csrf-token";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function generateCsrfToken() {
  return crypto.randomBytes(32).toString("base64url");
}

// CSRF endpoint — no session required
router.get("/csrf", (req, res) => {
  const token = generateCsrfToken();
  res.cookie(PORTAL_CSRF_COOKIE, token, {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: req.baseUrl,
  });
  res.json({ ok: true, token });
});

// CSRF validation middleware for state-changing methods
function csrfCheck(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  const cookieVal = req.cookies?.[PORTAL_CSRF_COOKIE] || "";
  const headerVal = req.get(PORTAL_CSRF_HEADER) || "";

  if (!cookieVal || !headerVal) {
    return res.status(403).json({ code: "csrf_invalid", error: "CSRF token missing" });
  }

  const cookieBuf = Buffer.from(cookieVal);
  const headerBuf = Buffer.from(headerVal);

  if (cookieBuf.length !== headerBuf.length || !crypto.timingSafeEqual(cookieBuf, headerBuf)) {
    return res.status(403).json({ code: "csrf_invalid", error: "CSRF token invalid" });
  }

  next();
}

// ─── Auth Routes (no session required) ──────────────────────────────

router.post("/auth/login", csrfCheck, async (req, res) => {
  try {
    const { username, password, totpCode } = req.body;
    if (!username || !password || !totpCode) {
      await auditService.recordAuditEventRequired({
        actorKind: "unauthenticated",
        actorAccountId: null,
        actorTier: null,
        actionType: PRIV_AUDIT_ACTIONS.LOGIN_FAILED,
        targetType: PRIV_AUDIT_TARGETS.PRIVILEGED_ACCOUNT,
        payload: { username: username || null, reason: "missing_credentials" },
        ipAddress: req.ip || req.connection?.remoteAddress || "",
      });
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const ip = req.ip || req.connection?.remoteAddress || "";
    const ua = req.get("user-agent") || "";

    const result = await authService.authenticate({
      username,
      password,
      totpCode,
      ipAddress: ip,
      userAgent: ua,
    });

    // Set session cookie
    res.cookie(getCookieName(), result.sessionToken, cookieOptions());

    return res.json({
      account: result.account,
      tier: result.account.tier,
    });
  } catch (err) {
    return res.status(err.status || 401).json({ error: "Invalid credentials" });
  }
});

// ─── Everything below requires a valid privilege session ────────────

router.use(csrfCheck);
router.use(privilegeSessionMiddleware);

// R6 — the privileged live stream, mounted INSIDE the concealed portal base and
// behind the same session as everything else. It is a separate module with its
// own connection registry and its own authorization: a privileged session is a
// different principal from an ordinary user session, and `/rora/realtime` must
// never be able to deliver a privileged frame.
router.use(privStreamRouter);

// ─── Session Info ───────────────────────────────────────────────────

router.get("/auth/me", (req, res) => {
  res.json({
    account: req.privilegedActor,
    availableActions: getAvailableActions(req.privilegedActor.tier),
  });
});

router.post("/auth/logout", async (req, res) => {
  try {
    await authService.invalidateSession(req.privilegedSession.id);

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.LOGOUT,
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    res.clearCookie(getCookieName(), cookieOptions());
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: "Logout failed" });
  }
});

// ─── Step-Up Authentication ─────────────────────────────────────────

router.post("/auth/step-up", stepUpAttemptLimiter, async (req, res) => {
  try {
    const { password, totpCode } = req.body;
    const verified = await authService.verifyStepUp({
      accountId: req.privilegedActor.id,
      password,
      totpCode,
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    });

    if (!verified) {
      return res.status(401).json({ error: "Step-up verification failed" });
    }

    const { token, expiresAt } = await authService.issueStepUpToken(req.privilegedSession.id);
    const expiresIn = Math.max(1, Math.floor((expiresAt - Date.now()) / 1000));
    return res.json({ stepUpToken: token, expiresIn });
  } catch (err) {
    return res.status(500).json({ error: "Step-up verification failed" });
  }
});

// Consume the step-up token attached to this request (if any). The client
// only sends the token on a request that needs step-up, so consuming here
// matches intent: token present → consume. One-time use is enforced by the
// auth service when the hash matches.
async function reqContext(req) {
  const token = req.body?.stepUpToken || req.get("x-step-up-token") || "";
  const stepUpVerified = token
    ? await authService.consumeStepUpToken(req.privilegedSession.id, token)
    : false;
  return {
    ipAddress: req.ip,
    sessionId: req.privilegedSession.id,
    stepUpVerified,
  };
}

// ─── Action-bound execution authorization ──────────────────────────
//
// For action-bound flows the client does:
//   1. step-up → stepUpToken
//   2. POST /auth/execution-intent/issue with stepUpToken + action + scope
//   3. POST .../execute with intentToken + the same scope
//
// The execute route accepts only the resulting action-bound intent. A bare
// step-up token or password cannot authorize a destructive mutation.

router.post("/auth/execution-intent/issue", async (req, res) => {
  try {
    const ctx = await reqContext(req);
    if (!ctx.stepUpVerified) {
      return res.status(403).json({
        code: "step_up_required",
        error: "Step-up authentication required before issuing an execution intent",
      });
    }

    const { action, targetType = null, targetId = null, scope = {}, previewPayload } =
      req.body || {};
    if (!action || typeof action !== "string") {
      return res.status(400).json({ code: "intent_action_required", error: "action required" });
    }
    if (!privilegeSafety.requiresExecutionIntent(action)) {
      return res.status(400).json({
        code: "intent_not_applicable",
        error: "This action does not support execution intents",
      });
    }
    assertCan(req.privilegedActor, action, {
      ipAddress: ctx.ipAddress,
      sessionId: ctx.sessionId,
    });

    const { token, intentId, expiresAt } = await executionIntentService.issueIntent({
      actor: req.privilegedActor,
      session: req.privilegedSession,
      action,
      targetType,
      targetId,
      scope,
      previewPayload,
      ipAddress: ctx.ipAddress,
    });
    const expiresIn = Math.max(1, Math.floor((expiresAt - Date.now()) / 1000));
    return res.json({ intentToken: token, intentId, expiresIn });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// Consume an execution intent for an action.
//
// On success returns `{ ctx, intentId }`. There is no generic step-up or
// password-only mutation path.
// On failure responds to `res` and returns null — callers must early-return.
async function requireExecutionIntentOrStepUp(
  req,
  res,
  {
    action,
    targetType = null,
    targetId = null,
    scope = {},
    previewPayload,
  },
) {
  const ctx = {
    ipAddress: req.ip,
    sessionId: req.privilegedSession.id,
    stepUpVerified: false,
  };
  const intentToken = req.body?.intentToken || req.get("x-execution-intent") || "";
  if (intentToken) {
    try {
      const consumed = await executionIntentService.consumeIntent({
        plaintextToken: intentToken,
        actor: req.privilegedActor,
        session: req.privilegedSession,
        action,
        targetType,
        targetId,
        scope,
        previewPayload,
        ipAddress: ctx.ipAddress,
      });
      ctx.stepUpVerified = true; // intent implies a prior step-up
      return { ctx, intentId: consumed.intentId };
    } catch (err) {
      res.status(err.status || 403).json({
        error: err.message,
        code: err.code || "intent_denied",
        details: err.details || null,
      });
      return null;
    }
  }

  res.status(403).json({
    code: "execution_intent_required",
    error: "A fresh action-bound execution intent is required",
  });
  return null;
}

function readStrongApproval(req) {
  return {
    typedAck: String(req.body?.typedAck || req.body?.acknowledgement || "").trim(),
    reason: String(req.body?.reason || "").trim(),
  };
}

function requireStrongApproval(req, res, { typedAck, reasonRequired = true }) {
  const approval = readStrongApproval(req);
  if (typedAck && approval.typedAck.toUpperCase() !== String(typedAck).toUpperCase()) {
    res.status(400).json({
      code: "typed_ack_required",
      error: `Type ${typedAck} to confirm this privileged action`,
    });
    return null;
  }
  if (reasonRequired && !approval.reason) {
    res.status(400).json({ code: "reason_required", error: "Reason is required" });
    return null;
  }
  return approval;
}

// Authorize an appeal action.
// Admins/Roots with `action_appeal` can action any appeal.
// Mods with `action_appeal_own` can action only appeals on decisions they made.
async function assertAppealActionAuthority(actor, appealId) {
  if (canDo(actor, "action_appeal")) return;
  if (!canDo(actor, "action_appeal_own")) {
    throw Object.assign(new Error("Forbidden"), { status: 403 });
  }
  const { data: appeal, error } = await supabase
    .from("appeal_submissions")
    .select("subject_type, subject_id")
    .eq("id", appealId)
    .maybeSingle();
  if (error || !appeal) throw Object.assign(new Error("Appeal not found"), { status: 404 });
  const state = await repository.getSubjectState(appeal.subject_type, appeal.subject_id);
  if (!state || state.actioned_by !== actor.id) {
    throw Object.assign(new Error("Forbidden — appeal is not on a decision you authored"), { status: 403 });
  }
}

async function restoreContentWithScope({ actor, subjectType, subjectId, sessionId = null, note = "", restricted = false, ipAddress = null }) {
  // The tier gate is applied once, by the route, for BOTH subject branches
  // (C-7). This helper keeps the ownership delegation only.
  //
  // Ownership and cross-tier restrictions are the repository's: root restores
  // anything, admin cannot restore an admin or root decision, a mod restores
  // only its own. That is the rule that decides the outcome, and it has always
  // applied to the seed-asset path too.
  //
  // An admission-held subject is made visible only by the database's release
  // path, so after the scope check its restore is a human release decision.
  let viaAdmission = false;
  const result = await repository.restoreSubject(subjectType, subjectId, {
    actorAccountId: actor.id,
    actorTier: actor.tier,
  }, {
    apply: async (prev) => {
      const marker = admissionMarkerOf(prev);
      if (!marker) {
        return repository.updateSubjectState(subjectType, subjectId, {
          visibility_state: VISIBILITY_STATES.VISIBLE,
          decision_state: DECISION_STATES.CLEAN,
          actioned_by: actor.id,
        });
      }
      const decision = await decideHeldAdmission({
        marker, decision: HUMAN_DECISIONS.CLEAR, actor, sessionId, note, ipAddress,
        restricted: restricted && isTierAtLeast(actor?.tier, PRIVILEGE_TIERS.ADMIN),
      });
      viaAdmission = true;
      if (decision.released) wakeMediaReleaseDrainer();
      return decision.subjectState || repository.getSubjectState(subjectType, subjectId);
    },
  });
  return { ...result, viaAdmission };
}

// ─── Guarded content decisions (media safety M10.1) ──────────────────
//
// One write path for clear / soft-hide / quarantine / remove on subjects that
// are neither posts (decide_reviewed_post_v1) nor seed assets. It applies the
// subject-aware guard's code preservation, and routes an admission-held subject
// through the database's human-decision function so a human clear has exactly
// the effects of an automated release (contract §3.4). A release never falls
// back to a direct write; a stricter decision may, when that function is not
// yet on the database, because the database admits stricter writes.
const CONTENT_DECISION_SHAPES = Object.freeze({
  clear: { visibility: VISIBILITY_STATES.VISIBLE, decision: DECISION_STATES.CLEAN, human: HUMAN_DECISIONS.CLEAR },
  "soft-hide": { visibility: VISIBILITY_STATES.SOFT_HIDDEN, decision: DECISION_STATES.ACTIONED, human: HUMAN_DECISIONS.HOLD },
  quarantine: { visibility: VISIBILITY_STATES.QUARANTINED, decision: DECISION_STATES.PENDING_REVIEW, human: HUMAN_DECISIONS.HOLD },
  remove: { visibility: VISIBILITY_STATES.REMOVED, decision: DECISION_STATES.ACTIONED, human: HUMAN_DECISIONS.REFUSE },
});

async function applyGuardedContentDecision({ actor, sessionId, action, subjectType, subjectId, prev, reasonCodes = [], note = "",
  restricted = false, ipAddress = null }) {
  const shape = CONTENT_DECISION_SHAPES[action];
  if (!shape) throw Object.assign(new Error("Invalid action"), { status: 400 });
  const marker = admissionMarkerOf(prev);
  if (marker) {
    try {
      // `restricted`: the guard already proved a safety operator is deciding a
      // restricted subject; the database re-checks the tier (restricted path).
      const result = await decideHeldAdmission({
        marker, decision: shape.human, actor, sessionId, reasonCodes, note, ipAddress,
        restricted: restricted && isTierAtLeast(actor?.tier, PRIVILEGE_TIERS.ADMIN),
      });
      if (result.released) wakeMediaReleaseDrainer();
      const updated = result.subjectState || await repository.getSubjectState(subjectType, subjectId);
      return { updated, viaAdmission: true, replayed: result.replayed };
    } catch (err) {
      if (!(err?.code === "admission_decision_unavailable" && action !== "clear")) throw err;
      logger.warn({ subjectType, action, context: "privilegeRouter.admissionDecision" },
        "Human media decision function unavailable; applying the stricter decision directly");
    }
  }
  const updates = action === "clear"
    ? {
      visibility_state: shape.visibility,
      decision_state: shape.decision,
      // Clear leaves actioned_by empty, so without this an automated result
      // from a job queued before the approval (a retry or a re-queued claim)
      // re-held what a person had just approved. The worker skips such jobs;
      // jobs queued later, for new content, are still screened.
      metadata: { ...(prev.metadata || {}), humanClearedAt: new Date().toISOString(), humanClearedBy: actor.id },
    }
    : {
      visibility_state: shape.visibility,
      decision_state: shape.decision,
      // A restricted child-safety code is never overwritten by a relabel.
      reason_codes: preserveRestrictedCodes(prev.reason_codes, reasonCodes),
      actioned_by: actor.id,
    };
  const updated = await repository.updateSubjectState(subjectType, subjectId, updates);
  return { updated, viaAdmission: false };
}

/** Fail-closed intent audit before a decision on a restricted child-safety subject. */
async function recordRestrictedDecisionIntent({ req, actionType, subjectType, subjectId, action }) {
  await recordDecisionAudit({
    actorAccountId: req.privilegedActor.id,
    actorTier: req.privilegedActor.tier,
    actionType,
    targetType: PRIV_AUDIT_TARGETS.CONTENT,
    targetId: `${subjectType}:${subjectId}`,
    payload: { phase: "authorized", restrictedChildSafety: true, action },
    ipAddress: req.ip,
    sessionId: req.privilegedSession?.id || null,
  }, { required: true });
}

function applyNoStoreHeaders(res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Cookie");
}

function buildModerationAuditState(modState, note = null) {
  return {
    visibility: modState?.visibility_state || null,
    decision: modState?.decision_state || null,
    note: note || null,
  };
}

// Fire-and-forget: neutralize a self-verse post's adaptive footprint (Phase 5
// Discovery Loop). A no-op for non-post / non-self-verse subjects. NEVER blocks
// or fails a moderation action — the ranker/KNN already exclude moderated
// targets at read time; this is write-time defense in depth.
function neutralizeSelfVerseAdaptiveFootprint(subjectType, subjectId, action) {
  cleanupSelfVerseTargetOnModeration(
    { subjectType, subjectId, action },
    { resolveRecipeKey: resolveVerseRecipeKeyLazy }
  ).catch((err) =>
    logger.warn({ err, subjectType, subjectId, action, context: "privilegeRouter" }, "self-verse adaptive cleanup failed (non-blocking)")
  );
}

function buildPrivilegeContentPayload({
  subjectType,
  previousState,
  newState,
  reasonCodes = [],
  note = null,
  extra = {},
}) {
  return {
    subjectType,
    previousState,
    newState,
    reasonCodes,
    note: note || null,
    ...extra,
  };
}

// ─── Verdict Chain Enrichment ────────────────────────────────────────

const VERDICT_EVENT_TYPES = new Set([
  MOD_EVENT_TYPES.CLEARED, MOD_EVENT_TYPES.SOFT_HIDDEN, MOD_EVENT_TYPES.QUARANTINED,
  MOD_EVENT_TYPES.REMOVED, MOD_EVENT_TYPES.RESTORED, MOD_EVENT_TYPES.AUTO_REMOVED,
  MOD_EVENT_TYPES.AUTO_QUARANTINED, MOD_EVENT_TYPES.AUTO_FLAGGED,
]);

function enrichVerdictChain(events) {
  const sorted = [...events].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  let seq = 0;

  const enriched = sorted.map((e, idx) => {
    const isVerdict = VERDICT_EVENT_TYPES.has(e.event_type);
    return {
      ...e,
      verdict_sequence: isVerdict ? ++seq : null,
      was_overturned: false,
      overturned_by_event_id: null,
    };
  });

  // Mark overturned verdicts (a restore/clear after an action overturns it)
  const REVERSAL_TYPES = new Set([MOD_EVENT_TYPES.CLEARED, MOD_EVENT_TYPES.RESTORED]);
  for (let i = enriched.length - 1; i >= 0; i--) {
    if (REVERSAL_TYPES.has(enriched[i].event_type) && enriched[i].verdict_sequence) {
      // Find the most recent prior non-reversal verdict to mark as overturned
      for (let j = i - 1; j >= 0; j--) {
        if (enriched[j].verdict_sequence && !REVERSAL_TYPES.has(enriched[j].event_type) && !enriched[j].was_overturned) {
          enriched[j].was_overturned = true;
          enriched[j].overturned_by_event_id = enriched[i].id;
          break;
        }
      }
    }
  }

  return enriched;
}

// ─── Review Queue ───────────────────────────────────────────────────

// R3 / F-15 + F-18 — origin, reason code and sort are SERVER predicates now,
// applied before pagination, and the response carries the size of the matching
// set rather than the size of the page. The two used to be reported as one
// number by the header and as a different one by the pager.
// R3 / F-15 — the queue's filter vocabulary comes from the CONTRACT, not from
// the page. The portal built its Origin and Reason dropdowns with
// `new Set(items.map(...))` over the fifty rows it had, so a reason code that
// had not appeared in that page was not merely unfound — it was not offered,
// and the operator had no way to know the option existed. These are every value
// the system can emit.
const QUEUE_FACETS = Object.freeze({
  subjectTypes: ALL_SUBJECT_TYPES,
  origins: QUEUE_ORIGIN_VOCABULARY,
  // Queue rows carry worker-emitted codes (violent_imagery, coverage_incomplete,
  // csam_match, ...) as well as reportable ones, so the queue filter offers and
  // accepts the emitted vocabulary. Reports keep the reportable one.
  reasonCodes: EMITTED_REASON_CODES,
  sorts: QUEUE_SORT_VOCABULARY,
});

router.get("/queue/pending", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "review_queue");
    const { limit, offset } = parsePage(req.query);
    const subjectType = parseEnum(req.query.subjectType, ALL_SUBJECT_TYPES);
    const assignedTo = parseIdentifier(req.query.assignedTo);
    const origin = parseEnum(req.query.origin, QUEUE_ORIGIN_VOCABULARY);
    const reasonCode = parseEnum(req.query.reasonCode, EMITTED_REASON_CODES);
    const sort = parseEnum(req.query.sort, QUEUE_SORT_VOCABULARY, "time-desc");

    const result = await repository.listByDecisionState(DECISION_STATES.PENDING_REVIEW, {
      limit, offset, subjectType, assignedTo, origin, reasonCode, sort,
    });

    return res.json({
      items: result.items,
      count: result.items.length,
      page: describePage({ items: result.items, total: result.total, limit, offset }),
      sortScope: result.sortScope,
      facets: QUEUE_FACETS,
      appliedFilters: { subjectType, assignedTo, origin, reasonCode, sort },
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/queue/flagged", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "review_queue");
    const { limit, offset } = parsePage(req.query);
    const assignedTo = parseIdentifier(req.query.assignedTo);
    const subjectType = parseEnum(req.query.subjectType, ALL_SUBJECT_TYPES);
    const origin = parseEnum(req.query.origin, QUEUE_ORIGIN_VOCABULARY);
    const reasonCode = parseEnum(req.query.reasonCode, EMITTED_REASON_CODES);
    const sort = parseEnum(req.query.sort, QUEUE_SORT_VOCABULARY, "time-desc");

    const result = await repository.listByDecisionState(DECISION_STATES.FLAGGED, {
      limit, offset, assignedTo, subjectType, origin, reasonCode, sort,
    });
    return res.json({
      items: result.items,
      count: result.items.length,
      page: describePage({ items: result.items, total: result.total, limit, offset }),
      sortScope: result.sortScope,
      facets: QUEUE_FACETS,
      appliedFilters: { subjectType, assignedTo, origin, reasonCode, sort },
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/queue/item/:subjectType/:subjectId", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "review_queue");
    const { subjectType, subjectId } = req.params;

    const [review, auditTrail, reports] = await Promise.all([
      subjectType === SUBJECT_TYPES.POST ? getPostReviewSnapshot(subjectId)
        : Promise.all([repository.getSubjectState(subjectType, subjectId), fetchAndNormalize(subjectType, subjectId)])
          .then(([modState, rawContent]) => ({ modState, rawContent })),
      getSubjectAuditTrail(subjectType, subjectId),
      repository.listReportsForSubject(subjectType, subjectId),
    ]);

    const { modState, rawContent, reviewVersion } = review;

    if (!modState) return res.status(404).json({ error: "Subject not found" });

    // Enrich audit trail with verdict chain fields
    const enrichedTrail = enrichVerdictChain(auditTrail || []);

    // The gateway refuses a held, quarantined or removed subject's bytes to
    // everyone. When this actor is doing open review work on the subject, the
    // portal gets private review paths instead (subjectMediaReviewService);
    // otherwise the reason it gets none. Object keys never leave the server.
    const mediaReview = await describeSubjectMediaReview({ actor: req.privilegedActor, subjectType, subjectId });

    // Projected at the ROUTE, not in the normalizer. `fetchAndNormalize` also
    // feeds the moderation decision engine and the Vision worker, which fetch
    // media by URL server-side and must keep seeing the real Storage URL. The
    // browser boundary is here, so the substitution happens here — Admin gains
    // the gateway without Admin gaining any authority it did not have, and
    // without the analysis path changing at all.
    return res.json({
      modState,
      ...(reviewVersion ? { reviewVersion } : {}),
      rawContent: projectMediaDeep(rawContent),
      auditTrail: enrichedTrail,
      reports,
      mediaReview,
      // A post's author warning and its enforced classification, kept apart.
      ...(subjectType === "post" && rawContent
        ? { classification: describeClassification(rawContent.metadata_snapshot?.metadata) }
        : {}),
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// Private review bytes for one object of a subject under open review. The tier
// gate is here; the review-work, assignment, child-safety, binding and audit
// rules are in subjectMediaReviewService. Every refusal is the gateway's 404.
router.get("/queue/item/:subjectType/:subjectId/media/:index", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "review_subject_media", { sessionId: req.privilegedSession?.id });
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(404).json({ ok: false, error: "MEDIA_NOT_FOUND" });
  }
  return serveSubjectMediaForReview(req, res);
});

// ─── Held media (media admissions, every subject type) ──────────────
//
// Slot admissions (profile/persona pictures, board covers, Verse visuals,
// Resources, group avatars) have no queue row; this is where a person sees
// and decides them. heldMediaService.js has the rules.

router.get("/held-media", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "review_queue");
    const { limit, offset } = parsePage(req.query);
    const view = parseEnum(req.query.view, HELD_MEDIA_VIEWS, "open");
    const subjectType = parseEnum(req.query.subjectType, HELD_MEDIA_SUBJECT_TYPES);
    const result = await listHeldMedia({ view, subjectType, limit, offset });
    return res.json({
      items: result.items,
      count: result.items.length,
      page: describePage({ items: result.items, total: result.total, limit, offset }),
      facets: { views: HELD_MEDIA_VIEWS, subjectTypes: HELD_MEDIA_SUBJECT_TYPES },
      appliedFilters: { view, subjectType },
      checkingThresholdSeconds: result.checkingThresholdSeconds,
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.get("/held-media/:admissionId", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "review_queue");
    const held = await getHeldMedia(req.params.admissionId);
    if (!held) return res.status(404).json({ error: "Held media not found", code: "admission_not_found" });
    const mediaReview = await describeAdmissionMediaReview({ actor: req.privilegedActor, admission: held.row });
    return res.json({ item: held.item, mediaReview });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// Private review bytes for one object an open admission names. Same rules,
// headers and audit as the queue's media route; every refusal is a 404.
router.get("/held-media/:admissionId/media/:index", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "review_subject_media", { sessionId: req.privilegedSession?.id });
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(404).json({ ok: false, error: "MEDIA_NOT_FOUND" });
  }
  return serveAdmissionMediaForReview(req, res);
});

router.post("/held-media/:admissionId/decision", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    const decision = String(req.body?.decision || "");
    const capability = DECISION_CAPABILITY[decision];
    if (!capability) return res.status(400).json({ error: "Choose clear, hold or refuse.", code: "invalid_review_action" });
    assertCan(req.privilegedActor, capability);
    const result = await decideHeldMedia({
      actor: req.privilegedActor,
      sessionId: req.privilegedSession?.id,
      admissionId: req.params.admissionId,
      decision,
      revision: req.body?.revision,
      reasonCodes: req.body?.reasonCodes,
      note: typeof req.body?.note === "string" ? req.body.note : "",
      ipAddress: req.ip,
      recordRestrictedIntent: ({ subjectType, subjectId }) => recordRestrictedDecisionIntent({
        req, actionType: PRIV_AUDIT_ACTIONS.CONTENT_CLEARED, subjectType, subjectId, action: "clear",
      }),
    });
    if (result.released) wakeMediaReleaseDrainer();
    return res.json({
      admissionId: result.admissionId,
      decision: result.decision,
      outcome: result.outcome,
      released: result.released,
      replayed: result.replayed,
      auditId: result.auditId,
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code, ...(err.details ? { details: err.details } : {}) });
  }
});

// ─── Moderation Actions ─────────────────────────────────────────────

router.post("/actions/clear", async (req, res) => {
  try {
    const { subjectType, subjectId, note = "" } = req.body;
    assertCan(req.privilegedActor, "clear_content");

    // Subject-aware gate: an open child-safety case blocks every tier; a
    // restricted code needs a safety operator, whose decision is audited
    // before it takes effect (fail closed).
    const current = await repository.getSubjectState(subjectType, subjectId);
    const guard = await assertMayDecideSubject({ actor: req.privilegedActor, action: "clear", subjectType, subjectId, state: current });
    if (guard.restricted) {
      await recordRestrictedDecisionIntent({ req, actionType: PRIV_AUDIT_ACTIONS.CONTENT_CLEARED, subjectType, subjectId, action: "clear" });
    }

    if (subjectType === SUBJECT_TYPES.POST) {
      // decide_reviewed_post_v1 is the ORDINARY path and refuses a restricted
      // post for every tier. A safety operator clears a restricted post that
      // carries an open admission through the restricted review path.
      if (guard.restricted && admissionMarkerOf(current) && isTierAtLeast(req.privilegedActor.tier, PRIVILEGE_TIERS.ADMIN)) {
        const decision = await applyGuardedContentDecision({
          actor: req.privilegedActor, sessionId: req.privilegedSession.id, action: "clear", subjectType, subjectId,
          prev: current, note, restricted: true, ipAddress: req.ip,
        });
        neutralizeSelfVerseAdaptiveFootprint(subjectType, subjectId, "clear");
        return res.json({ updated: decision.updated, admissionDecision: "clear" });
      }
      const result = await decideReviewedPost({
        postId: subjectId, action: "clear", expectedReviewVersion: req.body.expectedReviewVersion,
        actor: req.privilegedActor, sessionId: req.privilegedSession.id, ipAddress: req.ip, note,
      });
      neutralizeSelfVerseAdaptiveFootprint(subjectType, subjectId, "clear");
      return res.json({ updated: result.updated, reviewVersion: result.reviewVersion, replayed: result.replayed });
    }

    let prev;
    let updated;
    let previousState;
    let newState;
    let viaAdmission = false;

    if (isSeedAssetSubjectType(subjectType)) {
      const seedResult = await applySeedAssetModerationAction({
        actionKey: "clear",
        subjectId,
        actorId: req.privilegedActor.id,
      });
      prev = seedResult.prevModState;
      updated = seedResult.updatedModState;
      previousState = buildSeedAssetAuditState({
        modState: seedResult.prevModState,
        asset: seedResult.prevAsset,
        note,
      });
      newState = buildSeedAssetAuditState({
        modState: seedResult.updatedModState,
        asset: seedResult.updatedAsset,
        note,
      });
    } else {
      prev = current;
      if (!prev) return res.status(404).json({ error: "Subject not found" });

      const decision = await applyGuardedContentDecision({
        actor: req.privilegedActor, sessionId: req.privilegedSession.id, action: "clear", subjectType, subjectId, prev, note,
        restricted: guard.restricted, ipAddress: req.ip,
      });
      updated = decision.updated;
      viaAdmission = decision.viaAdmission;
      previousState = buildModerationAuditState(prev, note);
      newState = buildModerationAuditState(updated, note);
    }

    neutralizeSelfVerseAdaptiveFootprint(subjectType, subjectId, "clear");

    // An admission decision wrote its event and audit in its own transaction.
    if (!viaAdmission) {
      await recordPrivilegedEvent({
        subjectType, subjectId,
        eventType: MOD_EVENT_TYPES.CLEARED,
        actor: req.privilegedActor,
        previousState,
        newState,
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
      }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

      await recordDecisionAudit({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.CONTENT_CLEARED,
        targetType: PRIV_AUDIT_TARGETS.CONTENT,
        targetId: `${subjectType}:${subjectId}`,
        payload: buildPrivilegeContentPayload({
          subjectType,
          previousState,
          newState,
          note,
        }),
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
      });
    }

    return res.json({ updated, ...(viaAdmission ? { admissionDecision: "clear" } : {}) });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/actions/soft-hide", async (req, res) => {
  try {
    const { subjectType, subjectId, note = "" } = req.body;
    assertCan(req.privilegedActor, "soft_hide_content");
    const reasonCodes = validateHumanReasonCodes(req.body.reasonCodes);
    if (isSeedAssetSubjectType(subjectType)) {
      return res.status(400).json({ error: "Soft-hide is not supported for seed assets" });
    }

    const prev = await repository.getSubjectState(subjectType, subjectId);
    if (!prev) return res.status(404).json({ error: "Subject not found" });
    const guard = await assertMayDecideSubject({ actor: req.privilegedActor, action: "soft-hide", subjectType, subjectId, state: prev });
    if (guard.restricted) {
      await recordRestrictedDecisionIntent({ req, actionType: PRIV_AUDIT_ACTIONS.CONTENT_SOFT_HIDDEN, subjectType, subjectId, action: "soft-hide" });
    }

    const { updated, viaAdmission } = await applyGuardedContentDecision({
      actor: req.privilegedActor, sessionId: req.privilegedSession.id, action: "soft-hide", subjectType, subjectId, prev, reasonCodes, note,
      restricted: guard.restricted, ipAddress: req.ip,
    });

    neutralizeSelfVerseAdaptiveFootprint(subjectType, subjectId, "soft_hide");

    if (!viaAdmission) {
      await recordPrivilegedEvent({
        subjectType, subjectId,
        eventType: MOD_EVENT_TYPES.SOFT_HIDDEN,
        actor: req.privilegedActor,
        previousState: buildModerationAuditState(prev, note),
        newState: buildModerationAuditState(updated, note),
        reasonCodes,
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
      }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

      await recordDecisionAudit({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.CONTENT_SOFT_HIDDEN,
        targetType: PRIV_AUDIT_TARGETS.CONTENT,
        targetId: `${subjectType}:${subjectId}`,
        payload: buildPrivilegeContentPayload({
          subjectType,
          previousState: buildModerationAuditState(prev, note),
          newState: buildModerationAuditState(updated, note),
          reasonCodes,
          note,
        }),
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
      });
    }

    return res.json({ updated });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/actions/quarantine", async (req, res) => {
  try {
    const { subjectType, subjectId, note = "" } = req.body;
    assertCan(req.privilegedActor, "quarantine_content");
    const reasonCodes = validateHumanReasonCodes(req.body.reasonCodes);
    const current = await repository.getSubjectState(subjectType, subjectId);
    const guard = await assertMayDecideSubject({ actor: req.privilegedActor, action: "quarantine", subjectType, subjectId, state: current });
    if (guard.restricted) {
      await recordRestrictedDecisionIntent({ req, actionType: PRIV_AUDIT_ACTIONS.CONTENT_QUARANTINED, subjectType, subjectId, action: "quarantine" });
    }

    let prev;
    let updated;
    let previousState;
    let newState;
    let viaAdmission = false;

    if (isSeedAssetSubjectType(subjectType)) {
      const seedResult = await applySeedAssetModerationAction({
        actionKey: "quarantine",
        subjectId,
        actorId: req.privilegedActor.id,
        reasonCodes,
      });
      prev = seedResult.prevModState;
      updated = seedResult.updatedModState;
      previousState = buildSeedAssetAuditState({
        modState: seedResult.prevModState,
        asset: seedResult.prevAsset,
        note,
      });
      newState = buildSeedAssetAuditState({
        modState: seedResult.updatedModState,
        asset: seedResult.updatedAsset,
        note,
      });
    } else {
      prev = current;
      if (!prev) return res.status(404).json({ error: "Subject not found" });

      const decision = await applyGuardedContentDecision({
        actor: req.privilegedActor, sessionId: req.privilegedSession.id, action: "quarantine", subjectType, subjectId, prev, reasonCodes, note,
        restricted: guard.restricted, ipAddress: req.ip,
      });
      updated = decision.updated;
      viaAdmission = decision.viaAdmission;
      previousState = buildModerationAuditState(prev, note);
      newState = buildModerationAuditState(updated, note);
    }

    neutralizeSelfVerseAdaptiveFootprint(subjectType, subjectId, "quarantine");

    if (!viaAdmission) await recordPrivilegedEvent({
      subjectType, subjectId,
      eventType: MOD_EVENT_TYPES.QUARANTINED,
      actor: req.privilegedActor,
      previousState,
      newState,
      reasonCodes,
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    if (!viaAdmission) await recordDecisionAudit({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.CONTENT_QUARANTINED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: `${subjectType}:${subjectId}`,
      payload: buildPrivilegeContentPayload({
        subjectType,
        previousState,
        newState,
        reasonCodes,
        note,
      }),
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    });

    return res.json({ updated });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/actions/remove", async (req, res) => {
  try {
    const { subjectType, subjectId, note = "" } = req.body;
    assertCan(req.privilegedActor, "remove_content");
    const reasonCodes = validateHumanReasonCodes(req.body.reasonCodes);
    const { updated } = await performContentRemoval(req, { subjectType, subjectId, reasonCodes, note });
    return res.json({ updated });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

/**
 * The removal `/actions/remove` performs, callable by the report decision
 * route (MAIN-B5 C5-6.3) so a decision on a report goes through the same
 * guard, admission, event and audit path. The caller has already checked
 * `remove_content` and validated the reason codes.
 */
async function performContentRemoval(req, { subjectType, subjectId, reasonCodes, note = "" }) {
  const current = await repository.getSubjectState(subjectType, subjectId);
  const guard = await assertMayDecideSubject({ actor: req.privilegedActor, action: "remove", subjectType, subjectId, state: current });
  if (guard.restricted) {
    await recordRestrictedDecisionIntent({ req, actionType: PRIV_AUDIT_ACTIONS.CONTENT_REMOVED, subjectType, subjectId, action: "remove" });
  }

  let prev;
  let updated;
  let previousState;
  let newState;
  let viaAdmission = false;

  if (isSeedAssetSubjectType(subjectType)) {
    const seedResult = await applySeedAssetModerationAction({
      actionKey: "remove",
      subjectId,
      actorId: req.privilegedActor.id,
      reasonCodes,
    });
    prev = seedResult.prevModState;
    updated = seedResult.updatedModState;
    previousState = buildSeedAssetAuditState({
      modState: seedResult.prevModState,
      asset: seedResult.prevAsset,
      note,
    });
    newState = buildSeedAssetAuditState({
      modState: seedResult.updatedModState,
      asset: seedResult.updatedAsset,
      note,
    });
  } else {
    prev = current;
    if (!prev) throw Object.assign(new Error("Subject not found"), { status: 404 });

    const decision = await applyGuardedContentDecision({
      actor: req.privilegedActor, sessionId: req.privilegedSession.id, action: "remove", subjectType, subjectId, prev, reasonCodes, note,
      restricted: guard.restricted, ipAddress: req.ip,
    });
    updated = decision.updated;
    viaAdmission = decision.viaAdmission;
    previousState = buildModerationAuditState(prev, note);
    newState = buildModerationAuditState(updated, note);
  }

  neutralizeSelfVerseAdaptiveFootprint(subjectType, subjectId, "remove");

  if (!viaAdmission) await recordPrivilegedEvent({
    subjectType, subjectId,
    eventType: MOD_EVENT_TYPES.REMOVED,
    actor: req.privilegedActor,
    previousState,
    newState,
    reasonCodes,
    ipAddress: req.ip,
    sessionId: req.privilegedSession.id,
  }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

  if (!viaAdmission) await recordDecisionAudit({
    actorAccountId: req.privilegedActor.id,
    actorTier: req.privilegedActor.tier,
    actionType: PRIV_AUDIT_ACTIONS.CONTENT_REMOVED,
    targetType: PRIV_AUDIT_TARGETS.CONTENT,
    targetId: `${subjectType}:${subjectId}`,
    payload: buildPrivilegeContentPayload({
      subjectType,
      previousState,
      newState,
      reasonCodes,
      note,
    }),
    ipAddress: req.ip,
    sessionId: req.privilegedSession.id,
  });

  return { updated };
}

router.post("/actions/restore", async (req, res) => {
  try {
    const { subjectType, subjectId, note = "" } = req.body;
    const actor = req.privilegedActor;
    let prev;
    let updated;
    let restoredOwnDecision = false;
    let previousState;
    let newState;

    // C-7 — the tier gate, applied to BOTH branches before either takes effect.
    //
    // `restoreContentWithScope` has always called this; the seed-asset branch
    // never did, so a denial on that path could not be produced and could not
    // be audited. The recon was explicit that this was a consistency gap and
    // NOT a demonstrated bypass: `repository.restoreSubject` enforces the
    // ownership and tier rules that actually matter on both paths, and
    // `restore_content_own` is `mod`, which every tier admitted by the session
    // middleware already satisfies. What was missing is the denial record
    // `assertCan` writes, and the defence in depth if this action's tier is
    // ever raised. Hoisting it here makes the branch irrelevant to authority.
    assertCan(actor, "restore_content_own", {
      ipAddress: req.ip,
      sessionId: req.privilegedSession?.id,
    });
    const current = await repository.getSubjectState(subjectType, subjectId);
    const guard = await assertMayDecideSubject({ actor, action: "restore", subjectType, subjectId, state: current });
    if (guard.restricted) {
      await recordRestrictedDecisionIntent({ req, actionType: PRIV_AUDIT_ACTIONS.CONTENT_RESTORED, subjectType, subjectId, action: "restore" });
    }
    let viaAdmission = false;

    if (subjectType === SUBJECT_TYPES.POST) {
      const result = await decideReviewedPost({
        postId: subjectId, action: "restore", expectedReviewVersion: req.body.expectedReviewVersion,
        actor: req.privilegedActor, sessionId: req.privilegedSession.id, ipAddress: req.ip, note,
      });
      return res.json({ updated: result.updated, reviewVersion: result.reviewVersion, replayed: result.replayed });
    }

    if (isSeedAssetSubjectType(subjectType)) {
      const seedResult = await restoreSeedAssetModerationAction({ subjectId, actor });
      prev = seedResult.prevModState;
      updated = seedResult.updatedModState;
      restoredOwnDecision = seedResult.restoredOwnDecision;
      previousState = buildSeedAssetAuditState({
        modState: seedResult.prevModState,
        asset: seedResult.prevAsset,
        note,
      });
      newState = buildSeedAssetAuditState({
        modState: seedResult.updatedModState,
        asset: seedResult.updatedAsset,
        note,
      });
    } else {
      const restoreResult = await restoreContentWithScope({
        actor,
        subjectType,
        subjectId,
        sessionId: req.privilegedSession?.id || null,
        note,
        restricted: guard.restricted,
        ipAddress: req.ip,
      });
      viaAdmission = restoreResult.viaAdmission === true;
      prev = restoreResult.prev;
      updated = restoreResult.updated;
      restoredOwnDecision = restoreResult.restoredOwnDecision;
      previousState = buildModerationAuditState(prev, note);
      newState = buildModerationAuditState(updated, note);
    }

    if (!viaAdmission) await recordPrivilegedEvent({
      subjectType, subjectId,
      eventType: MOD_EVENT_TYPES.RESTORED,
      actor,
      previousState,
      newState,
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    if (!viaAdmission) await recordDecisionAudit({
      actorAccountId: actor.id,
      actorTier: actor.tier,
      actionType: PRIV_AUDIT_ACTIONS.CONTENT_RESTORED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: `${subjectType}:${subjectId}`,
      payload: buildPrivilegeContentPayload({
        subjectType,
        previousState,
        newState,
        note,
        extra: { restoredOwnDecision },
      }),
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    });

    return res.json({ updated });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// ─── Enforced classification ────────────────────────────────────────
//
// Sets a post's `metadata.contentClassification` (general | mature |
// prohibited): the moderator's ACCESS decision, distinct from the author's own
// `contentWarning`, which this never changes. The effective classification is
// the stronger of the two, so a moderator raises a post above its author's
// mark and can never lower it below. Raising is `classify_content` (mod);
// moving below the stored value is also `declassify_content` (admin), and the
// database writer refuses a mod's lowering on its own as well. The moderation
// event and the privilege audit row are written in the same transaction as the
// value (contentClassificationService / set_post_content_classification_v1);
// the post's byte fence is rewritten from what was stored.
router.post("/actions/classify", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    const actor = req.privilegedActor;
    // Session only: assertCan copies its context into a refusal's payload, and
    // a raw client address does not belong there (the session row carries the
    // coarsened network).
    const gateContext = { sessionId: req.privilegedSession.id };
    assertCan(actor, "classify_content", gateContext);
    const { subjectType, subjectId, classification, reasonCodes = [], note = "" } = req.body || {};
    if (subjectType !== SUBJECT_TYPES.POST) {
      return res.status(400).json({ code: "classification_post_only", error: "Only posts carry an enforced classification" });
    }
    const postId = parsePostId(subjectId);
    if (!postId) return res.status(400).json({ code: "invalid_subject", error: "subjectId must be a post id" });
    if (!isClassification(classification)) {
      return res.status(400).json({ code: "invalid_classification", error: "classification must be general, mature or prohibited" });
    }
    if (!Array.isArray(reasonCodes) || reasonCodes.length > ALL_REASON_CODES.length
      || reasonCodes.some((code) => !ALL_REASON_CODES.includes(code))) {
      return res.status(400).json({ code: "invalid_reason_codes", error: "Unknown reason code" });
    }
    if (typeof note !== "string" || note.length > 1000) {
      return res.status(400).json({ code: "invalid_note", error: "note must be text of at most 1000 characters" });
    }

    const current = await readPostClassification(postId);
    if (!current) return res.status(404).json({ code: "post_not_found", error: "Subject not found" });
    if (isLowering(current.enforced, classification)) assertCan(actor, "declassify_content", gateContext);

    const result = await setPostClassification({
      actor,
      sessionId: req.privilegedSession.id,
      ipAddress: req.ip,
      postId,
      classification,
      expectedReviewVersion: req.body.expectedReviewVersion,
      reasonCodes,
      note: note.trim() || null,
    });
    return res.json({ subjectType: SUBJECT_TYPES.POST, subjectId: String(postId), ...result });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code || undefined });
  }
});

// ─── Reports ────────────────────────────────────────────────────────

// R3 / F-18 — one filtered set, one count.
//
// Status went to the server; reason code and subject type were applied in the
// browser afterwards, and the screen then printed the post-filter length in one
// place and the pre-filter length in another, both labelled "reports". All
// three are server predicates now and the count comes from the same query.
const REPORT_FACETS = Object.freeze({
  statuses: Object.freeze(Object.values(REPORT_STATUSES)),
  subjectTypes: ALL_SUBJECT_TYPES,
  reasonCodes: ALL_REASON_CODES,
});

router.get("/reports", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "handle_reports");
    const status = parseEnum(req.query.status, REPORT_FACETS.statuses);
    const subjectType = parseEnum(req.query.subjectType, ALL_SUBJECT_TYPES);
    const reasonCode = parseEnum(req.query.reasonCode, ALL_REASON_CODES);
    const { limit, offset } = parsePage(req.query);

    // MAIN-B5 C5-6.3: `groupBy=reason` adds per-reason counts under the same
    // status/subject filters; every row carries its coordinates in `context`.
    // C5-6.7 (owner option A): CSAM reports are never grouped or paged with
    // ordinary ones. They come first, flagged, in `childSafetyReports` (on the
    // first page), and `reports`, `page` and `reasonCounts` exclude them.
    // R8 (iMac review of c27eca4c): the CSAM section has its own bounded
    // page (`childSafetyOffset`, `childSafetyLimit`, at most 100), independent
    // of the ordinary page, so every CSAM report stays reachable and is always
    // shown above the ordinary rows.
    const groupByReason = req.query.groupBy === "reason";
    const childSafetyCodes = childSafetyReasonCodes();
    const childSafetyFilter = Boolean(reasonCode && childSafetyCodes.includes(reasonCode));
    const childSafetyPaging = parsePage({ limit: req.query.childSafetyLimit, offset: req.query.childSafetyOffset },
      { defaultLimit: 50, maxLimit: 100 });
    const [listing, pinned, counts] = await Promise.all([
      childSafetyFilter ? { reports: [], total: 0 }
        : repository.listReports({ status, subjectType, reasonCode, limit, offset, excludeReasonCodes: childSafetyCodes }),
      repository.listReports({ status, subjectType, reasonCode: childSafetyFilter ? reasonCode : null,
        onlyReasonCodes: childSafetyCodes, limit: childSafetyPaging.limit, offset: childSafetyPaging.offset }),
      groupByReason ? countReportsByReason({ status, subjectType }) : null,
    ]);
    const reports = await describeReportContexts(listing.reports);
    const childSafetyReports = await describeChildSafetyReports(await describeReportContexts(pinned.reports));
    const reasonCounts = counts ? counts.filter((entry) => !childSafetyCodes.includes(entry.reasonCode)) : null;
    return res.json({
      reports,
      count: reports.length,
      page: describePage({ items: reports, total: listing.total, limit, offset }),
      childSafetyReports,
      childSafetyPage: describePage({ items: childSafetyReports, total: pinned.total, ...childSafetyPaging }),
      childSafetyCount: pinned.total ?? pinned.reports.length,
      facets: REPORT_FACETS,
      appliedFilters: { status, subjectType, reasonCode },
      ...(groupByReason ? { reasonCounts } : {}),
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/reports/:reportId", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "handle_reports");
    const report = await repository.getReport(req.params.reportId);
    if (!report) return res.status(404).json({ error: "Report not found" });

    return res.json({ report });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

/**
 * GET /reports/:reportId/media[?reveal=child_safety]  (MAIN-B5 C5-6.7)
 * Which of the reported subject's media this actor may review, with byte paths
 * under the existing review route. A CSAM report's media is withheld (blurred
 * placeholder) unless the actor is root AND asks for it explicitly; each byte
 * request is then audited before it is served (subjectMediaReviewService).
 */
router.get("/reports/:reportId/media", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "review_subject_media");
    const report = await repository.getReport(req.params.reportId);
    if (!report) return res.status(404).json({ code: "report_not_found", error: "Report not found" });
    // Owner B1 (29 Oct): child-safety media is never revealed, at any tier.
    if (hasRestrictedChildSafetyCode([report.reason_code])) {
      return res.json({ available: false, reason: "child_safety_withheld", items: [] });
    }
    const media = await describeSubjectMediaReview({ actor: req.privilegedActor, subjectType: report.subject_type,
      subjectId: report.subject_id });
    return res.json(media);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ═══ CHILD SAFETY ═══════════════════════════════════════════════════════════
//
// The case workflow, reachable by an authorised operator instead of only by a
// developer with a shell. Every write below calls a SECURITY DEFINER function
// that re-checks the actor in the database, so `assertCan` here is the second
// gate rather than the only one — a bug in this file cannot grant authority
// the database will not also grant.
//
// Nothing here sends anything to anyone. `record-report` records that a human
// made a referral; it does not make one.

router.get("/safety/cases", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "view_child_safety_cases");
    const state = parseEnum(req.query.state, childSafety.CASE_STATES);
    const externalReportStatus = parseEnum(req.query.externalReportStatus, childSafety.EXTERNAL_REPORT_STATES);
    const { limit, offset } = parsePage(req.query);
    const reportPending = req.query.reportPending === "true";
    const listing = await childSafety.listCases({
      state, externalReportStatus, reportPending,
      assignedTo: req.query.assignedToMe === "true" ? req.privilegedActor.id : null,
      limit, offset,
    });
    return res.json({
      cases: listing.cases,
      count: listing.cases.length,
      page: describePage({ items: listing.cases, total: listing.total, limit, offset }),
      facets: { states: childSafety.CASE_STATES, externalReportStates: childSafety.EXTERNAL_REPORT_STATES },
      appliedFilters: { state, externalReportStatus, reportPending },
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/safety/cases/:caseReference", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "view_child_safety_cases");
    const record = await childSafety.getCase(req.params.caseReference);
    if (!record) return res.status(404).json({ error: "case_not_found" });
    return res.json({ case: record });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// Who a case may be assigned to. Only operators the database would accept, so
// the panel cannot offer an assignee the function will refuse.
// Round 2.2.6 S-04: Cloudflare's CSAM Scanning Tool has no detection API; it emails the matched paths. Root pastes
// one here: the object is withheld at once on every byte path, then the normal known-content match handling runs
// (seal, case and hold, suspension, report, alert). The location is bound by digest; ids and states come back.
const CLOUDFLARE_NOTICE_TARGET = "cloudflare-csam-notice";
router.post("/safety/cloudflare-notices", async (req, res) => {
  try {
    const actor = req.privilegedActor;
    assertCan(actor, "record_cloudflare_csam_notice", { ipAddress: req.ip, sessionId: req.privilegedSession.id });
    const location = typeof req.body?.location === "string" ? req.body.location.trim() : "";
    const { resolveNoticeLocation, processCloudflareCsamNotice } = await import("../../mediaArch/knownContent/cloudflareNotice.js");
    if (!location || !resolveNoticeLocation(location)) {
      return res.status(400).json({ code: "notice_location_unknown", error: "Paste a Rora media URL or path from the Cloudflare email" });
    }
    const locationSha256 = crypto.createHash("sha256").update(location).digest("hex");
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action: "record_cloudflare_csam_notice", targetType: "platform", targetId: CLOUDFLARE_NOTICE_TARGET,
      scope: { step: "notice", locationSha256 },
    });
    if (!gate) return;
    // Recorded before the change: a withhold never exists without its audit row. The location itself is not stored.
    await auditService.recordAuditEventRequired({
      actorAccountId: actor.id, actorTier: actor.tier, actionType: "cloudflare_csam_notice_recorded",
      targetType: "platform", targetId: CLOUDFLARE_NOTICE_TARGET, payload: { locationSha256 },
      ipAddress: req.ip, sessionId: req.privilegedSession.id,
    });
    return res.json({ ok: true, ...(await processCloudflareCsamNotice({ location, actorId: actor.id })) });
  } catch (err) {
    return res.status(err.status || 500).json({ code: err.code || "notice_failed", error: err.status ? err.message : "The notice could not be processed" });
  }
});

router.get("/safety/operators", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "view_child_safety_cases");
    const { data, error } = await supabase
      .from("privileged_accounts")
      .select("id, username, tier")
      .eq("status", "active")
      .in("tier", ["root", "admin"])
      .order("username");
    if (error) throw error;
    // The automated case-attribution identity cannot sign in; a case assigned
    // to it would sit with nobody.
    return res.json({ operators: (data || []).filter((account) => !authService.isSafetySystemActor(account.id)) });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/safety/cases", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "open_child_safety_case");
    const { subjectType, subjectId, assessmentRef } = req.body || {};
    const result = await childSafety.openCase({
      actorId: req.privilegedActor.id, subjectType, subjectId, assessmentRef,
    });
    await auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id, actorTier: req.privilegedActor.tier,
      // privilege_audit_log.target_type is a closed six-value CHECK with no
      // case type, and an unlisted value made every one of these writes fail
      // silently. The case reference is the target id; the action names it.
      actionType: "child_safety_case_opened", targetType: null,
      targetId: result.caseReference, payload: { subjectType, subjectId },
      ipAddress: req.ip, sessionId: req.privilegedSession?.id,
    }).catch((err) => logger.error({ err }, "child-safety audit write failed"));
    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/safety/cases/:caseReference/assign", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "assign_child_safety_case");
    if (authService.isSafetySystemActor((req.body || {}).assigneeId)) {
      return res.status(400).json({ error: "The automated attribution identity cannot be assigned a case" });
    }
    const result = await childSafety.assignCase({
      actorId: req.privilegedActor.id,
      caseReference: req.params.caseReference,
      assigneeId: (req.body || {}).assigneeId,
    });
    await auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id, actorTier: req.privilegedActor.tier,
      actionType: "child_safety_case_assigned", targetType: null,
      targetId: req.params.caseReference, payload: { assigneeId: (req.body || {}).assigneeId },
      ipAddress: req.ip, sessionId: req.privilegedSession?.id,
    }).catch((err) => logger.error({ err }, "child-safety audit write failed"));
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/safety/cases/:caseReference/record-report", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "record_child_safety_report");
    const { externalReference, reportedAt } = req.body || {};
    // MAIN-B5 C5-6.7 (owner option A, part 4): the NCMEC CyberTipline number
    // and date are audited fail-closed BEFORE they are recorded: no audit row,
    // no record. The completion row below follows as before.
    await recordDecisionAudit({
      actorAccountId: req.privilegedActor.id, actorTier: req.privilegedActor.tier,
      actionType: "child_safety_report_recorded", targetType: null, targetId: req.params.caseReference,
      payload: { phase: "authorized", externalReference, reportedAt },
      ipAddress: req.ip, sessionId: req.privilegedSession?.id || null,
    }, { required: true });
    const result = await childSafety.recordExternalReport({
      actorId: req.privilegedActor.id, caseReference: req.params.caseReference,
      externalReference, reportedAt,
    });
    await auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id, actorTier: req.privilegedActor.tier,
      actionType: "child_safety_report_recorded", targetType: null,
      targetId: req.params.caseReference,
      // The reference is recorded; it is an identifier, not material.
      payload: { externalReference, reportedAt },
      ipAddress: req.ip, sessionId: req.privilegedSession?.id,
    }).catch((err) => logger.error({ err }, "child-safety audit write failed"));
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/safety/cases/:caseReference/acknowledge", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "acknowledge_child_safety_report");
    const result = await childSafety.acknowledgeReport({
      actorId: req.privilegedActor.id, caseReference: req.params.caseReference,
      acknowledgmentReference: (req.body || {}).acknowledgmentReference,
    });
    await auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id, actorTier: req.privilegedActor.tier,
      actionType: "child_safety_report_acknowledged", targetType: null,
      targetId: req.params.caseReference,
      payload: { acknowledgmentReference: (req.body || {}).acknowledgmentReference },
      ipAddress: req.ip, sessionId: req.privilegedSession?.id,
    }).catch((err) => logger.error({ err }, "child-safety audit write failed"));
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/safety/cases/:caseReference/resolve", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "resolve_child_safety_case");
    const { resolution, escalated } = req.body || {};
    const result = await childSafety.resolveCase({
      actorId: req.privilegedActor.id, caseReference: req.params.caseReference,
      resolution, escalated,
    });
    await auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id, actorTier: req.privilegedActor.tier,
      actionType: "child_safety_case_resolved", targetType: null,
      targetId: req.params.caseReference, payload: { escalated: Boolean(escalated) },
      ipAddress: req.ip, sessionId: req.privilegedSession?.id,
    }).catch((err) => logger.error({ err }, "child-safety audit write failed"));
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/safety/cases/:caseReference/preserve", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "preserve_child_safety_evidence");
    const { objectId, assessmentRef, reviewAt } = req.body || {};
    const result = await childSafety.preserveEvidence({
      actorId: req.privilegedActor.id, caseReference: req.params.caseReference,
      objectId, assessmentRef, reviewAt,
    });
    await auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id, actorTier: req.privilegedActor.tier,
      actionType: "child_safety_evidence_preserved", targetType: null,
      targetId: req.params.caseReference,
      // Identifiers only: the stored object's id and the review date, never material.
      payload: { objectId, reviewAt },
      ipAddress: req.ip, sessionId: req.privilegedSession?.id,
    }).catch((err) => logger.error({ err }, "child-safety audit write failed"));
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/reports/:reportId/resolve", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "resolve_report");
    const { action } = req.body; // "action" | "no_action"
    const status = action === "action"
      ? REPORT_STATUSES.RESOLVED_ACTION
      : REPORT_STATUSES.RESOLVED_NO_ACTION;

    const report = await repository.updateReportStatus(req.params.reportId, {
      status,
      resolvedBy: req.privilegedActor.id,
    });

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.REPORT_RESOLVED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: req.params.reportId,
      payload: { action, status },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    return res.json({ report });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

/**
 * POST /reports/:reportId/decide  (MAIN-B5 C5-6.3)
 * Body: { decision: "remove" | "keep", note? }
 *
 * A moderator's decision on one report, recorded on the report itself
 * (status, resolved_by, resolved_at) and in the privileged audit trail.
 *
 *   remove — removes the reported post or comment through the same path as
 *            `/actions/remove` (guards, held admissions, moderation event and
 *            decision audit), with the report's reason as the reason code,
 *            then resolves EVERY undecided report on that subject as
 *            resolved_action: the content is gone for all of them.
 *   keep   — resolves this report as resolved_no_action. It never lowers a
 *            hold: a subject that is currently held (quarantined, soft-hidden
 *            or pending review) is decided from its queue item, where clearing
 *            carries its own guards, and a child-safety report is never "kept"
 *            from this list.
 *
 * A CSAM report (C5-6.7, owner option A) is removed only by a safety operator
 * (admin or root). Before the content is hidden: a fail-closed intent audit,
 * its child-safety case (opened or reused) and a one-year preservation of the
 * original post, account and upload metadata (migration D6). If preservation
 * fails nothing is removed (503, Retry-After). No one is notified.
 */
const DECIDABLE_REPORT_SUBJECTS = new Set([SUBJECT_TYPES.POST, SUBJECT_TYPES.COMMENT]);

/**
 * MAIN-B5 R6: the subject's child-safety position, read before any effect.
 * `csamReports` are its undecided CSAM-coded reports, oldest first (the
 * preservation anchor); `restricted` is a restricted code in its moderation
 * state or an open child-safety case. A failed read throws (fail closed).
 */
async function readChildSafetyWorkflow(subjectType, subjectId) {
  // Review of f7b06040: both reads filter BEFORE their limit (the undecided
  // CSAM reports here, closed cases in readOpenChildSafetyCases), so no
  // history of other reports or closed cases can hide one. Only the oldest
  // undecided CSAM report is needed: it is the anchor, and it proves one exists.
  const [csamReports, state, openCases] = await Promise.all([
    repository.listUndecidedReportsForSubject(subjectType, subjectId, { reasonCodes: childSafetyReasonCodes(), limit: 1 }),
    repository.getSubjectState(subjectType, subjectId),
    readOpenChildSafetyCases(subjectType, subjectId),
  ]);
  return { csamReports, restricted: hasRestrictedChildSafetyCode(state?.reason_codes) || openCases.length > 0 };
}

router.post("/reports/:reportId/decide", async (req, res) => {
  try {
    const decision = String(req.body?.decision || "");
    const note = req.body?.note == null ? "" : req.body.note;
    if (!["remove", "keep"].includes(decision)) {
      return res.status(400).json({ code: "invalid_report_decision", error: "decision must be remove or keep" });
    }
    if (typeof note !== "string" || note.length > 1000) {
      return res.status(400).json({ code: "invalid_note", error: "note must be text of at most 1000 characters" });
    }
    assertCan(req.privilegedActor, decision === "remove" ? "remove_content" : "resolve_report");

    const report = await repository.getReport(req.params.reportId);
    if (!report) return res.status(404).json({ code: "report_not_found", error: "Report not found" });
    if (!repository.isUndecidedReport(report)) {
      return res.status(409).json({ code: "report_already_decided", error: "This report has already been decided", report });
    }
    const { subject_type: subjectType, subject_id: subjectId } = report;
    const childSafetyReport = hasRestrictedChildSafetyCode([report.reason_code]);

    if (decision === "keep") {
      if (hasRestrictedChildSafetyCode([report.reason_code])) {
        return res.status(409).json({ code: "child_safety_workflow_required",
          error: "A child-safety report is decided through the child-safety workflow, not kept from this list." });
      }
      const state = await repository.getSubjectState(subjectType, subjectId);
      if (state && (state.visibility_state !== VISIBILITY_STATES.VISIBLE || state.decision_state === DECISION_STATES.PENDING_REVIEW)) {
        // A concurrent Remove of this report is what holds it: say so (R2).
        if (!repository.isUndecidedReport(await repository.getReport(report.id))) {
          return res.status(409).json({ code: "report_already_decided", error: "This report has already been decided" });
        }
        return res.status(409).json({ code: "subject_held_decide_in_queue",
          error: "This content is currently held. Open it from the queue to clear or remove it." });
      }
      const [decided] = await repository.decideReports({ reportId: report.id, status: REPORT_STATUSES.RESOLVED_NO_ACTION,
        resolvedBy: req.privilegedActor.id });
      if (!decided) return res.status(409).json({ code: "report_already_decided", error: "This report has already been decided" });
      await recordDecisionAudit({
        actorAccountId: req.privilegedActor.id, actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.REPORT_RESOLVED, targetType: PRIV_AUDIT_TARGETS.CONTENT, targetId: report.id,
        payload: { decision, status: decided.status, subjectType, subjectId, reasonCode: report.reason_code, note },
        ipAddress: req.ip, sessionId: req.privilegedSession.id,
      });
      return res.json({ decision, report: decided, resolvedReportIds: [decided.id] });
    }

    if (!DECIDABLE_REPORT_SUBJECTS.has(subjectType)) {
      return res.status(400).json({ code: "report_subject_not_removable",
        error: "Only reported posts and comments are removed from this list. Use the queue item for other content." });
    }
    // MAIN-B5 C5-6.7 / R6 (iMac review of c27eca4c): the workflow follows the
    // SUBJECT, read before any effect, not the reason of the report clicked.
    // Any open CSAM report on it, a restricted child-safety code in its state,
    // or an open child-safety case makes this a child-safety removal: a safety
    // operator (admin or root) decides it, and it is preserved first under an
    // open CSAM report (the anchor), whichever report was selected. A
    // restricted subject with no CSAM report to preserve under is refused here
    // and decided from its child-safety case. A failed read refuses (503).
    const safety = await readChildSafetyWorkflow(subjectType, subjectId);
    const childSafetySubject = childSafetyReport || safety.csamReports.length > 0 || safety.restricted;
    if (childSafetySubject && !isTierAtLeast(req.privilegedActor.tier, SAFETY_OPERATOR_TIER)) {
      return res.status(403).json({ code: "child_safety_restricted",
        error: "This content has a child-safety report or hold. Only a safety operator can remove it." });
    }
    const preservationAnchor = childSafetyReport ? report : safety.csamReports[0] || null;
    if (childSafetySubject && !preservationAnchor) {
      return res.status(409).json({ code: "child_safety_workflow_required",
        error: "This content is held for a child-safety reason, with no CSAM report to preserve it under. Decide it from its child-safety case." });
    }
    // CLAIM FIRST (R2, iMac review of bf9bbc79). The guarded transition from an
    // undecided status succeeds for exactly one decision, so a stale or
    // concurrent Remove or Keep that lost performs no effect at all. If the
    // removal then fails, the claim is given back before the error returns.
    const [claimed] = await repository.decideReports({ reportId: report.id, status: REPORT_STATUSES.RESOLVED_ACTION,
      resolvedBy: req.privilegedActor.id });
    if (!claimed) return res.status(409).json({ code: "report_already_decided", error: "This report has already been decided" });
    let updated;
    let childSafetyOutcome = null;
    try {
      // MAIN-B5 C5-6.7 (owner option A, part 3): before the content is hidden,
      // audit the intent fail-closed, open (or reuse) its child-safety case and
      // preserve the original post, account and upload metadata for a year in
      // restricted storage (migration D6). No preservation, no removal: the
      // claim is given back and the operator retries. Nobody is notified.
      if (childSafetySubject) {
        await recordDecisionAudit({
          actorAccountId: req.privilegedActor.id, actorTier: req.privilegedActor.tier,
          actionType: PRIV_AUDIT_ACTIONS.CONTENT_REMOVED, targetType: PRIV_AUDIT_TARGETS.CONTENT,
          targetId: `${subjectType}:${subjectId}`,
          payload: { phase: "authorized", restrictedChildSafety: true, action: "remove", reportId: report.id,
            preservationReportId: preservationAnchor.id },
          ipAddress: req.ip, sessionId: req.privilegedSession?.id || null,
        }, { required: true });
        const { caseReference } = await childSafety.openCase({ actorId: req.privilegedActor.id, subjectType, subjectId,
          assessmentRef: `content-report:${preservationAnchor.id}` });
        const { data: preservedUntil, error: preservationError } = await supabase.rpc("preserve_child_safety_report_subject_v1", {
          p_case: caseReference, p_actor: req.privilegedActor.id, p_report: preservationAnchor.id,
        });
        if (String(preservationError?.message || "").includes("preservation_object_removal_started")) {
          // R7: some original's deletion had already begun, so it can't be
          // preserved and nothing is claimed. Not transient: say what to do.
          throw Object.assign(new Error("Some of this content's media was already being deleted, so its evidence cannot be fully preserved. Nothing was removed. Quarantine it from its queue item and record this on its child-safety case."),
            { status: 409, code: "child_safety_preservation_incomplete" });
        }
        if (preservationError || !preservedUntil) {
          logger.error({ err: preservationError, reportId: report.id, context: "privilegeRouter.decide.childSafety" },
            "Child-safety preservation failed; the content was not removed");
          throw Object.assign(new Error("The evidence could not be preserved, so nothing was removed. Try again."),
            { status: 503, code: "child_safety_preservation_unavailable", retryAfter: 5 });
        }
        childSafetyOutcome = { caseReference, preservedUntil };
      }
      // A reported post or comment that no automated check ever touched has
      // no state row for a removal to act on. Create one (never replacing a
      // row a trigger or another person wrote meanwhile), then remove through
      // the ordinary path.
      if (!(await repository.getSubjectState(subjectType, subjectId))) {
        const owner = await resolveReportSubjectOwner(subjectType, subjectId);
        if (!owner) {
          throw Object.assign(new Error("The reported content no longer exists"), { status: 404, code: "report_subject_not_found" });
        }
        await repository.upsertSubjectState({
          subjectType, subjectId,
          originArchitecture: report.origin_architecture || owner.originArchitecture || "main",
          verseType: report.verse_type || owner.verseType || null,
          ownerUserId: owner.ownerUserId, ownerSubaccountId: owner.ownerSubaccountId,
          visibilityState: VISIBILITY_STATES.VISIBLE, decisionState: DECISION_STATES.PENDING_REVIEW,
          reasonCodes: [report.reason_code], automatic: true,
        });
      }
      const reasonCodes = validateHumanReasonCodes([report.reason_code]);
      ({ updated } = await performContentRemoval(req, { subjectType, subjectId, reasonCodes, note }));
    } catch (effectError) {
      await repository.releaseReportClaim({ reportId: report.id, previousStatus: report.status,
        claimedStatus: REPORT_STATUSES.RESOLVED_ACTION, claimedBy: req.privilegedActor.id })
        .catch((releaseError) => logger.error({ err: releaseError, reportId: report.id, context: "privilegeRouter.decide.release" },
          "Report decision claim could not be released after a failed removal"));
      throw effectError;
    }
    // R6: without the preservation, a CSAM report (even one filed meanwhile)
    // stays open and pinned; it is never closed through another reason.
    const others = await repository.decideReports({ subjectType, subjectId, status: REPORT_STATUSES.RESOLVED_ACTION,
      resolvedBy: req.privilegedActor.id, allForSubject: true,
      excludeReasonCodes: childSafetyOutcome ? null : childSafetyReasonCodes() });
    const resolvedReportIds = [claimed.id, ...others.map((row) => row.id).filter((id) => id !== claimed.id)];
    await recordDecisionAudit({
      actorAccountId: req.privilegedActor.id, actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.REPORT_RESOLVED, targetType: PRIV_AUDIT_TARGETS.CONTENT, targetId: report.id,
      payload: { decision, status: REPORT_STATUSES.RESOLVED_ACTION, subjectType, subjectId, reasonCode: report.reason_code,
        resolvedReportIds, note },
      ipAddress: req.ip, sessionId: req.privilegedSession.id,
    });
    return res.json({ decision, report: claimed, updated, resolvedReportIds,
      ...(childSafetyOutcome ? { childSafety: childSafetyOutcome } : {}) });
  } catch (err) {
    if (err?.retryAfter) res.set("Retry-After", String(err.retryAfter));
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/reports/:reportId/escalate", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "escalate_report");

    const report = await repository.updateReportStatus(req.params.reportId, {
      status: REPORT_STATUSES.ESCALATED,
    });

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.REPORT_ESCALATED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: req.params.reportId,
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    return res.json({ report });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ─── User Management ────────────────────────────────────────────────

// CLOSURE PHASE — migrated to the operation engine.
//
// The RESPONSE CONTRACT is unchanged: `{ restricted, durationHours,
// restrictedUntil, sessionsRevoked, sessionRevocationFailed }` is exactly what
// UserDetailScreen already reads, and `_controlPlane` is additive.
//
// What changed is everything the operator cannot see: a reason is now required,
// a durable run is written before the effect, the audit is durable-or-refuse,
// the restriction is verified by reading back the row main-user authentication
// actually consults, and an unverifiable outcome holds the run open. There is
// still no step-up — see `RISK_LEVEL.MODERATED_SUBJECT_MUTATION` for why that
// is a classification decision rather than an exemption.
router.post("/users/:userId/restrict", async (req, res) => {
  try {
    const outcome = await executeOperation({
      operationId: "platform.users.restrict",
      actor: actorFromPrivilegedRequest(req),
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      params: {
        userId: req.params.userId,
        durationHours: req.body?.duration,
        reasons: req.body?.restrictions?.reasons,
      },
      reason: req.body?.reason ?? req.body?.restrictions?.note ?? null,
      previewPayload: req.body?.previewPayload,
      ipAddress: req.ip,
    });
    // A run that landed open is not a 200. An operator whose console says "OK"
    // after an unverifiable restriction has been told the wrong thing.
    return res.status(outcome.ok ? 200 : 409).json({
      restricted: outcome.result.restricted,
      durationHours: outcome.result.durationHours,
      restrictedUntil: outcome.result.restrictedUntil,
      sessionsRevoked: outcome.result.sessionsRevoked,
      sessionRevocationFailed: outcome.result.sessionRevocationFailed,
      _controlPlane: {
        operationId: outcome.operationId,
        correlationId: outcome.evidence.correlationId,
        runId: outcome.run?.id ?? null,
        state: outcome.state,
        verification: outcome.verification,
      },
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code, detail: err.detail || null });
  }
});

router.post("/users/:userId/ban", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "ban_user");
    const userId = req.params.userId;
    const { reason } = req.body;

    // A restricted child-safety code already on the account is kept.
    const priorProfileState = await repository.getSubjectState("user_profile", String(userId));
    await repository.upsertSubjectState({
      subjectType: "user_profile",
      subjectId: String(userId),
      originArchitecture: "main",
      ownerUserId: Number(userId),
      visibilityState: VISIBILITY_STATES.REMOVED,
      decisionState: DECISION_STATES.ACTIONED,
      reasonCodes: preserveRestrictedCodes(priorProfileState?.reason_codes, [reason || "other"]),
      actionedBy: req.privilegedActor.id,
      metadata: { ban_type: "permanent" },
    });

    const sessionRevocation = await revokeMainUserAccess(userId, "ban");

    recordPrivilegedEvent({
      subjectType: "user_profile",
      subjectId: String(userId),
      eventType: MOD_EVENT_TYPES.ACCOUNT_BANNED,
      actor: req.privilegedActor,
      newState: { visibility: VISIBILITY_STATES.REMOVED, decision: DECISION_STATES.ACTIONED },
      reasonCodes: [reason || "other"],
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.USER_BANNED,
      targetType: PRIV_AUDIT_TARGETS.USER,
      targetId: userId,
      payload: { reason, ban_type: "permanent" },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    return res.json({ banned: true, ...sessionRevocation });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/users/:userId/suspend", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "suspend_user");
    const userId = req.params.userId;
    const { reason, duration_days } = req.body;
    const days = Math.max(1, Math.min(365, parseInt(duration_days) || 7));
    const suspendedUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

    // A restricted child-safety code already on the account is kept.
    const priorProfileState = await repository.getSubjectState("user_profile", String(userId));
    await repository.upsertSubjectState({
      subjectType: "user_profile",
      subjectId: String(userId),
      originArchitecture: "main",
      ownerUserId: Number(userId),
      visibilityState: VISIBILITY_STATES.REMOVED,
      decisionState: DECISION_STATES.ACTIONED,
      reasonCodes: preserveRestrictedCodes(priorProfileState?.reason_codes, [reason || "other"]),
      actionedBy: req.privilegedActor.id,
      metadata: { ban_type: "suspension", suspended_until: suspendedUntil },
    });

    const sessionRevocation = await revokeMainUserAccess(userId, "suspend");

    recordPrivilegedEvent({
      subjectType: "user_profile",
      subjectId: String(userId),
      eventType: MOD_EVENT_TYPES.ACCOUNT_RESTRICTED,
      actor: req.privilegedActor,
      newState: { visibility: VISIBILITY_STATES.REMOVED, decision: DECISION_STATES.ACTIONED },
      reasonCodes: [reason || "other"],
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.USER_RESTRICTED,
      targetType: PRIV_AUDIT_TARGETS.USER,
      targetId: userId,
      payload: { reason, ban_type: "suspension", duration_days: days, suspended_until: suspendedUntil },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    return res.json({ suspended: true, duration_days: days, suspended_until: suspendedUntil, ...sessionRevocation });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/users/:userId/lift-ban", async (req, res) => {
  try {
    const actor = req.privilegedActor;
    const userId = req.params.userId;

    const prev = await repository.getSubjectState("user_profile", String(userId));
    const isOwnBan = prev && prev.actioned_by === actor.id;

    if (isOwnBan) {
      assertCan(actor, "lift_own_ban");
    } else {
      assertCan(actor, "lift_any_ban");
    }
    const guard = await assertMayDecideSubject({ actor, action: "lift_ban", subjectType: "user_profile", subjectId: String(userId), state: prev });
    if (guard.restricted) {
      await recordDecisionAudit({
        actorAccountId: actor.id, actorTier: actor.tier, actionType: PRIV_AUDIT_ACTIONS.USER_BAN_LIFTED,
        targetType: PRIV_AUDIT_TARGETS.USER, targetId: userId,
        payload: { phase: "authorized", restrictedChildSafety: true }, ipAddress: req.ip, sessionId: req.privilegedSession.id,
      }, { required: true });
    }

    await repository.updateSubjectState("user_profile", String(userId), {
      visibility_state: VISIBILITY_STATES.VISIBLE,
      decision_state: DECISION_STATES.CLEAN,
      actioned_by: actor.id,
    });

    await recordDecisionAudit({
      actorAccountId: actor.id,
      actorTier: actor.tier,
      actionType: PRIV_AUDIT_ACTIONS.USER_BAN_LIFTED,
      targetType: PRIV_AUDIT_TARGETS.USER,
      targetId: userId,
      payload: { liftedOwnBan: isOwnBan },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    });

    return res.json({ banLifted: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ─── Root-only: Erase user (atomic cascade delete via DB transaction) ─

router.post("/users/:userId/erase", async (req, res) => {
  try {
    const actor = req.privilegedActor;
    const userId = parseInt(req.params.userId);
    if (!userId || isNaN(userId)) return res.status(400).json({ error: "Invalid user ID" });

    assertCan(actor, "erase_user");
    const approval = requireStrongApproval(req, res, {
      typedAck: "ERASE USER",
      reasonRequired: true,
    });
    if (!approval) return;

    const action = "erase_user";
    const scope = { userId, mode: "erase", approval };
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action,
      targetType: "user",
      targetId: String(userId),
      scope,
    });
    if (!gate) return;

    const run = await opsRunLedger.startRun({
      commandKey: action,
      actor,
      session: req.privilegedSession,
      scope,
      dryRun: false,
      intentId: gate.intentId,
      ipAddress: req.ip,
    });

    try {
      const result = await executeReviewedErasure(userId);
      await opsRunLedger.completeRun(run.id, result);

      await auditService.recordAuditEventRequired({
        actorAccountId: actor.id, actorTier: actor.tier, actionType: PRIV_AUDIT_ACTIONS.USER_ERASED,
        targetType: "platform", targetId: String(result.requestId),
        payload: { requestId:result.requestId, runId:run.id, intentId:gate.intentId },
        ipAddress:req.ip, sessionId:req.privilegedSession.id, stepUpVerified:gate.ctx.stepUpVerified,
      });

      return res.json({ erased: true, ...result, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ─── Root-only: Purge moderation records for an already-erased user ──

router.post("/users/:userId/purge-records", (req,res) => {
  try {
    assertCan(req.privilegedActor,"erase_user");
    return res.status(409).json({code:"individual_record_review_required",
      error:"Use the restricted legalAdminRecords review task to assess each record, remove or redact it, and respect justified holds. Bulk moderation-record deletion is unavailable."});
  } catch(error){return res.status(error.status||403).json({error:error.message});}
});

// Admin/root: post-purge verification. Existing root review APIs remain for
// historical records, but neither review is a prerequisite for erasure.
router.get("/deletion-requests/verifications", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "verify_account_deletion", { ipAddress: req.ip, sessionId: req.privilegedSession.id });
    const after = req.query.after == null ? null : deletionReview.parseRequestId(req.query.after);
    if (req.query.after != null && !after) return res.status(400).json({ code: "invalid_cursor" });
    return res.json(await deletionVerification.listDeletionVerifications({ after, state: req.query.state }));
  } catch (err) { return deletionReviewError(res, err); }
});
router.post("/deletion-requests/verifications/:requestId", async (req, res) => {
  try {
    const actor = req.privilegedActor;
    assertCan(actor, "verify_account_deletion", { ipAddress: req.ip, sessionId: req.privilegedSession.id });
    const requestId = deletionReview.parseRequestId(req.params.requestId);
    if (!requestId) return res.status(400).json({ code: "invalid_request_id" });
    const decision = deletionVerification.verificationDecision(req.body);
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action: "verify_account_deletion", targetType: "platform", targetId: `deletion-verification:${requestId}`,
      scope: { requestId, ...decision },
    });
    if (!gate) return;
    return res.json(await deletionVerification.recordDeletionVerification({ actor, requestId, decision }));
  } catch (err) { return deletionReviewError(res, err); }
});

// ─── Root-only: deletion review (PS-DEL-API-008) ─────────────────────
//
// Legacy review endpoints, retained for existing records and root tooling.
// These are no longer purge gates. Previously recorded by the root
// account: open the request's privacy_request task, decide each staff record
// that names the person, and sign the copy-review attestation. Each mutation
// needs a fresh action-bound intent whose scope binds the exact decisions. The
// purge itself still runs through the scheduler or /users/:userId/erase.

function deletionReviewError(res, err) {
  const body = { error: err.message, code: err.code || undefined };
  if (Number.isInteger(err.applied)) body.applied = err.applied;
  return res.status(err.status || 500).json(body);
}

router.get("/deletion-requests", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "review_account_deletion", { ipAddress: req.ip, sessionId: req.privilegedSession.id });
    return res.json({ requests: await deletionReview.listDeletionRequests() });
  } catch (err) {
    return deletionReviewError(res, err);
  }
});

router.post("/deletion-requests/:requestId/review", async (req, res) => {
  try {
    const actor = req.privilegedActor;
    const requestId = deletionReview.parseRequestId(req.params.requestId);
    if (!requestId) return res.status(400).json({ code: "invalid_request_id", error: "Invalid deletion request" });
    assertCan(actor, "review_account_deletion", { ipAddress: req.ip, sessionId: req.privilegedSession.id });
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action: "review_account_deletion", targetType: "platform", targetId: `deletion-request:${requestId}`,
      scope: { requestId, step: "open" },
    });
    if (!gate) return;
    return res.json(await deletionReview.openDeletionReview({ actor, requestId }));
  } catch (err) {
    return deletionReviewError(res, err);
  }
});

router.get("/deletion-requests/:requestId/review", async (req, res) => {
  try {
    const actor = req.privilegedActor;
    const requestId = deletionReview.parseRequestId(req.params.requestId);
    const taskId = deletionReview.parseTaskId(req.query.taskId);
    if (!requestId || !taskId) return res.status(400).json({ code: "invalid_review", error: "A deletion request and its review task are required" });
    assertCan(actor, "review_account_deletion", { ipAddress: req.ip, sessionId: req.privilegedSession.id });
    const review = await deletionReview.getDeletionReview({ actor, requestId, taskId });
    // Reading staff records about a person is itself recorded, before they are
    // returned. Strings only: a numeric value equal to the person's id would
    // make this row a candidate of the purge it serves.
    await auditService.recordAuditEventRequired({
      actorAccountId: actor.id, actorTier: actor.tier, actionType: "account_deletion_review_read",
      targetType: "platform", targetId: taskId, payload: { step: "status" },
      ipAddress: req.ip, sessionId: req.privilegedSession.id,
    });
    return res.json(review);
  } catch (err) {
    return deletionReviewError(res, err);
  }
});

router.post("/deletion-requests/:requestId/records", async (req, res) => {
  try {
    const actor = req.privilegedActor;
    const requestId = deletionReview.parseRequestId(req.params.requestId);
    const taskId = deletionReview.parseTaskId(req.body?.taskId);
    const reviews = Array.isArray(req.body?.reviews) ? req.body.reviews : null;
    if (!requestId || !taskId || !reviews) return res.status(400).json({ code: "invalid_review", error: "A request, its review task and record decisions are required" });
    assertCan(actor, "review_account_deletion", { ipAddress: req.ip, sessionId: req.privilegedSession.id });
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action: "review_account_deletion", targetType: "platform", targetId: `deletion-request:${requestId}`,
      scope: { requestId, taskId, step: "records", reviewsSha256: deletionReview.reviewsDigest(reviews) },
    });
    if (!gate) return;
    return res.json(await deletionReview.applyDeletionReviews({ actor, requestId, taskId, reviews }));
  } catch (err) {
    return deletionReviewError(res, err);
  }
});

router.post("/deletion-requests/:requestId/copy-review", async (req, res) => {
  try {
    const actor = req.privilegedActor;
    const requestId = deletionReview.parseRequestId(req.params.requestId);
    const taskId = deletionReview.parseTaskId(req.body?.taskId);
    if (!requestId || !taskId) return res.status(400).json({ code: "invalid_review", error: "A deletion request and its review task are required" });
    const outcome = String(req.body?.outcome || "");
    const reason = String(req.body?.reason ?? "");
    const nextReviewAt = req.body?.nextReviewAt ? String(req.body.nextReviewAt) : null;
    assertCan(actor, "review_account_deletion", { ipAddress: req.ip, sessionId: req.privilegedSession.id });
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action: "review_account_deletion", targetType: "platform", targetId: `deletion-request:${requestId}`,
      scope: { requestId, taskId, step: "copy_review", outcome, nextReviewAt, reasonSha256: deletionReview.reasonDigest(reason) },
    });
    if (!gate) return;
    return res.json(await deletionReview.recordDeletionCopyReview({ actor, requestId, taskId, outcome, reason, nextReviewAt }));
  } catch (err) {
    return deletionReviewError(res, err);
  }
});

// ─── TAKE IT DOWN notices (PS-SAFE-API-012) ──────────────────────────
//
// Every open notice with its 48-hour deadline, oldest deadline first. Reading
// a notice shows the requester's contact and the locations they named, so the
// read is recorded first (strings only). Removing the content itself uses the
// ordinary moderation actions; this records the decision on the notice.
const TAKEDOWN_REFERENCE = /^TD-[A-HJ-NP-Z2-9]{10}$/;

router.get("/takedown-requests", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "view_takedown_requests", { ipAddress: req.ip, sessionId: req.privilegedSession.id });
    const status = req.query.status === "all" ? "all" : "open";
    // Every open notice (#1392 class); the all-notices view says when it stopped (truncated).
    return res.json(await takedownRequests.listTakedownRequests({ status }));
  } catch (err) { return res.status(err.status || 500).json({ error: err.message, code: err.code }); }
});

router.get("/takedown-requests/:reference", async (req, res) => {
  try {
    const actor = req.privilegedActor;
    assertCan(actor, "view_takedown_requests", { ipAddress: req.ip, sessionId: req.privilegedSession.id });
    if (!TAKEDOWN_REFERENCE.test(req.params.reference)) return res.status(404).json({ code: "takedown_request_not_found", error: "Takedown request not found" });
    // #1392 R3: `after` continues the outstanding-work list (the item key the previous page ended at).
    const after = req.query.after == null ? null : String(req.query.after);
    if (after != null && !takedownRequests.WORK_ITEM_KEY.test(after)) return res.status(400).json({ code: "takedown_work_cursor_invalid", error: "Unknown work cursor" });
    const request = await takedownRequests.getTakedownRequest(req.params.reference, { after });
    await auditService.recordAuditEventRequired({
      actorAccountId: actor.id, actorTier: actor.tier, actionType: "takedown_request_read",
      targetType: "platform", targetId: req.params.reference, payload: { step: "detail" },
      ipAddress: req.ip, sessionId: req.privilegedSession.id,
    });
    return res.json({ request });
  } catch (err) { return res.status(err.status || 500).json({ error: err.message, code: err.code }); }
});

router.post("/takedown-requests/:reference/decision", async (req, res) => {
  let removal = null;
  let ran = null;
  try {
    const actor = req.privilegedActor;
    assertCan(actor, "decide_takedown_request", { ipAddress: req.ip, sessionId: req.privilegedSession.id });
    if (!TAKEDOWN_REFERENCE.test(req.params.reference)) return res.status(404).json({ code: "takedown_request_not_found", error: "Takedown request not found" });
    const reference = req.params.reference;
    const decision = String(req.body?.decision || "");
    // PS-ADMIN-API-054 class (the iMac's review of 2c34e54a, A): a required
    // attempt row before the change, then the decided row only when the
    // decision was recorded, else a failed row with its code and failed step.
    //
    // PS-SAFE-API-012 copy removal: `removed` runs one removal RUN over the
    // notice's DURABLE work (iMac #1377 R3, #1387 R3): the copy lookup by the
    // named items and every hash the notice recorded; the work recorded before
    // anything is removed (plan); every outstanding named item and the next
    // batch of copies through the ordinary removal (remove_content), each
    // checked first; the operator's hand-removal attestations and explicit
    // withdrawals (with reasons). The run is recorded append-only; the notice
    // closes only when the database counts nothing outstanding. Otherwise it
    // stays open with its original deadline: 409 takedown_removal_incomplete
    // with what was done and what is left.
    const result = await auditedChange({
      actor, reqContext: { ipAddress: req.ip, sessionId: req.privilegedSession.id },
      actionType: "takedown_request_decided", targetType: "platform", targetId: reference, payload: { decision },
    }, async (step) => {
      takedownRequests.validateTakedownDecision({ decision, note: req.body?.note });
      if (decision === "removed") {
        assertCan(actor, "remove_content", { ipAddress: req.ip, sessionId: req.privilegedSession.id });
        const named = parseNamedSubjects(req.body?.subjects);
        const attested = parseManualResolved(req.body?.manualResolved);
        const withdrawals = parseWithdrawals(req.body?.withdraw);
        const notice = await takedownRequests.getTakedownRequest(reference);
        if (!["received", "in_review"].includes(notice.status)) {
          throw Object.assign(new Error("This request is already closed"), { status: 409, code: "takedown_request_closed" });
        }
        // Every hash the notice recorded (#1392 R3); past the enforced limit the run says so and can't close.
        const known = await takedownRequests.loadRemovalHashes(reference);
        removal = await step("remove_takedown_content", () => removeTakedownContent({
          reference, named, knownHashes: known.hashes, knownHashesComplete: known.complete, attested, withdrawals, note: String(req.body?.note ?? "").trim(),
          findCopies: (subjects, hashes) => findIdenticalCopies(subjects, { knownHashes: hashes }),
          plan: ({ hashes, items }) => takedownRequests.planTakedownRemoval({ reference, hashes, items }),
          removeSubject: (subject) => removeTakedownSubject(req, reference, subject),
        }));
        ran = await step("record_takedown_removal", () => takedownRequests.recordTakedownRemoval({
          reference, actor, record: removal.record, settle: removal.settle, note: req.body?.note }));
        removal.record = { ...removal.record, namedOutstanding: ran.namedOutstanding, copiesOutstanding: ran.copiesOutstanding, complete: ran.closed };
        if (!ran.closed) {
          throw Object.assign(new Error("Removal is not complete. The notice stays open with its deadline; check the outstanding items and decide again."),
            { status: 409, code: "takedown_removal_incomplete" });
        }
        return { result: { reference, status: ran.status, decided_at: ran.decidedAt },
          auditPayload: { run: ran.run, copiesRemoved: removal.record.copiesRemoved, copiesOutstanding: removal.record.copiesOutstanding } };
      }
      const decided = await step("decide_takedown_request", () => takedownRequests.decideTakedownRequest({
        reference, decision, note: req.body?.note, actor }));
      return { result: decided, auditPayload: {} };
    });
    return res.json({ ok: true, ...result, removal: removal?.record ?? null, run: ran?.run ?? null });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code, ...(removal ? { removal: removal.record } : {}),
      ...(ran ? { run: ran.run, noticeStatus: ran.status } : {}) });
  }
});

/**
 * One named item or copy of a TAKE IT DOWN removal. An item no automated check
 * or report ever touched has no moderation state; create one (never replacing a
 * row written meanwhile), as the report decision does, then remove it through
 * the ordinary path. Outcomes: removed, already_removed, not_found (failures throw).
 */
async function removeTakedownSubject(req, reference, { subjectType, subjectId }) {
  const current = await repository.getSubjectState(subjectType, subjectId);
  if (current?.visibility_state === VISIBILITY_STATES.REMOVED) return { outcome: "already_removed" };
  if (!current) {
    const owner = await resolveTakedownSubjectOwner(subjectType, subjectId);
    if (!owner) return { outcome: "not_found" };
    await repository.upsertSubjectState({
      subjectType, subjectId,
      originArchitecture: owner.originArchitecture || "main", verseType: owner.verseType || null,
      ownerUserId: owner.ownerUserId, ownerSubaccountId: owner.ownerSubaccountId,
      visibilityState: VISIBILITY_STATES.VISIBLE, decisionState: DECISION_STATES.PENDING_REVIEW,
      reasonCodes: [...TAKEDOWN_REASON_CODES], automatic: true,
    });
  }
  await performContentRemoval(req, { subjectType, subjectId,
    reasonCodes: validateHumanReasonCodes([...TAKEDOWN_REASON_CODES]), note: `TAKE IT DOWN ${reference}` });
  return { outcome: "removed" };
}

// ─── Held text (PS-SAFE-API-011 hold tier) ────────────────────────────
//
// The queue shows each held text to the moderator (the privacy text says so),
// so its read is recorded (a count, never text). A release performs the
// original write as the sender (heldTextRelease.js); a refusal writes nothing.
// Both decisions are correlated audits (auditedChange): attempted, then the
// completed row with the outcome (released, or release_failed with the
// route's code), or a failed row with the code (retry, in doubt, conflict).
const HELD_TEXT_ID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

router.get("/held-texts", async (req, res) => {
  try {
    const actor = req.privilegedActor;
    assertCan(actor, "view_held_texts", { ipAddress: req.ip, sessionId: req.privilegedSession.id });
    const items = await heldTexts.listHeldQueue({ limit: req.query.limit });
    await auditService.recordAuditEventRequired({
      actorAccountId: actor.id, actorTier: actor.tier, actionType: "held_text_queue_read",
      targetType: PRIV_AUDIT_TARGETS.CONTENT, targetId: null, payload: { count: items.length },
      ipAddress: req.ip, sessionId: req.privilegedSession.id,
    });
    res.set("Cache-Control", "no-store");
    return res.json({ items });
  } catch (err) { return res.status(err.status || 500).json({ error: err.message, code: err.code }); }
});

async function decideHeldText(req, res, decision) {
  try {
    const actor = req.privilegedActor;
    assertCan(actor, "decide_held_text", { ipAddress: req.ip, sessionId: req.privilegedSession.id });
    const heldId = String(req.params.heldId || "");
    if (!HELD_TEXT_ID.test(heldId)) return res.status(404).json({ code: "held_text_not_found", error: "Held text not found" });
    const result = await auditedChange({
      actor, reqContext: { ipAddress: req.ip, sessionId: req.privilegedSession.id },
      actionType: decision === "release" ? "held_text_release" : "held_text_refusal",
      targetType: PRIV_AUDIT_TARGETS.CONTENT, targetId: heldId, payload: { decision },
    }, async (step) => {
      const outcome = decision === "release"
        ? await step("release_as_sender", () => heldTexts.releaseHeldText({ heldId, actor }, { dispatch: dispatchHeldRelease }))
        : await step("refuse", () => heldTexts.refuseHeldText({ heldId, actor }));
      return { result: outcome, auditPayload: { outcome: outcome.state, detail: outcome.detail, notice: outcome.notice } };
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    // An in-doubt release says whether Release may try again (a receipt makes
    // a repeat write at most one) or it closes unresolved at expiry.
    return res.status(err.status || 500).json({ error: err.message, code: err.code, detail: err.detail,
      ...(typeof err.replayable === "boolean" ? { replayable: err.replayable } : {}) });
  }
}
router.post("/held-texts/:heldId/release", (req, res) => decideHeldText(req, res, "release"));
router.post("/held-texts/:heldId/refuse", (req, res) => decideHeldText(req, res, "refuse"));

// ─── Store age revocations (PS-AGE-API-031) ──────────────────────────
//
// Google Play lists revoked parental approvals by installId (Play Console >
// Age signals > Revoked app approvals, CSV). Root submits the ids; matched
// Android signals are marked revoked and each account is held. Ids in, counts
// out: the ids are bound by digest into the intent and the audit, never echoed.
const STORE_REVOCATION_TARGET = "store-age-revocations";
router.post("/age-signals/revocations", async (req, res) => {
  try {
    const actor = req.privilegedActor;
    assertCan(actor, "apply_store_age_revocations", { ipAddress: req.ip, sessionId: req.privilegedSession.id });
    const raw = Array.isArray(req.body?.installIds) ? req.body.installIds : null;
    if (!raw || !raw.length || raw.length > accountAgeSignals.MAX_REVOCATIONS_PER_SUBMIT) {
      return res.status(400).json({ code: "invalid_revocations", error: `Submit between 1 and ${accountAgeSignals.MAX_REVOCATIONS_PER_SUBMIT} install ids` });
    }
    const valid = accountAgeSignals.installIdsDigestInput(raw).split("\n").filter(Boolean);
    if (valid.length !== new Set(raw).size) {
      return res.status(400).json({ code: "invalid_install_id", error: "Every entry must be a Play install id", invalid: new Set(raw).size - valid.length });
    }
    const installIdsSha256 = accountAgeSignals.installIdsDigest(valid);
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action: "apply_store_age_revocations", targetType: "platform", targetId: STORE_REVOCATION_TARGET,
      scope: { step: "apply", count: valid.length, installIdsSha256 },
    });
    if (!gate) return;
    // Recorded before the change, so a hold never exists without its audit row.
    await auditService.recordAuditEventRequired({
      actorAccountId: actor.id, actorTier: actor.tier, actionType: "store_age_revocations_applied",
      targetType: "platform", targetId: STORE_REVOCATION_TARGET, payload: { submitted: valid.length, installIdsSha256 },
      ipAddress: req.ip, sessionId: req.privilegedSession.id,
    });
    const result = await accountAgeSignals.applyPlayRevocations(valid);
    return res.json({ ok: true, ...result });
  } catch (err) {
    const body = { code: err.code || "revocations_failed", error: err.status ? err.message : "Revocations could not be applied" };
    for (const k of ["submitted", "matched", "held"]) if (Number.isInteger(err[k])) body[k] = err[k];
    return res.status(err.status || 500).json(body);
  }
});

// ─── Account Management ─────────────────────────────────────────────

router.get("/accounts", async (req, res) => {
  try {
    const tier = req.query.tier || null;
    const includeInactive = String(req.query.includeInactive || "") === "true";
    const accounts = await managementService.listAccounts(req.privilegedActor, { tier, includeInactive });
    return res.json({ accounts });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/accounts/create", async (req, res) => {
  try {
    const requestedTier = String(req.body?.tier || "").trim();
    if (requestedTier !== PRIVILEGE_TIERS.MOD && requestedTier !== PRIVILEGE_TIERS.ADMIN) {
      return res.status(400).json({
        error: "Unsupported privileged account tier",
        code: "invalid_privileged_tier",
      });
    }
    let ctx = null;
    let run = null;
    let intentId = null;

    if (requestedTier === PRIVILEGE_TIERS.ADMIN) {
      const action = "promote_admin";
      assertCan(req.privilegedActor, action);
      const approval = requireStrongApproval(req, res, {
        typedAck: "CREATE ADMIN ACCOUNT",
        reasonRequired: true,
      });
      if (!approval) return;
      const ipAllowlist = Array.isArray(req.body?.ipAllowlist) ? req.body.ipAllowlist : [];
      const scope = {
        username: String(req.body?.username || "").trim(),
        tier: requestedTier,
        linkedUserId: req.body?.linkedUserId || null,
        ipAllowlist: ipAllowlist.map((entry) => String(entry || "").trim()).filter(Boolean),
        passwordProvided: Boolean(req.body?.password),
        approval,
      };
      const gate = await requireExecutionIntentOrStepUp(req, res, {
        action,
        targetType: "privileged_account",
        targetId: `new:${scope.username}`,
        scope,
      });
      if (!gate) return;
      ctx = gate.ctx;
      intentId = gate.intentId;
      run = await opsRunLedger.startRun({
        commandKey: action,
        actor: req.privilegedActor,
        session: req.privilegedSession,
        scope,
        intentId,
        ipAddress: ctx.ipAddress,
      });
    } else {
      ctx = await reqContext(req);
    }

    try {
      const { account, totpSecretPlain } = await managementService.createAccount(
        req.privilegedActor,
        req.body,
        ctx
      );

      if (run) {
        await opsRunLedger.completeRun(run.id, {
          accountId: account.id,
          username: account.username,
          tier: account.tier,
        });
      }

      return res.status(201).json({
        account: { id: account.id, username: account.username, tier: account.tier },
        totpSecret: totpSecretPlain, // shown once for initial TOTP setup
        runId: run?.id || null,
        intentId,
      });
    } catch (err) {
      if (run) await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/accounts/:accountId/suspend", async (req, res) => {
  try {
    const result = await managementService.suspendAccount(
      req.privilegedActor,
      req.params.accountId,
      await reqContext(req)
    );
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/accounts/:accountId/revoke", async (req, res) => {
  try {
    const targetAccountId = String(req.params.accountId || "").trim();
    const target = await accountModel.getAccountById(targetAccountId);
    if (!target) return res.status(404).json({ error: "Account not found" });

    if (target.tier === PRIVILEGE_TIERS.ADMIN) {
      const action = "revoke_admin";
      assertCan(req.privilegedActor, action);
      const approval = requireStrongApproval(req, res, {
        typedAck: "REVOKE ADMIN ACCOUNT",
        reasonRequired: true,
      });
      if (!approval) return;
      try {
        privilegeSafety.assertTargetTierAsymmetry({
          actor: req.privilegedActor,
          target,
          action,
        });
        privilegeSafety.assertNoSelfTarget({
          actor: req.privilegedActor,
          targetAccountId,
          action,
        });
      } catch (err) {
        return res.status(err.status || 403).json({
          error: err.message,
          code: err.code,
          details: err.details || null,
        });
      }
      const scope = {
        targetAccountId,
        targetTier: target.tier,
        targetUsername: target.username,
        approval,
      };
      const gate = await requireExecutionIntentOrStepUp(req, res, {
        action,
        targetType: "privileged_account",
        targetId: targetAccountId,
        scope,
      });
      if (!gate) return;
      const { ctx, intentId } = gate;
      const run = await opsRunLedger.startRun({
        commandKey: action,
        actor: req.privilegedActor,
        session: req.privilegedSession,
        scope,
        intentId,
        ipAddress: ctx.ipAddress,
      });
      try {
        const result = await managementService.revokeAccount(
          req.privilegedActor,
          targetAccountId,
          ctx
        );
        await opsRunLedger.completeRun(run.id, {
          targetAccountId,
          targetTier: target.tier,
          targetUsername: target.username,
        });
        return res.json({ ...result, runId: run.id, intentId });
      } catch (err) {
        await opsRunLedger.failRun(run.id, err);
        throw err;
      }
    }

    const result = await managementService.revokeAccount(
      req.privilegedActor,
      targetAccountId,
      await reqContext(req)
    );
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/accounts/:accountId/reactivate", async (req, res) => {
  try {
    const result = await managementService.reactivateAccount(
      req.privilegedActor,
      req.params.accountId,
      await reqContext(req)
    );
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/accounts/:accountId/reset-credentials", async (req, res) => {
  try {
    const targetAccountId = String(req.params.accountId || "").trim();
    if (!targetAccountId) return res.status(400).json({ error: "Invalid account id" });
    const target = await accountModel.getAccountById(targetAccountId);
    if (!target) return res.status(404).json({ error: "Account not found" });

    const { newPassword, resetTotp } = req.body;
    const action = "reset_privileged_credentials";
    assertCan(req.privilegedActor, action, { targetTier: target.tier });
    try {
      privilegeSafety.assertTargetTierAsymmetry({
        actor: req.privilegedActor,
        target,
        action,
      });
      privilegeSafety.assertNoSelfTarget({
        actor: req.privilegedActor,
        targetAccountId,
        action,
      });
    } catch (err) {
      return res.status(err.status || 403).json({
        error: err.message,
        code: err.code,
        details: err.details || null,
      });
    }

    const approval = requireStrongApproval(req, res, {
      typedAck: "RESET CREDENTIALS",
      reasonRequired: true,
    });
    if (!approval) return;

    const scope = {
      targetAccountId,
      passwordReset: Boolean(newPassword),
      totpReset: Boolean(resetTotp),
      approval,
    };
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action,
      targetType: "privileged_account",
      targetId: targetAccountId,
      scope,
    });
    if (!gate) return;
    const { ctx, intentId } = gate;

    const run = await opsRunLedger.startRun({
      commandKey: action,
      actor: req.privilegedActor,
      session: req.privilegedSession,
      scope,
      intentId,
      ipAddress: ctx.ipAddress,
    });

    try {
    const result = await managementService.resetCredentials(
      req.privilegedActor,
      targetAccountId,
      { newPassword, resetTotp },
      ctx
    );
      await opsRunLedger.completeRun(run.id, {
        targetAccountId,
        passwordReset: Boolean(newPassword),
        totpReset: Boolean(resetTotp),
      });
      return res.json({ ...result, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/accounts/:accountId/ip-allowlist", async (req, res) => {
  try {
    const targetAccountId = String(req.params.accountId || "").trim();
    if (!targetAccountId) return res.status(400).json({ error: "Invalid account id" });

    const target = await accountModel.getAccountById(targetAccountId);
    if (!target) return res.status(404).json({ error: "Account not found" });

    const action = "set_ip_allowlist";
    assertCan(req.privilegedActor, action, { targetTier: target.tier });
    try {
      privilegeSafety.assertTargetTierAsymmetry({
        actor: req.privilegedActor,
        target,
        action,
      });
    } catch (err) {
      return res.status(err.status || 403).json({
        error: err.message,
        code: err.code,
        details: err.details || null,
      });
    }

    const ipAllowlist = Array.isArray(req.body?.ipAllowlist) ? req.body.ipAllowlist : [];
    const scope = {
      targetAccountId,
      ipAllowlist: ipAllowlist.map((e) => String(e || "").trim()).filter(Boolean),
    };
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action,
      targetType: "privileged_account",
      targetId: targetAccountId,
      scope,
    });
    if (!gate) return;
    const { ctx, intentId } = gate;

    const run = await opsRunLedger.startRun({
      commandKey: action,
      actor: req.privilegedActor,
      session: req.privilegedSession,
      scope,
      intentId,
      ipAddress: ctx.ipAddress,
    });

    try {
      const result = await managementService.updateIpAllowlist(
        req.privilegedActor,
        targetAccountId,
        ipAllowlist,
        ctx,
      );
      await privilegeSafety.invalidatePrivilegedSessionsFor({
        targetAccountId,
        reason: "ip_allowlist_updated",
        actor: req.privilegedActor,
        session: req.privilegedSession,
        ipAddress: ctx.ipAddress,
      }).catch(() => {});
      await opsRunLedger.completeRun(run.id, { ipAllowlist: scope.ipAllowlist });
      return res.json({ ...result, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// ─── Privileged Session Inventory ───────────────────────────────────

router.get("/accounts/:accountId/sessions", async (req, res) => {
  try {
    const accountId = String(req.params.accountId || "").trim();
    if (!accountId) {
      return res.status(400).json({ error: "Invalid account id" });
    }
    const target = await accountModel.getAccountById(accountId);
    if (!target) return res.status(404).json({ error: "Account not found" });

    const action = target.tier === "mod" ? "manage_mods" : "manage_admins";
    assertCan(req.privilegedActor, action);

    const sessions = await authService.listActiveSessions({ accountId });
    return res.json({ sessions });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/sessions/:sessionId/revoke", async (req, res) => {
  try {
    const sessionMeta = await authService.getSessionMetaById(req.params.sessionId);
    if (!sessionMeta) return res.status(404).json({ error: "Session not found" });
    if (sessionMeta.invalidated_at) return res.json({ revoked: false, alreadyInvalid: true });

    const target = await accountModel.getAccountById(sessionMeta.account_id);
    if (!target) return res.status(404).json({ error: "Owning account not found" });

    const action = "revoke_sessions";
    assertCan(req.privilegedActor, action, { targetTier: target.tier });

    try {
      privilegeSafety.assertTargetTierAsymmetry({
        actor: req.privilegedActor,
        target,
        action,
      });
      privilegeSafety.assertNoSelfSessionRevoke({
        actor: req.privilegedActor,
        currentSessionId: req.privilegedSession.id,
        targetSessionId: req.params.sessionId,
      });
    } catch (err) {
      return res.status(err.status || 403).json({
        error: err.message,
        code: err.code,
        details: err.details || null,
      });
    }

    const scope = {
      targetAccountId: sessionMeta.account_id,
      targetSessionId: String(req.params.sessionId),
    };
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action,
      targetType: "privileged_session",
      targetId: String(req.params.sessionId),
      scope,
    });
    if (!gate) return;
    const { ctx, intentId } = gate;

    const run = await opsRunLedger.startRun({
      commandKey: action,
      actor: req.privilegedActor,
      session: req.privilegedSession,
      scope,
      intentId,
      ipAddress: ctx.ipAddress,
    });

    try {
      await authService.invalidateSession(req.params.sessionId);

      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: "session_revoked",
        targetType: "session",
        targetId: String(req.params.sessionId),
        payload: {
          targetAccountId: sessionMeta.account_id,
          targetUsername: target.username,
          sessionId: req.params.sessionId,
          runId: run.id,
          intentId,
        },
        ipAddress: ctx.ipAddress,
        sessionId: ctx.sessionId,
      }).catch((err) => logger.error({ err, context: 'sessionRevoke' }, 'Audit event write failed'));

      await opsRunLedger.completeRun(run.id, { revoked: true });
      return res.json({ revoked: true, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// ─── Policy Management ──────────────────────────────────────────────

router.get("/policy/versions", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "adjust_policy_thresholds");
    const versions = await repository.listPolicyVersions();
    return res.json({ versions });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/policy/active", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "adjust_policy_thresholds");
    const policy = await policyService.getActivePolicy();
    // F-24 — the field spec travels with the active policy so the editor
    // validates against THIS contract rather than a second copy maintained in
    // the frontend. Same reason the dev proxy is derived from the route
    // allowlist: a duplicated catalog drifts, a derived one cannot.
    return res.json({ policy, contract: POLICY_FIELD_SPEC });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/policy/create", async (req, res) => {
  try {
    const action = "create_policy_version";
    assertCan(req.privilegedActor, action);
    const { version, policyConfig } = req.body;

    // F-24 — the schema check the route never had. Until now anything that
    // parsed as JSON became a policy version, including `{}`, which is not
    // "no change": every accessor in policyService falls back to the
    // compile-time default, so an empty config silently discards the tuned
    // values and nothing on screen said so. Validated BEFORE the approval is
    // consumed, so a rejected draft does not burn a single-use intent.
    const existing = await repository.listPolicyVersions().catch(() => []);
    const labelCheck = validatePolicyVersionLabel(version, (existing || []).map((entry) => entry.version));
    const configCheck = validatePolicyConfig(policyConfig);
    if (!labelCheck.ok || !configCheck.ok) {
      return res.status(400).json({
        error: "The policy draft was rejected. Nothing was created.",
        code: "policy_invalid",
        errors: [...labelCheck.errors, ...configCheck.errors],
      });
    }

    const approval = requireStrongApproval(req, res, {
      typedAck: "CREATE POLICY",
      reasonRequired: true,
    });
    if (!approval) return;

    const scope = { version, policyConfig, approval };
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action,
      targetType: "policy",
      targetId: version,
      scope,
    });
    if (!gate) return;
    const { ctx, intentId } = gate;

    const run = await opsRunLedger.startRun({
      commandKey: action,
      actor: req.privilegedActor,
      session: req.privilegedSession,
      scope,
      intentId,
      ipAddress: ctx.ipAddress,
    });

    try {
      const policyVersion = await repository.createPolicyVersion({
        version,
        policyConfig,
        createdBy: req.privilegedActor.id,
      });

      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.POLICY_VERSION_CREATED,
        targetType: PRIV_AUDIT_TARGETS.POLICY,
        targetId: policyVersion.id,
        payload: { version, reason: approval.reason, runId: run.id, intentId },
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
        stepUpVerified: ctx.stepUpVerified,
      }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

      await opsRunLedger.completeRun(run.id, { policyId: policyVersion.id, version });
      return res.status(201).json({ policyVersion, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// ─── Intelligence Core — high-blast mutations ──────────────────────────────
//
// The reads live on the control-plane router. These are the writes, and they
// ride the SAME ladder as automation policy activation, in the same order:
//
//   assertCan -> requireStrongApproval -> requireExecutionIntentOrStepUp
//     -> opsRunLedger.startRun BEFORE the effect -> audit -> completeRun/failRun
//
// `target_type` is "policy" on every one of them because the live
// privilege_audit_log CHECK admits only six values and a routing or pricing
// revision is, precisely, a policy. Inventing "intelligence_routing" there
// would have been refused at write time, after the effect had already landed.

/** Preview an activation so an operator approves a DIFF, not a revision number. */
router.get("/intelligence/routing/:seq/preview", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "manage_intelligence_routing");
    const seq = Number(req.params.seq);
    return res.json(await intelligenceMutations.previewRoutingActivation({ seq }));
  } catch (err) {
    return res.status(err?.status || 500).json({ code: err?.code || "preview_failed", error: err?.message, detail: err?.detail ?? null });
  }
});

router.post("/intelligence/routing/:seq/activate", async (req, res) => {
  try {
    const action = "manage_intelligence_routing";
    assertCan(req.privilegedActor, action);
    const seq = Number(req.params.seq);
    const approval = requireStrongApproval(req, res, {
      typedAck: "ACTIVATE ROUTING",
      reasonRequired: true,
    });
    if (!approval) return;

    const scope = { revisionSeq: seq, approval };
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action, targetType: "policy", targetId: `intelligence_routing:${seq}`, scope,
    });
    if (!gate) return;
    const { ctx, intentId } = gate;

    const run = await opsRunLedger.startRun({
      commandKey: action, actor: req.privilegedActor, session: req.privilegedSession,
      scope, intentId, ipAddress: ctx.ipAddress,
    });

    try {
      const result = await intelligenceMutations.activateRoutingRevision({
        seq, privilegedAccountId: req.privilegedActor.id,
      });
      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id, actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.POLICY_ACTIVATED, targetType: PRIV_AUDIT_TARGETS.POLICY,
        targetId: `intelligence_routing:${seq}`,
        payload: { reason: approval.reason, runId: run.id, intentId,
                   changedRoutes: result.changedRoutes, diff: result.diff },
        ipAddress: req.ip, sessionId: req.privilegedSession.id, stepUpVerified: ctx.stepUpVerified,
      }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));
      await opsRunLedger.completeRun(run.id, { revisionSeq: seq, changedRoutes: result.changedRoutes });
      return res.json({ activated: result, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err?.status || 500).json({ code: err?.code || "activation_failed", error: err?.message, detail: err?.detail ?? null });
  }
});

/**
 * Stand routing down to the environment bootstrap.
 *
 * THE SAFE DIRECTION IS CHEAP. This is mod-tier and needs no execution intent,
 * because an emergency stop nobody can reach is not an emergency stop. It still
 * takes a typed acknowledgement and a reason, and it still writes a durable run.
 */
router.post("/intelligence/routing/rollback", async (req, res) => {
  try {
    const action = "halt_intelligence_routing";
    assertCan(req.privilegedActor, action);
    const approval = requireStrongApproval(req, res, {
      typedAck: "HALT ROUTING", reasonRequired: true,
    });
    if (!approval) return;

    const run = await opsRunLedger.startRun({
      commandKey: action, actor: req.privilegedActor, session: req.privilegedSession,
      scope: { approval }, intentId: null, ipAddress: req.ip,
    });
    try {
      const result = await intelligenceMutations.rollbackRoutingRevision({
        privilegedAccountId: req.privilegedActor.id,
      });
      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id, actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.POLICY_ACTIVATED, targetType: PRIV_AUDIT_TARGETS.POLICY,
        targetId: `intelligence_routing:rollback`,
        payload: { reason: approval.reason, runId: run.id, supersededSeq: result.supersededSeq },
        ipAddress: req.ip, sessionId: req.privilegedSession.id,
      }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));
      await opsRunLedger.completeRun(run.id, result);
      return res.json({ rolledBack: result, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err?.status || 500).json({ code: err?.code || "rollback_failed", error: err?.message });
  }
});

router.post("/intelligence/pricing/:seq/activate", async (req, res) => {
  try {
    const action = "manage_intelligence_pricing";
    assertCan(req.privilegedActor, action);
    const seq = Number(req.params.seq);
    const approval = requireStrongApproval(req, res, {
      typedAck: "ACTIVATE PRICING", reasonRequired: true,
    });
    if (!approval) return;

    const scope = { revisionSeq: seq, approval };
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action, targetType: "policy", targetId: `intelligence_pricing:${seq}`, scope,
    });
    if (!gate) return;
    const { ctx, intentId } = gate;

    const run = await opsRunLedger.startRun({
      commandKey: action, actor: req.privilegedActor, session: req.privilegedSession,
      scope, intentId, ipAddress: ctx.ipAddress,
    });
    try {
      const result = await intelligenceMutations.activatePricingRevision({
        seq, privilegedAccountId: req.privilegedActor.id,
      });
      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id, actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.POLICY_ACTIVATED, targetType: PRIV_AUDIT_TARGETS.POLICY,
        targetId: `intelligence_pricing:${seq}`,
        payload: { reason: approval.reason, runId: run.id, intentId, models: result.models },
        ipAddress: req.ip, sessionId: req.privilegedSession.id, stepUpVerified: ctx.stepUpVerified,
      }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));
      await opsRunLedger.completeRun(run.id, { revisionSeq: seq, rateCount: result.rateCount });
      return res.json({ activated: result, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err?.status || 500).json({ code: err?.code || "activation_failed", error: err?.message, detail: err?.detail ?? null });
  }
});

router.post("/intelligence/revalue", async (req, res) => {
  try {
    const action = "revalue_intelligence_calls";
    assertCan(req.privilegedActor, action);
    const approval = requireStrongApproval(req, res, {
      typedAck: "REVALUE CALLS", reasonRequired: true,
    });
    if (!approval) return;

    const scope = { approval };
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action, targetType: "policy", targetId: "intelligence_valuations", scope,
    });
    if (!gate) return;
    const { ctx, intentId } = gate;

    const run = await opsRunLedger.startRun({
      commandKey: action, actor: req.privilegedActor, session: req.privilegedSession,
      scope, intentId, ipAddress: ctx.ipAddress,
    });
    try {
      const result = await intelligenceMutations.revalueUnpricedCalls({
        privilegedAccountId: req.privilegedActor.id,
      });
      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id, actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.POLICY_ACTIVATED, targetType: PRIV_AUDIT_TARGETS.POLICY,
        targetId: "intelligence_valuations",
        payload: { reason: approval.reason, runId: run.id, intentId,
                   applied: result.applied, totalAmount: result.totalAmount },
        ipAddress: req.ip, sessionId: req.privilegedSession.id, stepUpVerified: ctx.stepUpVerified,
      }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));
      await opsRunLedger.completeRun(run.id, { applied: result.applied });
      return res.json({ revalued: result, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err?.status || 500).json({ code: err?.code || "revaluation_failed", error: err?.message });
  }
});

router.post("/policy/:policyId/activate", async (req, res) => {
  try {
    const action = "activate_policy";
    assertCan(req.privilegedActor, action);
    const policyId = String(req.params.policyId || "").trim();

    // F-24 — THE COMPARISON BASIS MUST STILL BE CURRENT.
    //
    // The operator reviewed a difference between some draft and whatever was
    // active when they opened the screen. If another Root activated something
    // in between, that difference no longer describes what this activation
    // would do. `expectedActivePolicyId` is the version they diffed against;
    // when it no longer matches, the activation is refused BEFORE the intent is
    // consumed and the current diff is returned for review.
    //
    // It is required rather than optional: making it optional would leave the
    // unchecked path reachable by omitting a field.
    const activeNow = await policyService.getActivePolicy();
    const expectedActivePolicyId = req.body?.expectedActivePolicyId;
    if (expectedActivePolicyId === undefined || expectedActivePolicyId === null) {
      return res.status(400).json({
        error: "This activation must state which active version it was compared against. Reload the policy screen and review the difference.",
        code: "comparison_basis_required",
      });
    }
    if (String(expectedActivePolicyId) !== String(activeNow?.id ?? "")) {
      const target = (await repository.listPolicyVersions({ limit: 100 }).catch(() => []))
        .find((entry) => String(entry.id) === policyId) || null;
      return res.status(409).json({
        error:
          "The active policy changed while this draft was being reviewed. Nothing was activated. "
          + "Review the difference against the version that is active now.",
        code: "comparison_basis_stale",
        activePolicyId: activeNow?.id ?? null,
        activeVersion: activeNow?.version ?? null,
        diff: target ? diffPolicyConfig(activeNow?.policy_config, target.policy_config) : null,
      });
    }

    const approval = requireStrongApproval(req, res, {
      typedAck: "ACTIVATE POLICY",
      reasonRequired: true,
    });
    if (!approval) return;

    const scope = { policyId, approval, expectedActivePolicyId: String(expectedActivePolicyId) };
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action,
      targetType: "policy",
      targetId: policyId,
      scope,
    });
    if (!gate) return;
    const { ctx, intentId } = gate;

    const run = await opsRunLedger.startRun({
      commandKey: action,
      actor: req.privilegedActor,
      session: req.privilegedSession,
      scope,
      intentId,
      ipAddress: ctx.ipAddress,
    });

    try {
      const activated = await repository.activatePolicyVersion(policyId);
      policyService.invalidatePolicyCache();

      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.POLICY_ACTIVATED,
        targetType: PRIV_AUDIT_TARGETS.POLICY,
        targetId: policyId,
        payload: { reason: approval.reason, runId: run.id, intentId },
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
        stepUpVerified: ctx.stepUpVerified,
      }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

      const appliedDiff = diffPolicyConfig(activeNow?.policy_config, activated?.policy_config);
      await opsRunLedger.completeRun(run.id, { policyId, changedSections: appliedDiff.entries.length });
      return res.json({ activated, runId: run.id, appliedDiff });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// ─── Emergency Controls ─────────────────────────────────────────────

// PHASE 2 — migrated. Response shape unchanged: `{ state }` at the top level,
// which is what EmergencyScreen reads. The Root gate is still the policy gate's
// `platform_kill_switch`; the engine runs it first and then adds the capability
// and scope decision on top.
router.get("/emergency/state", async (req, res) => {
  try {
    const outcome = await executeOperation({
      operationId: "platform.emergency.inspect",
      actor: actorFromPrivilegedRequest(req),
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      ipAddress: req.ip,
    });
    return res.json({
      state: outcome.result.state,
      _controlPlane: { operationId: outcome.operationId, correlationId: outcome.evidence.correlationId },
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/emergency/writes-disabled", async (req, res) => {
  try {
    const action = "platform_kill_switch";
    assertCan(req.privilegedActor, action);
    const approval = requireStrongApproval(req, res, {
      typedAck: "DISABLE WRITES",
      reasonRequired: true,
    });
    if (!approval) return;
    const scope = {
      state: "writes_disabled",
      message: String(req.body?.message || ""),
      approval,
    };
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action,
      targetType: "platform",
      targetId: "emergency_state",
      scope,
    });
    if (!gate) return;
    const { ctx, intentId } = gate;
    const run = await opsRunLedger.startRun({
      commandKey: action,
      actor: req.privilegedActor,
      session: req.privilegedSession,
      scope,
      intentId,
      ipAddress: ctx.ipAddress,
    });
    try {
      const result = await emergencyService.activateWritesDisabled(
        req.privilegedActor,
        { message: req.body.message },
        ctx
      );
      invalidateEmergencyCache(result);
      // R6 — immediate, on every instance. The watcher would find this within
      // its interval anyway; the direct emit is what meets the acceptance
      // target for a change made THROUGH the portal.
      notifyPrivilegedChange(PRIV_TOPIC.EMERGENCY, { state: result?.state || null });
      await opsRunLedger.completeRun(run.id, { state: "writes_disabled" });
      return res.json({ state: result, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// PHASE 2 §23 — the representative CRITICAL INTENT-BOUND migration.
//
// EVERY Phase 1 guarantee is preserved and none of them is re-implemented here:
// the typed acknowledgement, the required reason, the action/target/scope-bound
// single-use intent, and the durable pre-effect run are all demanded by
// `riskPolicy(SECURITY_CRITICAL)` and enforced by the engine.
//
// The intent binding material is passed through UNCHANGED — the same
// `{ state, message, approval }` scope object, the same `platform` /
// `emergency_state` target — so an intent issued by the existing Admin frontend
// still hashes to the same value. Rebinding it to the control plane's canonical
// scope would have been cleaner and would have broken every operator console.
//
// What is NEW, and what §11.6/§11.7 asked for:
//   · the durable emergency state is READ BACK and compared, so `completed`
//     rests on evidence rather than on the update call returning;
//   · when that read cannot answer, the run lands in `reconciliation_required`
//     with `effect_possible` and the response is a 409 — because during a
//     lockdown, "failed" is the single most dangerous wrong answer this console
//     can give.
router.post("/emergency/full-lockdown", async (req, res) => {
  try {
    const approval = requireStrongApproval(req, res, {
      typedAck: "FULL LOCKDOWN",
      reasonRequired: true,
    });
    if (!approval) return;

    // The exact Phase 1 binding material. Byte-identical to what the Admin
    // frontend hashed when it requested the intent.
    const intentScope = {
      state: "full_lockdown",
      message: String(req.body?.message || ""),
      approval,
    };

    const outcome = await executeOperation({
      operationId: "platform.emergency.full_lockdown",
      actor: actorFromPrivilegedRequest(req),
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      params: { message: req.body?.message },
      reason: approval.reason,
      typedAck: approval.typedAck,
      intentToken: req.body?.intentToken || req.get("x-execution-intent") || "",
      intent: {
        action: "platform_kill_switch",
        targetType: "platform",
        targetId: "emergency_state",
        scope: intentScope,
      },
      ipAddress: req.ip,
    });

    invalidateEmergencyCache(outcome.result?.state);
    notifyPrivilegedChange(PRIV_TOPIC.EMERGENCY, { state: outcome.result?.state?.state || null });

    if (!outcome.ok) {
      // The effect may have landed. Say so, with the run to look at.
      return res.status(409).json({
        state: outcome.result?.state ?? null,
        runId: outcome.run?.id ?? null,
        code: "verification_incomplete",
        error: outcome.state.lifecycleText,
        controlPlane: outcome,
      });
    }

    return res.json({
      state: outcome.result.state,
      runId: outcome.run?.id ?? null,
      _controlPlane: {
        operationId: outcome.operationId,
        correlationId: outcome.evidence.correlationId,
        verification: outcome.verification,
        state: outcome.state,
      },
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/emergency/deactivate", async (req, res) => {
  try {
    const action = "platform_kill_switch";
    assertCan(req.privilegedActor, action);
    const approval = requireStrongApproval(req, res, {
      typedAck: "DEACTIVATE EMERGENCY",
      reasonRequired: true,
    });
    if (!approval) return;
    const scope = { state: "normal", approval };
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action,
      targetType: "platform",
      targetId: "emergency_state",
      scope,
    });
    if (!gate) return;
    const { ctx, intentId } = gate;
    const run = await opsRunLedger.startRun({
      commandKey: action,
      actor: req.privilegedActor,
      session: req.privilegedSession,
      scope,
      intentId,
      ipAddress: ctx.ipAddress,
    });
    try {
      const result = await emergencyService.deactivateKillSwitch(req.privilegedActor, ctx);
      invalidateEmergencyCache(result);
      // R6 — immediate, on every instance. The watcher would find this within
      // its interval anyway; the direct emit is what meets the acceptance
      // target for a change made THROUGH the portal.
      notifyPrivilegedChange(PRIV_TOPIC.EMERGENCY, { state: result?.state || null });
      await opsRunLedger.completeRun(run.id, { state: "normal" });
      return res.json({ state: result, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/emergency/mass-revoke-sessions", async (req, res) => {
  try {
    const action = "mass_session_revoke";
    assertCan(req.privilegedActor, action);
    const approval = requireStrongApproval(req, res, {
      typedAck: "REVOKE SESSIONS",
      reasonRequired: true,
    });
    if (!approval) return;
    const scope = { target: "all_except_current", approval };
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action,
      targetType: "privileged_sessions",
      targetId: "all_except_current",
      scope,
    });
    if (!gate) return;
    const { ctx, intentId } = gate;
    const run = await opsRunLedger.startRun({
      commandKey: action,
      actor: req.privilegedActor,
      session: req.privilegedSession,
      scope,
      intentId,
      ipAddress: ctx.ipAddress,
    });
    try {
      const result = await emergencyService.massSessionRevoke(req.privilegedActor, ctx);
      await opsRunLedger.completeRun(run.id, { revoked: true });
      return res.json({ ...result, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// ─── Audit Log ──────────────────────────────────────────────────────

// R3 / F-16 — THE FILTERS THE SERVICE ALREADY SUPPORTED, FINALLY PASSED.
//
// This route read `limit`, `offset` and `since` and nothing else, so the portal
// filtered by action and tier in the browser over one page, and built its own
// dropdown options from `new Set(events.map(...))` of that page. An action that
// happened yesterday was not merely unfound — it was not offered.
//
// Every filter below matches an index that already exists on
// `privilege_audit_log`. `facets` are the DECLARED vocabularies, so the
// dropdowns list every value the system can emit rather than whatever is on
// screen. Tier scoping is unchanged: a mod still sees only their own events and
// an admin only the moderation slice; the filters narrow within that scope and
// can never widen out of it.
router.get("/audit", async (req, res) => {
  try {
    const actor = req.privilegedActor;
    const { limit, offset } = parsePage(req.query, { defaultLimit: 100 });
    const filters = {
      limit,
      offset,
      actionType: parseEnum(req.query.actionType, AUDIT_ACTION_VOCABULARY),
      targetType: parseEnum(req.query.targetType, AUDIT_TARGET_VOCABULARY),
      targetId: parseIdentifier(req.query.targetId),
      correlationId: parseIdentifier(req.query.correlationId),
      since: parseInstant(req.query.since),
      until: parseInstant(req.query.until),
    };
    const facets = {
      actionTypes: AUDIT_ACTION_VOCABULARY,
      targetTypes: AUDIT_TARGET_VOCABULARY,
      actorTiers: ACTOR_TIER_VOCABULARY,
    };

    if (canDo(actor, "view_full_audit")) {
      const actorAccountId = parseIdentifier(req.query.actorAccountId);
      const actorTier = parseEnum(req.query.actorTier, ACTOR_TIER_VOCABULARY);
      const result = await auditService.getAuditEvents({ ...filters, actorAccountId, actorTier });
      return res.json({
        events: result.events,
        page: describePage({ items: result.events, total: result.total, limit, offset }),
        facets,
        scope: "all",
      });
    }

    if (canDo(actor, "view_mod_audit")) {
      const result = await auditService.getModerationAuditEvents(filters);
      return res.json({
        events: result.events,
        page: describePage({ items: result.events, total: result.total, limit, offset }),
        // Only the actions this scope can return are offered, so a filter can
        // never suggest a record the tier may not read.
        facets: { ...facets, actionTypes: auditService.MODERATION_AUDIT_ACTIONS },
        scope: "moderation",
      });
    }

    if (canDo(actor, "view_own_audit")) {
      const result = await auditService.getAuditByActor(actor.id, filters);
      return res.json({
        events: result.events,
        page: describePage({ items: result.events, total: result.total, limit, offset }),
        facets,
        scope: "own",
      });
    }

    return res.status(403).json({ error: "Forbidden" });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ─── Dashboard Stats (V2) ──────────────────────────────────────────

router.get("/stats", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "view_moderation_stats");
    const actor = req.privilegedActor;
    const isAdmin = isTierAtLeast(actor.tier, "admin");

    const basePromises = [
      repository.countByDecisionState(DECISION_STATES.PENDING_REVIEW),
      repository.countByDecisionState(DECISION_STATES.FLAGGED),
      countOpenReports(),
      appealService.countOpen(),
      countAssignedToMe(actor.id),
    ];

    if (isAdmin) {
      basePromises.push(bugReportService.countOpen());
      basePromises.push(feedbackService.countOpen());
    }

    const results = await Promise.all(basePromises);

    return res.json({
      pendingReview: results[0],
      flagged: results[1],
      openReports: results[2],
      openAppeals: results[3],
      openBugReports: isAdmin ? results[5] : null,
      openFeedback: isAdmin ? results[6] : null,
      assignedToMe: results[4],
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

async function countOpenReports() {
  const { count, error } = await supabase
    .from("content_reports")
    .select("*", { count: "exact", head: true })
    .in("status", [REPORT_STATUSES.OPEN, REPORT_STATUSES.UNDER_REVIEW, REPORT_STATUSES.ESCALATED]);
  if (error) return 0;
  return count || 0;
}

async function countAssignedToMe(accountId) {
  const { count, error } = await supabase
    .from("moderation_subject_state")
    .select("*", { count: "exact", head: true })
    .eq("assigned_to", accountId)
    .eq("decision_state", DECISION_STATES.PENDING_REVIEW);
  if (error) return 0;
  return count || 0;
}

// ═══════════════════════════════════════════════════════════════════
// V2 — Bug Reports (Portal)
// ═══════════════════════════════════════════════════════════════════

// R3 / F-17 — the severity summary counts the WHOLE matching set.
//
// The screen used to compute it from the page it had, inside the severity tab
// it was on, so the Critical tab necessarily read "Critical n, Moderate 0,
// Minor 0" — which looks exactly like a platform total and is not one. The
// counts now come from the server, across every severity this tier may read,
// under the selected NON-severity filters; the tab then only chooses which
// slice the list shows.
// R3 / F-17 — the severity summary counts the WHOLE matching set.
//
// It was computed in the browser from the page it had, inside the severity tab
// it was on, so the Critical tab necessarily reported "Critical n, Moderate 0,
// Minor 0" — three numbers that read as platform totals and were an artefact of
// the open tab. The counts now come from the server, across every severity this
// tier may read, under the selected NON-severity filters; the tab then only
// chooses which slice the list shows.
//
// "active" and "all" are STATUS WINDOWS, not statuses. They are parsed here
// once so the list and the counts cannot drift apart: passing "all" through to
// a `status = 'all'` equality would silently match nothing.
const BUG_STATUS_WINDOW = Object.freeze(["active", "all", ...Object.values(BUG_STATUSES)]);

router.get("/bug-reports", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "review_bug_reports");
    const severity = parseEnum(req.query.severity, Object.values(BUG_SEVERITY_LEVELS));
    const status = parseEnum(req.query.status, BUG_STATUS_WINDOW, "active");
    const { limit, offset } = parsePage(req.query);

    const [listing, severityCounts, unviewedCount] = await Promise.all([
      bugReportService.getBugReports(
        { severity, status: status === "all" ? undefined : status, limit, offset },
        req.privilegedActor.tier,
      ),
      bugReportService.countBugReportsBySeverity({ status }, req.privilegedActor.tier),
      // How many nobody has opened. Counted across ALL of them, not the current
      // status window — "what has come in since I last looked" is not a
      // question about the filter you happen to have selected.
      bugReportService.countUnviewedBugReports(req.privilegedActor.tier),
    ]);

    const reports = listing.reports;
    return res.json({
      reports,
      count: reports.length,
      page: describePage({ items: reports, total: listing.total, limit, offset }),
      // Named for what it measures, so nothing has to be inferred from where
      // it appears on screen.
      severityCounts,
      severityCountsScope: { status, severity: "all severities you may read" },
      unviewedCount,
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/bug-reports/:reportId", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "review_bug_reports");
    const detail = await bugReportService.getBugReportDetail(req.params.reportId, req.privilegedActor.tier);

    // Opening it IS reading it. Deliberately after the tier check above, so a
    // report an admin is refused is never marked as seen by them — and
    // deliberately not awaited, because a failed read-receipt must not fail the
    // read it is a receipt for.
    bugReportService.markBugReportViewed(req.params.reportId, req.privilegedActor.id)
      .catch((err) => logger.warn({ err, context: "privilegeRouter" }, "Bug report view mark failed"));

    return res.json(detail);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/bug-reports/:reportId/status", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "review_bug_reports");
    const { status, notes } = req.body;
    const report = await bugReportService.updateBugStatus(req.params.reportId, status, notes, req.privilegedActor);

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.BUG_STATUS_CHANGED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: req.params.reportId,
      payload: { status, notes },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    return res.json({ report });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/bug-reports/:reportId/override-severity", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "escalate_bug_to_root");
    const { severity, reason } = req.body;
    const report = await bugReportService.overrideSeverity(req.params.reportId, severity, reason, req.privilegedActor);

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.BUG_SEVERITY_OVERRIDDEN,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: req.params.reportId,
      payload: { severity, reason },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    return res.json({ report });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/bug-reports/:reportId/assign", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "review_bug_reports");
    const { assigneeAccountId } = req.body;
    const report = await bugReportService.assignBugReport(req.params.reportId, assigneeAccountId, req.privilegedActor);

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.BUG_ASSIGNED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: req.params.reportId,
      payload: { assigneeAccountId },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    return res.json({ report });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/bug-reports/:reportId/comment", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "comment_on_bug");
    const { body } = req.body;
    const comment = await bugReportService.addComment(req.params.reportId, body, req.privilegedActor);

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.BUG_COMMENT_ADDED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: req.params.reportId,
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    return res.json({ comment });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/bug-reports/:reportId/resolve", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "mark_bug_resolved");
    const { resolutionNotes } = req.body;
    const report = await bugReportService.resolveBugReport(req.params.reportId, resolutionNotes, req.privilegedActor);

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.BUG_RESOLVED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: req.params.reportId,
      payload: { resolutionNotes },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    return res.json({ report });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
// V2 — Feedback (Portal)
// ═══════════════════════════════════════════════════════════════════

router.get("/feedback", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "review_feedback");
    const { category, status } = req.query;
    const { limit, offset } = parsePage(req.query);
    const [items, unviewedCount] = await Promise.all([
      feedbackService.getFeedbackList({ category, status, limit, offset }),
      // Counted across all feedback, not the selected status window: "what has
      // come in since I last looked" is not a question about the current filter.
      feedbackService.countUnviewedFeedback(),
    ]);
    return res.json({ items, count: items.length, unviewedCount });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/feedback/:feedbackId", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "review_feedback");
    const detail = await feedbackService.getFeedbackDetail(req.params.feedbackId);

    // Opening it is reading it. After the capability check, and not awaited —
    // a failed read-receipt must not fail the read.
    feedbackService.markFeedbackViewed(req.params.feedbackId, req.privilegedActor.id)
      .catch((err) => logger.warn({ err, context: "privilegeRouter" }, "Feedback view mark failed"));

    return res.json(detail);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/feedback/:feedbackId/respond", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "respond_to_feedback");
    const { body, isInternal } = req.body;
    const response = await feedbackService.respondToFeedback(req.params.feedbackId, body, !!isInternal, req.privilegedActor);

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.FEEDBACK_RESPONDED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: req.params.feedbackId,
      payload: { isInternal: !!isInternal },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    return res.json({ response });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/feedback/:feedbackId/close", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "close_feedback");
    const feedback = await feedbackService.closeFeedback(req.params.feedbackId, req.privilegedActor);

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.FEEDBACK_CLOSED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: req.params.feedbackId,
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    return res.json({ feedback });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/feedback/:feedbackId/assign", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "review_feedback");
    const { assigneeAccountId } = req.body;
    const feedback = await feedbackService.assignFeedback(req.params.feedbackId, assigneeAccountId, req.privilegedActor);

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.FEEDBACK_ASSIGNED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: req.params.feedbackId,
      payload: { assigneeAccountId },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));

    return res.json({ feedback });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
// V2 — Appeals (Portal)
// ═══════════════════════════════════════════════════════════════════

router.get("/appeals", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "review_appeals");
    const { status, limit, offset } = req.query;
    const appeals = await appealService.getAppealList({
      status, limit: parseInt(limit) || 50, offset: parseInt(offset) || 0,
    });
    return res.json({ appeals, count: appeals.length });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/appeals/:appealId", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "review_appeals");
    const detail = await appealService.getAppealDetail(req.params.appealId);
    // Appealed content is usually removed, so the gateway refuses its bytes; an
    // operator who may action this appeal gets the private review paths.
    const mediaReview = detail?.appeal
      ? await describeSubjectMediaReview({ actor: req.privilegedActor, subjectType: detail.appeal.subject_type, subjectId: detail.appeal.subject_id })
      : null;
    return res.json({ ...projectMediaDeep(detail), mediaReview });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/appeals/:appealId/uphold", async (req, res) => {
  try {
    await assertAppealActionAuthority(req.privilegedActor, req.params.appealId);
    const { notes } = req.body;
    const appeal = await appealService.upholdAppeal(req.params.appealId, notes, req.privilegedActor);

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.APPEAL_UPHELD,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: req.params.appealId,
      payload: { notes },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    return res.json({ appeal });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/appeals/:appealId/overturn", async (req, res) => {
  try {
    await assertAppealActionAuthority(req.privilegedActor, req.params.appealId);
    const { notes } = req.body;
    // Overturning is a lowering decision: the child-safety guard applies.
    const { data: appealSubject, error: appealSubjectError } = await supabase
      .from("appeal_submissions").select("subject_type, subject_id").eq("id", req.params.appealId).maybeSingle();
    if (appealSubjectError || !appealSubject) return res.status(404).json({ error: "Appeal not found" });
    const appealState = await repository.getSubjectState(appealSubject.subject_type, appealSubject.subject_id);
    const appealGuard = await assertMayDecideSubject({
      actor: req.privilegedActor, action: "overturn",
      subjectType: appealSubject.subject_type, subjectId: appealSubject.subject_id, state: appealState,
    });
    if (appealGuard.restricted) {
      await recordRestrictedDecisionIntent({ req, actionType: PRIV_AUDIT_ACTIONS.APPEAL_OVERTURNED,
        subjectType: appealSubject.subject_type, subjectId: appealSubject.subject_id, action: "overturn" });
    }
    let reviewedReplay = false;
    const appeal = await appealService.overturnAppeal(req.params.appealId, notes, req.privilegedActor, {
      expectedReviewVersion: req.body.expectedReviewVersion, sessionId: req.privilegedSession.id, ipAddress: req.ip,
      restricted: appealGuard.restricted,
      onReviewedDecision: (result) => { reviewedReplay = result.replayed === true; },
    });

    if (!reviewedReplay) await recordDecisionAudit({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.APPEAL_OVERTURNED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: req.params.appealId,
      payload: { notes },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    });

    return res.json({ appeal });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/appeals/:appealId/escalate", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "review_appeals");
    const appeal = await appealService.escalateAppeal(req.params.appealId, req.privilegedActor);

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.APPEAL_ESCALATED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: req.params.appealId,
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    return res.json({ appeal });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
// V2 — User Search & Detail
// ═══════════════════════════════════════════════════════════════════

// R5 — USER LOOKUP WITH EXPLICIT INTENT.
//
// This treated any all-digit query as an account id and returned at most one
// row, so a username of `1234` was not merely hard to find through the search
// box — it was unreachable, and the operator was shown an unrelated account
// with nothing to say a second reading existed.
//
//   user:1234  asks for the account with id 1234
//   @1234      asks for the handle "1234", literally
//   1234       is genuinely ambiguous, so BOTH are searched and each result
//              says how it matched
//
// Handle matching is `contains`; contact lookup has a separate task authority. Every result carries
// `matchedOn` so the screen can state that rather than implying more.
const USER_SEARCH_COLUMNS = "id, username, created_at";

router.get("/users/search", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "view_user_history");
    const parsed = parseUserQuery(req.query.q);
    if (parsed.email) return res.status(400).json({ error: "Email lookup requires a verified, assigned contact task.", code: "contact_task_required" });
    const { limit } = parsePage(req.query, { defaultLimit: 20, maxLimit: 50 });

    if (parsed.intent === "empty" || parsed.raw.length < 2) {
      return res.json({ users: [], query: { intent: parsed.intent, raw: parsed.raw }, matchMode: null });
    }

    if (parsed.intent === "id" && parsed.id === null) {
      return res.status(400).json({
        error: "A `user:` lookup needs a numeric account id. Use @name to search handles.",
        code: "user_id_not_numeric",
      });
    }

    // Each branch is a bounded query. The ambiguous branch runs both and merges
    // by id, so an account that satisfies both readings appears once.
    const byId = parsed.id !== null
      ? supabase.from("rora").select(USER_SEARCH_COLUMNS).eq("id", parsed.id).limit(1)
      : null;
    const byHandle = parsed.handle
      ? supabase.from("rora").select(USER_SEARCH_COLUMNS)
        .ilike("username", `%${escapeLikePattern(parsed.handle)}%`).limit(limit)
      : null;
    const byEmail = null;

    const [idResult, handleResult, emailResult] = await Promise.all([
      byId, byHandle, byEmail,
    ].map((query) => (query ? query : Promise.resolve({ data: [], error: null }))));

    for (const result of [idResult, handleResult, emailResult]) {
      if (result.error) throw result.error;
    }

    const matchedBy = new Map();
    const collect = (rows, mode) => {
      for (const row of rows || []) {
        if (!matchedBy.has(row.id)) matchedBy.set(row.id, { row, modes: [] });
        matchedBy.get(row.id).modes.push(mode);
      }
    };
    collect(idResult.data, MATCH_MODE.EXACT_ID);
    collect(handleResult.data, MATCH_MODE.HANDLE_CONTAINS);
    collect(emailResult.data, MATCH_MODE.EMAIL_CONTAINS);

    // An exact id match sorts first: when the reading is ambiguous, the account
    // literally named is the one an operator most likely meant.
    const users = [...matchedBy.values()]
      .sort((left, right) => {
        const exact = (entry) => (entry.modes.includes(MATCH_MODE.EXACT_ID) ? 0 : 1);
        return exact(left) - exact(right) || left.row.id - right.row.id;
      })
      .slice(0, limit)
      .map((entry) => ({ ...entry.row, __matchedOn: entry.modes }));

    // Enrich with moderation info
    const enriched = await Promise.all((users || []).map(async (u) => {
      const uid = String(u.id);
      const [banState, removedCount, reportCount] = await Promise.all([
        repository.getSubjectState("user_profile", uid),
        supabase.from("moderation_subject_state").select("*", { count: "exact", head: true }).eq("owner_user_id", u.id).eq("visibility_state", VISIBILITY_STATES.REMOVED),
        supabase.from("content_reports").select("*", { count: "exact", head: true }).eq("subject_id", uid).in("status", ["open", "under_review", "escalated"]),
      ]);

      return {
        user_id: u.id,
        username: u.username,
        email: null,
        created_at: u.created_at,
        is_banned: banState?.visibility_state === VISIBILITY_STATES.REMOVED,
        // `null`, not 0, when the count could not be read — the same rule the
        // rest of this pass applies. A moderator acts differently on "none"
        // than on "we could not find out".
        removed_content_count: removedCount.error ? null : (removedCount.count ?? null),
        active_reports_against: reportCount.error ? null : (reportCount.count ?? null),
        matchedOn: u.__matchedOn,
      };
    }));

    return res.json({
      users: enriched,
      // What the server understood, so the screen can show it and the operator
      // can see when their query was read differently from how they meant it.
      query: {
        raw: parsed.raw,
        intent: parsed.intent,
        explicit: parsed.explicit,
        interpretations: [
          parsed.id !== null ? { kind: "id", value: parsed.id, hint: "account id" } : null,
          parsed.handle ? { kind: "handle", value: parsed.handle, hint: "handle contains" } : null,
          parsed.email ? { kind: "email", value: parsed.email, hint: "email contains" } : null,
        ].filter(Boolean),
      },
      // Stated rather than implied: this is substring matching, not prefix.
      matchMode: "contains",
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/users/contact-availability", (req,res) => {
 applyNoStoreHeaders(res);
 try { assertCan(req.privilegedActor,"lookup_user_contact");return res.json({available:CONTACT_LOOKUP_APPROVED}); }
 catch(error){return res.status(error.status||403).json({error:error.message});}
});
// Contact lookup uses POST so an address does not enter navigation URLs.
router.post("/users/contact-lookup", async (req, res) => {
  applyNoStoreHeaders(res);
  try {
    assertCan(req.privilegedActor, "lookup_user_contact");
    const context = await reqContext(req);
    const contact = await lookupTaskContact({ actor: req.privilegedActor, session: req.privilegedSession,
      taskId: req.body?.taskId, email: req.body?.email, userId: req.body?.userId, ...context });
    return res.json({ contact });
  } catch (error) { return res.status(error.status || 500).json({ error: error.message, code: error.code }); }
});

// Case-note reads and mutations share one assigned task and atomic SQL audit.
router.get("/users/:userId/case-notes", async (req, res) => {
 applyNoStoreHeaders(res);
 try {
  assertCan(req.privilegedActor, "view_user_case_notes");
  if (!CASE_NOTES_APPROVED) return res.json({ notes: [], available: false, notice: CASE_NOTES_NOTICE });
  const result = await runCaseNoteTask({ actor:req.privilegedActor, userId:req.params.userId, taskId:req.query.taskId, action:"list" });
  return res.json({ ...result, available: true });
 } catch (error) { return res.status(error.status || 500).json({ error:error.message, code:error.code }); }
});
for (const [method, route, action, capability] of [
 ["post", "/users/:userId/case-notes", "create", "add_user_case_note"],
 ["post", "/users/:userId/case-notes/:noteId/pin", "pin", "pin_user_case_note"],
 ["delete", "/users/:userId/case-notes/:noteId", "remove", "delete_user_case_note"],
]) router[method](route, async (req,res) => {
 applyNoStoreHeaders(res);
 try {
  assertCan(req.privilegedActor,capability);
  return res.json(await runCaseNoteTask({actor:req.privilegedActor,taskId:req.body?.taskId,userId:req.params.userId,
   action,noteId:req.params.noteId,body:req.body?.body,pinned:req.body?.pinned}));
 } catch (error) { return res.status(error.status || 500).json({error:error.message,code:error.code}); }
});

router.get("/users/:userId/detail", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "view_user_history");
    const userId = req.params.userId;

    // R3 / F-27 — `activeReportsAgainst` and the restriction history come from
    // the authoritative records here, because the screen used to read the count
    // out of React Router's navigation state: arriving from the search list it
    // had a number, and a deep link, a refresh or a Back navigation silently
    // showed nothing. A field that could not be loaded must not look like zero.
    //
    // `restrictionEvents` is a real query rather than a client-side filter over
    // the generic event list, which is why the tab could only say "not
    // available from the current backend detail payload".
    const [profileResult, banState, modEvents, removedCount, appeals, openReports, restrictionEvents] =
      await Promise.all([
        supabase.from("rora").select("id, username, created_at").eq("id", parseInt(userId)).maybeSingle(),
        repository.getSubjectState("user_profile", userId),
        supabase.from("moderation_events").select("*").eq("actor_id", userId).order("created_at", { ascending: false }).limit(100),
        supabase.from("moderation_subject_state").select("*", { count: "exact", head: true }).eq("owner_user_id", parseInt(userId)).eq("visibility_state", VISIBILITY_STATES.REMOVED),
        supabase.from("appeal_submissions").select("*").eq("appellant_user_id", parseInt(userId)).order("created_at", { ascending: false }).limit(50),
        supabase.from("content_reports").select("*", { count: "exact", head: true })
          .eq("subject_type", SUBJECT_TYPES.USER_PROFILE).eq("subject_id", String(userId))
          .in("status", [REPORT_STATUSES.OPEN, REPORT_STATUSES.UNDER_REVIEW, REPORT_STATUSES.ESCALATED]),
        supabase.from("moderation_events").select("*")
          .eq("subject_type", SUBJECT_TYPES.USER_PROFILE).eq("subject_id", String(userId))
          .in("event_type", [MOD_EVENT_TYPES.USER_RESTRICTED, MOD_EVENT_TYPES.USER_BANNED, MOD_EVENT_TYPES.USER_BAN_LIFTED])
          .order("created_at", { ascending: false }).limit(100),
      ]);

    if (!profileResult.data) return res.status(404).json({ error: "User not found" });

    const isBanned = banState?.visibility_state === VISIBILITY_STATES.REMOVED;
    const banMeta = banState?.metadata || {};

    return res.json({
      user: {
        user_id: profileResult.data.id,
        username: profileResult.data.username,
        created_at: profileResult.data.created_at,
        is_banned: isBanned,
        ban_type: isBanned ? (banMeta.ban_type || "permanent") : null,
        suspended_until: isBanned && banMeta.ban_type === "suspension" ? banMeta.suspended_until : null,
      },
      moderationHistory: modEvents.data || [],
      removedContentCount: removedCount.count ?? null,
      appealHistory: appeals.data || [],
      // `null` where the count could not be read, never 0: "no open reports"
      // and "we could not find out" are different answers.
      activeReportsAgainst: openReports.error ? null : (openReports.count ?? null),
      // An explicit availability answer, so the screen can say which of the two
      // it is looking at instead of rendering an empty list either way.
      restrictionHistory: restrictionEvents.error ? null : (restrictionEvents.data || []),
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
// V2 — Batch Actions
// ═══════════════════════════════════════════════════════════════════

router.post("/actions/batch", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "batch_action");
    const { action, items, note = "" } = req.body;
    const actor = req.privilegedActor;
    const reasonCodes = validateHumanReasonCodes(req.body.reasonCodes);

    if (!action || !items || !Array.isArray(items)) {
      return res.status(400).json({ error: "Missing action or items array" });
    }
    if (items.length > 100) {
      return res.status(400).json({ error: "Maximum 100 items per batch" });
    }

    const validActions = { "clear": "clear_content", "soft-hide": "soft_hide_content", "quarantine": "quarantine_content", "remove": "remove_content" };
    const gateAction = validActions[action];
    if (!gateAction) return res.status(400).json({ error: "Invalid batch action" });

    // Tier check for the action type
    assertCan(actor, gateAction);

    const visibilityMap = {
      "clear": { v: VISIBILITY_STATES.VISIBLE, d: DECISION_STATES.CLEAN, e: MOD_EVENT_TYPES.CLEARED, a: PRIV_AUDIT_ACTIONS.CONTENT_CLEARED },
      "soft-hide": { v: VISIBILITY_STATES.SOFT_HIDDEN, d: DECISION_STATES.ACTIONED, e: MOD_EVENT_TYPES.SOFT_HIDDEN, a: PRIV_AUDIT_ACTIONS.CONTENT_SOFT_HIDDEN },
      "quarantine": { v: VISIBILITY_STATES.QUARANTINED, d: DECISION_STATES.PENDING_REVIEW, e: MOD_EVENT_TYPES.QUARANTINED, a: PRIV_AUDIT_ACTIONS.CONTENT_QUARANTINED },
      "remove": { v: VISIBILITY_STATES.REMOVED, d: DECISION_STATES.ACTIONED, e: MOD_EVENT_TYPES.REMOVED, a: PRIV_AUDIT_ACTIONS.CONTENT_REMOVED },
    };

    const mapping = visibilityMap[action];
    const results = [];
    let processed = 0;
    let failed = 0;

    for (const item of items) {
      try {
        let prev;
        let previousState;
        let newState;
        let viaAdmission = false;

        // A child-safety item is never decided in bulk: an open case blocks
        // lowering for every tier, and a restricted item needs a single,
        // individually audited decision by a safety operator.
        const itemState = await repository.getSubjectState(item.subjectType, item.subjectId);
        const guard = await assertMayDecideSubject({
          actor, action: action === "clear" ? "batch_clear" : action,
          subjectType: item.subjectType, subjectId: item.subjectId, state: itemState,
        });
        if (guard.restricted) {
          results.push({ ...item, success: false, code: "child_safety_single_decision_required", status: 409,
            error: "Child-safety items are decided one at a time" });
          failed++;
          continue;
        }

        if (action === "clear" && item.subjectType === SUBJECT_TYPES.POST) {
          const result = await decideReviewedPost({ postId: item.subjectId, action: "clear",
            expectedReviewVersion: item.expectedReviewVersion, actor, sessionId: req.privilegedSession.id,
            ipAddress: req.ip, reasonCodes, note });
          neutralizeSelfVerseAdaptiveFootprint(item.subjectType, item.subjectId, "clear");
          results.push({ ...item, success: true, reviewVersion: result.reviewVersion, replayed: result.replayed });
          processed++;
          continue;
        }

        if (isSeedAssetSubjectType(item.subjectType)) {
          if (action === "soft-hide") {
            results.push({ ...item, success: false, error: "Soft-hide is not supported for seed assets" });
            failed++;
            continue;
          }

          const seedResult = await applySeedAssetModerationAction({
            actionKey: action,
            subjectId: item.subjectId,
            actorId: actor.id,
            reasonCodes,
          });
          prev = seedResult.prevModState;
          previousState = buildSeedAssetAuditState({
            modState: seedResult.prevModState,
            asset: seedResult.prevAsset,
            note,
          });
          newState = buildSeedAssetAuditState({
            modState: seedResult.updatedModState,
            asset: seedResult.updatedAsset,
            note,
          });
        } else {
          prev = itemState;
          if (!prev) { results.push({ ...item, success: false, error: "Not found" }); failed++; continue; }

          // The same write path as the single actions: a batch clear records
          // humanClearedAt like a single clear, codes are preserved, and an
          // admission-held item goes through the human-decision function.
          const decision = await applyGuardedContentDecision({
            actor, sessionId: req.privilegedSession.id, action,
            subjectType: item.subjectType, subjectId: item.subjectId, prev, reasonCodes, note, ipAddress: req.ip,
          });
          const updated = decision.updated;
          viaAdmission = decision.viaAdmission;
          previousState = buildModerationAuditState(prev, note);
          newState = buildModerationAuditState(updated, note);

          neutralizeSelfVerseAdaptiveFootprint(item.subjectType, item.subjectId, action === "soft-hide" ? "soft_hide" : action);
        }

        // Individual audit entry per item (per brief requirement). An
        // admission decision wrote its own, in its transaction.
        if (!viaAdmission) await recordPrivilegedEvent({
          subjectType: item.subjectType, subjectId: item.subjectId,
          eventType: mapping.e, actor,
          previousState,
          newState,
          reasonCodes, ipAddress: req.ip, sessionId: req.privilegedSession.id,
        }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

        if (!viaAdmission) await recordDecisionAudit({
          actorAccountId: actor.id, actorTier: actor.tier,
          actionType: mapping.a, targetType: PRIV_AUDIT_TARGETS.CONTENT,
          targetId: `${item.subjectType}:${item.subjectId}`,
          payload: buildPrivilegeContentPayload({
            subjectType: item.subjectType,
            previousState,
            newState,
            reasonCodes,
            note,
            extra: { batchAction: true },
          }),
          ipAddress: req.ip, sessionId: req.privilegedSession.id,
        });

        results.push({ ...item, success: true });
        processed++;
      } catch (itemErr) {
        results.push({ ...item, success: false, error: itemErr.message, code: itemErr.code, status: itemErr.status });
        failed++;
      }
    }

    return res.json({ processed, failed, results });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// ═══════════════════════════════════════════════════════════════════
// V2 — Queue Assignment
// ═══════════════════════════════════════════════════════════════════

router.post("/queue/assign", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "assign_queue_items");
    const { items, assigneeAccountId } = req.body;

    if (!items || !Array.isArray(items) || !assigneeAccountId) {
      return res.status(400).json({ error: "Missing items or assigneeAccountId" });
    }

    let assigned = 0;
    for (const item of items) {
      try {
        await repository.updateSubjectState(item.subjectType, item.subjectId, {
          assigned_to: assigneeAccountId,
        });
        assigned++;
      } catch (_) { /* skip failures */ }
    }

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.QUEUE_ITEM_ASSIGNED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      payload: { assigneeAccountId, itemCount: items.length, assigned },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    return res.json({ assigned });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
// V2 — Mod Performance Metrics
// ═══════════════════════════════════════════════════════════════════

router.get("/accounts/performance", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "view_mod_performance");

    const from = req.query.from || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const to = req.query.to || new Date().toISOString();

    // Get all mod-tier accounts
    const { data: modAccounts } = await supabase
      .from("privileged_accounts")
      .select("id, username")
      .eq("tier", PRIVILEGE_TIERS.MOD)
      .eq("status", "active");

    if (!modAccounts || modAccounts.length === 0) return res.json({ mods: [] });

    const mods = await Promise.all(modAccounts.map(async (mod) => {
      const { data: events } = await supabase
        .from("moderation_events")
        .select("event_type, created_at")
        .eq("actor_id", mod.id)
        .gte("created_at", from)
        .lte("created_at", to);

      const rows = events || [];
      const cleared = rows.filter(e => e.event_type === MOD_EVENT_TYPES.CLEARED).length;
      const softHidden = rows.filter(e => e.event_type === MOD_EVENT_TYPES.SOFT_HIDDEN).length;
      const quarantined = rows.filter(e => e.event_type === MOD_EVENT_TYPES.QUARANTINED).length;
      const removed = rows.filter(e => e.event_type === MOD_EVENT_TYPES.REMOVED).length;
      const escalated = rows.filter(e => e.event_type === MOD_EVENT_TYPES.ESCALATED).length;
      const restored = rows.filter(e => e.event_type === MOD_EVENT_TYPES.RESTORED).length;
      const total = rows.length;

      // Resolved reports
      const { count: resolvedReports } = await supabase
        .from("privilege_audit_log")
        .select("*", { count: "exact", head: true })
        .eq("actor_account_id", mod.id)
        .eq("action_type", PRIV_AUDIT_ACTIONS.REPORT_RESOLVED)
        .gte("created_at", from)
        .lte("created_at", to);

      return {
        account_id: mod.id,
        username: mod.username,
        actions_taken: total,
        items_cleared: cleared,
        items_soft_hidden: softHidden,
        items_quarantined: quarantined,
        items_removed: removed,
        reports_resolved: resolvedReports || 0,
        escalation_rate: total > 0 ? +(escalated / total).toFixed(4) : 0,
        reversal_rate: total > 0 ? +(restored / total).toFixed(4) : 0,
      };
    }));

    return res.json({ mods });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
// V2 — Transparency Report
// ═══════════════════════════════════════════════════════════════════

router.get("/reports/transparency", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "generate_transparency_report");
    const from = req.query.from || new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const to = req.query.to || new Date().toISOString();

    // Content actions from moderation_events
    const { data: modEvents } = await supabase
      .from("moderation_events")
      .select("event_type, subject_type, reason_codes")
      .gte("created_at", from)
      .lte("created_at", to);

    const eventRows = modEvents || [];
    const byActionType = {};
    const bySubjectType = {};
    const byReasonCode = {};
    for (const e of eventRows) {
      byActionType[e.event_type] = (byActionType[e.event_type] || 0) + 1;
      bySubjectType[e.subject_type] = (bySubjectType[e.subject_type] || 0) + 1;
      for (const rc of (e.reason_codes || [])) {
        byReasonCode[rc] = (byReasonCode[rc] || 0) + 1;
      }
    }

    // Reports
    const reportBase = supabase.from("content_reports").select("*", { count: "exact", head: true }).gte("created_at", from).lte("created_at", to);
    const [rTotal, rAction, rNoAction, rEsc, rPending] = await Promise.all([
      supabase.from("content_reports").select("*", { count: "exact", head: true }).gte("created_at", from).lte("created_at", to),
      supabase.from("content_reports").select("*", { count: "exact", head: true }).gte("created_at", from).lte("created_at", to).eq("status", REPORT_STATUSES.RESOLVED_ACTION),
      supabase.from("content_reports").select("*", { count: "exact", head: true }).gte("created_at", from).lte("created_at", to).eq("status", REPORT_STATUSES.RESOLVED_NO_ACTION),
      supabase.from("content_reports").select("*", { count: "exact", head: true }).gte("created_at", from).lte("created_at", to).eq("status", REPORT_STATUSES.ESCALATED),
      supabase.from("content_reports").select("*", { count: "exact", head: true }).gte("created_at", from).lte("created_at", to).in("status", [REPORT_STATUSES.OPEN, REPORT_STATUSES.UNDER_REVIEW]),
    ]);

    // Appeals
    const appealStats = await appealService.getAppealStats(from, to);

    // User actions from audit log
    const [banCount, restrictCount, liftCount] = await Promise.all([
      supabase.from("privilege_audit_log").select("*", { count: "exact", head: true }).eq("action_type", PRIV_AUDIT_ACTIONS.USER_BANNED).gte("created_at", from).lte("created_at", to),
      supabase.from("privilege_audit_log").select("*", { count: "exact", head: true }).eq("action_type", PRIV_AUDIT_ACTIONS.USER_RESTRICTED).gte("created_at", from).lte("created_at", to),
      supabase.from("privilege_audit_log").select("*", { count: "exact", head: true }).eq("action_type", PRIV_AUDIT_ACTIONS.USER_BAN_LIFTED).gte("created_at", from).lte("created_at", to),
    ]);

    // Bug reports
    const [bugTotal, bugResolved, bugBySeverity] = await Promise.all([
      supabase.from("bug_reports").select("*", { count: "exact", head: true }).gte("created_at", from).lte("created_at", to),
      supabase.from("bug_reports").select("*", { count: "exact", head: true }).gte("created_at", from).lte("created_at", to).eq("status", "resolved"),
      supabase.from("bug_reports").select("severity_level").gte("created_at", from).lte("created_at", to),
    ]);

    const bySeverity = {};
    for (const b of (bugBySeverity.data || [])) {
      bySeverity[b.severity_level] = (bySeverity[b.severity_level] || 0) + 1;
    }

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.TRANSPARENCY_REPORT_GENERATED,
      targetType: PRIV_AUDIT_TARGETS.PLATFORM,
      payload: { from, to },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    return res.json({
      period: { from, to },
      content_actions: {
        total: eventRows.length,
        by_action_type: byActionType,
        by_subject_type: bySubjectType,
        by_reason_code: byReasonCode,
      },
      reports: {
        total_received: rTotal.count || 0,
        resolved_with_action: rAction.count || 0,
        resolved_no_action: rNoAction.count || 0,
        escalated: rEsc.count || 0,
        pending: rPending.count || 0,
      },
      appeals: appealStats,
      user_actions: {
        total_bans: banCount.count || 0,
        total_restrictions: restrictCount.count || 0,
        bans_lifted: liftCount.count || 0,
      },
      bug_reports: {
        total_received: bugTotal.count || 0,
        resolved: bugResolved.count || 0,
        by_severity: bySeverity,
      },
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
// V2 — Owner Notification Control
// ═══════════════════════════════════════════════════════════════════

router.post("/actions/notify-owner", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "restore_content_any");
    const { subjectType, subjectId, notificationType, customMessage } = req.body;

    if (!subjectType || !subjectId || !notificationType) {
      return res.status(400).json({ error: "Missing subjectType, subjectId, or notificationType" });
    }

    const modState = await repository.getSubjectState(subjectType, subjectId);
    if (!modState) return res.status(404).json({ error: "Subject not found" });
    if (String(subjectType || "") === SUBJECT_TYPES.SEED_ASSET) {
      return res.status(400).json({ error: "Seed assets are system-owned and do not support owner notifications" });
    }

    await repository.updateSubjectState(subjectType, subjectId, {
      owner_notified_at: new Date().toISOString(),
      notification_type: notificationType,
    });

    // Hook into inbox/notification system (fire-and-forget)
    try {
      const { emitModerationNotice } = await import("../../roraArch/services/inboxService.js");
      if (typeof emitModerationNotice === "function") {
        emitModerationNotice({
          userId: modState.owner_user_id,
          subjectType,
          subjectId,
          notificationType,
          customMessage,
        }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));
      }
    } catch (_) { /* inbox hook not available yet */ }

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.OWNER_NOTIFIED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: `${subjectType}:${subjectId}`,
      payload: { notificationType, customMessage },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: 'privilegeRouter' }, 'Audit event write failed'));

    return res.json({ notified: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
// System Settings — Root-only runtime platform controls
// ═══════════════════════════════════════════════════════════════════

router.get("/system-settings/signup-mode", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "configure_signup_mode");
    const [effective, override] = await Promise.all([
      resolveSignupMode(),
      getSignupModeOverride(),
    ]);
    const envFallback = String(process.env.RORA_SIGNUP_MODE || "").trim().toLowerCase() || null;
    return res.json({
      mode: effective,
      override,
      envFallback: envFallback === "waitlist_only" || envFallback === "public" ? envFallback : null,
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/system-settings/signup-mode", async (req, res) => {
  try {
    const action = "configure_signup_mode";
    assertCan(req.privilegedActor, action);
    const { mode } = req.body || {};
    if (mode !== "waitlist_only" && mode !== "public") {
      return res.status(400).json({ error: "Mode must be waitlist_only or public", code: "invalid_signup_mode" });
    }
    const approval = requireStrongApproval(req, res, {
      typedAck: "SET SIGNUP MODE",
      reasonRequired: true,
    });
    if (!approval) return;
    const scope = { setting: "signup_mode", mode, approval };
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action,
      targetType: "platform_setting",
      targetId: "signup_mode",
      scope,
    });
    if (!gate) return;
    const { ctx, intentId } = gate;
    const run = await opsRunLedger.startRun({
      commandKey: action,
      actor: req.privilegedActor,
      session: req.privilegedSession,
      scope,
      intentId,
      ipAddress: ctx.ipAddress,
    });

    try {
      const previous = await resolveSignupMode();
      await setSignupMode(mode, { updatedBy: req.privilegedActor.id });
      const override = await getSignupModeOverride();

      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.SIGNUP_MODE_CHANGED,
        targetType: PRIV_AUDIT_TARGETS.PLATFORM,
        targetId: "signup_mode",
        payload: { previous, next: mode, reason: approval.reason, runId: run.id, intentId },
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
      }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));

      await opsRunLedger.completeRun(run.id, { previous, next: mode });
      return res.json({ mode, override, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// ─── Waitlist URL ───────────────────────────────────────────────────

router.get("/system-settings/waitlist-url", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "configure_waitlist_url");
    const [effective, override] = await Promise.all([
      resolveWaitlistUrl(),
      getWaitlistUrlOverride(),
    ]);
    const envFallback = String(process.env.RORA_WAITLIST_URL || "").trim() || null;
    return res.json({ url: effective, override, envFallback });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/system-settings/waitlist-url", async (req, res) => {
  try {
    const action = "configure_waitlist_url";
    assertCan(req.privilegedActor, action);
    const { url } = req.body || {};
    const trimmedUrl = String(url || "").trim();
    let parsedProtocol = "";
    try {
      parsedProtocol = trimmedUrl ? new URL(trimmedUrl).protocol : "";
    } catch {
      parsedProtocol = "";
    }
    if (!trimmedUrl || (parsedProtocol !== "http:" && parsedProtocol !== "https:")) {
      return res.status(400).json({ error: "URL must be http(s)", code: "invalid_waitlist_url" });
    }
    const approval = requireStrongApproval(req, res, {
      typedAck: "SET WAITLIST URL",
      reasonRequired: true,
    });
    if (!approval) return;
    const scope = { setting: "waitlist_url", url: trimmedUrl, approval };
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action,
      targetType: "platform_setting",
      targetId: "waitlist_url",
      scope,
    });
    if (!gate) return;
    const { ctx, intentId } = gate;
    const run = await opsRunLedger.startRun({
      commandKey: action,
      actor: req.privilegedActor,
      session: req.privilegedSession,
      scope,
      intentId,
      ipAddress: ctx.ipAddress,
    });

    try {
      const previous = await resolveWaitlistUrl();
      await setWaitlistUrl(url, { updatedBy: req.privilegedActor.id });
      const effective = await resolveWaitlistUrl();
      const override = await getWaitlistUrlOverride();

      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.WAITLIST_URL_CHANGED,
        targetType: PRIV_AUDIT_TARGETS.PLATFORM,
        targetId: "waitlist_url",
        payload: { previous, next: effective, reason: approval.reason, runId: run.id, intentId },
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
      }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));

      await opsRunLedger.completeRun(run.id, { previous, next: effective });
      return res.json({ url: effective, override, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// ─── Backer claim mode ──────────────────────────────────────────────

router.get("/system-settings/backer-claim-mode", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "configure_backer_claim_mode");
    const [effective, override] = await Promise.all([
      resolveBackerClaimMode(),
      getBackerClaimModeOverride(),
    ]);
    const envFallback = String(process.env.BACKER_CLAIM_MODE || "").trim().toLowerCase() || null;
    return res.json({ mode: effective, override, envFallback, allowedModes: ["codes_only", "hybrid", "shared_key"] });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/system-settings/backer-claim-mode", async (req, res) => {
  try {
    const action = "configure_backer_claim_mode";
    assertCan(req.privilegedActor, action);
    const { mode } = req.body || {};
    if (mode !== "codes_only" && mode !== "hybrid" && mode !== "shared_key") {
      return res.status(400).json({ error: "Mode must be codes_only, hybrid, or shared_key", code: "invalid_backer_claim_mode" });
    }
    const approval = requireStrongApproval(req, res, {
      typedAck: "SET BACKER CLAIM MODE",
      reasonRequired: true,
    });
    if (!approval) return;
    const scope = { setting: "backer_claim_mode", mode, approval };
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action,
      targetType: "platform_setting",
      targetId: "backer_claim_mode",
      scope,
    });
    if (!gate) return;
    const { ctx, intentId } = gate;
    const run = await opsRunLedger.startRun({
      commandKey: action,
      actor: req.privilegedActor,
      session: req.privilegedSession,
      scope,
      intentId,
      ipAddress: ctx.ipAddress,
    });

    try {
      const previous = await resolveBackerClaimMode();
      await setBackerClaimMode(mode, { updatedBy: req.privilegedActor.id });
      const effective = await resolveBackerClaimMode();
      const override = await getBackerClaimModeOverride();

      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.BACKER_CLAIM_MODE_CHANGED,
        targetType: PRIV_AUDIT_TARGETS.PLATFORM,
        targetId: "backer_claim_mode",
        payload: { previous, next: effective, reason: approval.reason, runId: run.id, intentId },
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
      }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));

      await opsRunLedger.completeRun(run.id, { previous, next: effective });
      return res.json({ mode: effective, override, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// ─── Email sender mode ──────────────────────────────────────────────

router.get("/system-settings/email-sender-mode", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "configure_email_sender_mode");
    const [effective, override] = await Promise.all([
      resolveEmailSenderMode(),
      getEmailSenderModeOverride(),
    ]);
    const envFallback = String(process.env.EMAIL_SENDER_MODE || "").trim().toLowerCase() || null;
    const fromEnv = String(process.env.EMAIL_FROM_ADDRESS || "").trim() || null;
    return res.json({
      mode: effective,
      override,
      envFallback,
      allowedModes: ["log", "resend"],
      mailHealth: {
        hasResendKey: Boolean(process.env.RESEND_API_KEY),
        hasFromAddress: Boolean(fromEnv),
        fromAddress: fromEnv,
      },
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/system-settings/email-sender-mode", async (req, res) => {
  try {
    const action = "configure_email_sender_mode";
    assertCan(req.privilegedActor, action);
    const { mode } = req.body || {};
    if (mode !== "log" && mode !== "resend") {
      return res.status(400).json({ error: "Mode must be log or resend", code: "invalid_email_sender_mode" });
    }
    const approval = requireStrongApproval(req, res, {
      typedAck: "SET EMAIL SENDER MODE",
      reasonRequired: true,
    });
    if (!approval) return;
    const scope = { setting: "email_sender_mode", mode, approval };
    const gate = await requireExecutionIntentOrStepUp(req, res, {
      action,
      targetType: "platform_setting",
      targetId: "email_sender_mode",
      scope,
    });
    if (!gate) return;
    const { ctx, intentId } = gate;
    const run = await opsRunLedger.startRun({
      commandKey: action,
      actor: req.privilegedActor,
      session: req.privilegedSession,
      scope,
      intentId,
      ipAddress: ctx.ipAddress,
    });

    try {
      const previous = await resolveEmailSenderMode();
      await setEmailSenderMode(mode, { updatedBy: req.privilegedActor.id });
      const effective = await resolveEmailSenderMode();
      const override = await getEmailSenderModeOverride();

      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.EMAIL_SENDER_MODE_CHANGED,
        targetType: PRIV_AUDIT_TARGETS.PLATFORM,
        targetId: "email_sender_mode",
        payload: { previous, next: effective, reason: approval.reason, runId: run.id, intentId },
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
      }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));

      await opsRunLedger.completeRun(run.id, { previous, next: effective });
      return res.json({ mode: effective, override, runId: run.id });
    } catch (err) {
      await opsRunLedger.failRun(run.id, err);
      throw err;
    }
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// ─── Mail health + test send ────────────────────────────────────────

router.get("/mail/health", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "configure_email_sender_mode");
    const mode = await resolveEmailSenderMode();
    return res.json({
      mode,
      hasResendKey: Boolean(process.env.RESEND_API_KEY),
      hasFromAddress: Boolean(String(process.env.EMAIL_FROM_ADDRESS || "").trim()),
      fromAddress: String(process.env.EMAIL_FROM_ADDRESS || "").trim() || null,
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/mail/test-send", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "send_test_email");
    const { to, subject } = req.body || {};
    const result = await adminOpsService.sendTestEmail({ to, subject });
    const mode = await resolveEmailSenderMode();

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.TEST_EMAIL_SENT,
      targetType: PRIV_AUDIT_TARGETS.PLATFORM,
      targetId: "mail",
      payload: { to, subject: subject || null, mode },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));

    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// ═══════════════════════════════════════════════════════════════════
// Fulfillment — Username reservations
// ═══════════════════════════════════════════════════════════════════

router.post("/fulfillment/reservations/import", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "execute_username_import");
    const { csvText, source, commit } = req.body || {};
    const result = await adminOpsService.importReservationRequestsFromCsv({
      csvText,
      source,
      commit: commit === true,
    });

    if (commit === true) {
      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.USERNAME_IMPORT_EXECUTED,
        targetType: PRIV_AUDIT_TARGETS.PLATFORM,
        targetId: "username_reservation_requests",
        payload: {
          source: source || "kickstarter",
          total: result.total,
          accepted: result.accepted,
          inserted: result.inserted,
          errors: (result.errors || []).length,
        },
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
      }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));
    }

    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/fulfillment/reservations/process", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "execute_username_processing");
    const { dryRun, limit, tier } = req.body || {};
    const result = await adminOpsService.processReservationRequests({
      dryRun: dryRun !== false,
      limit: limit ? Number.parseInt(limit, 10) : 0,
      tier: tier || null,
    });

    if (result.dryRun === false) {
      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.USERNAME_PROCESSING_EXECUTED,
        targetType: PRIV_AUDIT_TARGETS.PLATFORM,
        targetId: "username_reservation_requests",
        payload: { tiers: result.tiers, stats: result.stats, limit: limit || null },
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
      }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));
    }

    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.get("/fulfillment/reservations", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "view_username_reservations");
    const { email, username, status, source, tier, sort, limit, offset } = req.query || {};
    const result = await adminOpsService.searchReservations({
      email: email || null,
      username: username || null,
      status: status || null,
      source: source || null,
      tier: tier || null,
      sort: sort || "id_desc",
      limit: limit ? Number.parseInt(limit, 10) : 50,
      offset: offset ? Number.parseInt(offset, 10) : 0,
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/fulfillment/reservations/:id", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "view_username_reservations");
    const detail = await adminOpsService.getReservationDetail(req.params.id);
    return res.json(detail);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/fulfillment/reservations/:id/reissue-claim-code", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "reissue_username_claim_code");
    const { reason, dryRun, noEmail } = req.body || {};
    const result = await adminOpsService.reissueReservationClaimCode({
      reservationId: req.params.id,
      reason: reason || "manual_reissue",
      reissuedBy: req.privilegedActor.id,
      dryRun: dryRun === true,
      noEmail: noEmail === true,
    });

    if (!result.dryRun) {
      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.USERNAME_CLAIM_CODE_REISSUED,
        targetType: PRIV_AUDIT_TARGETS.PLATFORM,
        targetId: `reservation:${result.reservationId}`,
        payload: {
          username: result.username,
          reissueCount: result.reissueCount,
          reason: reason || "manual_reissue",
          codePrefix: result.claimCodePrefix,
          codeLast4: result.claimCodeLast4,
          emailSent: result.email?.sent === true,
          noEmail: noEmail === true,
        },
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
      }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));
    }

    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/fulfillment/reservations/release-expired", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "execute_username_release_sweep");
    const { dryRun, reason } = req.body || {};
    const result = await adminOpsService.releaseExpiredReservations({
      dryRun: dryRun !== false,
      reason: reason || "claim_window_expired",
    });

    if (result.dryRun === false) {
      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.USERNAME_RELEASE_SWEEP_EXECUTED,
        targetType: PRIV_AUDIT_TARGETS.PLATFORM,
        targetId: "username_reservations",
        payload: { found: result.found, released: result.released, failed: result.failed, reason: reason || "claim_window_expired" },
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
      }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));
    }

    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// CLOSURE PHASE — the preview is now an ENGINE preview, which is what makes the
// binding possible: `previewOperation` returns both the payload and the exact
// `previewFingerprint` that `executionIntentService.hashPreviewFingerprint`
// computes, so the console can hand the same object to intent issuance and to
// execute and the binding holds byte-for-byte.
router.post("/fulfillment/reservations/confirmation-blast/preview", async (req, res) => {
  try {
    const preview = await previewOperation({
      operationId: "platform.fulfillment.confirmation_blast",
      actor: actorFromPrivilegedRequest(req),
      legacyActor: req.privilegedActor,
      params: { limit: req.body?.limit },
      ipAddress: req.ip,
    });
    // Response shape: the preview payload at the top level (what
    // ReservationsScreen already renders) plus the binding material.
    return res.json({
      ...preview.preview,
      previewFingerprint: preview.previewFingerprint,
      requiresTypedAck: preview.typedAck,
      _controlPlane: { operationId: preview.operationId, risk: preview.risk },
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// CLOSURE PHASE — migrated. The dry run and the live send are now different
// things rather than one route with a boolean, and that separation is the
// point: a dry run is a READ that must never require an intent, and a live send
// is `high_blast` whose preview must be bound. Collapsing them meant the route
// had to decide, per request, which set of rules applied.
router.post("/fulfillment/reservations/confirmation-blast/execute", confirmationBlastLimiter, async (req, res) => {
  try {
    // The dry run stays exactly where it was, gated by the same action, and
    // reaches no engine lifecycle because it has no effect to record.
    if (req.body?.dryRun === true) {
      assertCan(req.privilegedActor, "execute_username_confirmation_blast", {
        ipAddress: req.ip, sessionId: req.privilegedSession?.id,
      });
      const result = await inspectConfirmationBlast({ params: { limit: req.body?.limit } });
      return res.json(result);
    }

    const outcome = await executeOperation({
      operationId: "platform.fulfillment.confirmation_blast",
      actor: actorFromPrivilegedRequest(req),
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      params: { limit: req.body?.limit },
      reason: req.body?.reason ?? null,
      typedAck: req.body?.typedAck ?? null,
      intentToken: req.body?.intentToken || req.get("x-execution-intent") || null,
      intent: {
        action: "execute_username_confirmation_blast",
        targetType: "platform",
        targetId: "username_reservations",
        scope: req.body?.intentScope ?? {},
        // THE BINDING. The same object the operator reviewed, hashed by the
        // intent service on issuance and re-hashed here on consumption. A
        // mismatch is refused by `consumeIntent`, not by this route.
        previewPayload: req.body?.previewPayload,
      },
      // And the same object again, for the engine's own preview note and for
      // the adapter, which reads the approved cohort fingerprint off it.
      previewPayload: req.body?.previewPayload,
      ipAddress: req.ip,
    });
    return res.status(outcome.ok ? 200 : 409).json({
      ...outcome.result,
      _controlPlane: {
        operationId: outcome.operationId,
        correlationId: outcome.evidence.correlationId,
        runId: outcome.run?.id ?? null,
        state: outcome.state,
        verification: outcome.verification,
      },
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code, detail: err.detail || null });
  }
});

// C-1 — the reopen blast now previews through the engine, exactly as the
// confirmation blast does, so the payload the operator reviews is the payload
// that gets hashed into their execution intent. It used to answer with a bare
// service summary that nothing could bind to.
router.post("/fulfillment/reservations/reopen-blast/preview", async (req, res) => {
  try {
    const preview = await previewOperation({
      operationId: "platform.fulfillment.reopen_blast",
      actor: actorFromPrivilegedRequest(req),
      legacyActor: req.privilegedActor,
      params: { limit: req.body?.limit, days: req.body?.days },
      ipAddress: req.ip,
    });
    return res.json({
      ...preview.preview,
      previewFingerprint: preview.previewFingerprint,
      requiresTypedAck: preview.typedAck,
      _controlPlane: { operationId: preview.operationId, risk: preview.risk },
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/fulfillment/reservations/reopen-blast/execute", reopenBlastLimiter, async (req, res) => {
  try {
    // The dry run stays exactly where it was, gated by the same action, and
    // reaches no engine lifecycle because it has no effect to record.
    if (req.body?.dryRun === true) {
      assertCan(req.privilegedActor, "execute_username_reopen_blast", {
        ipAddress: req.ip, sessionId: req.privilegedSession?.id,
      });
      const result = await inspectReopenBlast({ params: { limit: req.body?.limit, days: req.body?.days } });
      return res.json(result);
    }

    // C-1 — the live send now runs through the same engine path as the
    // confirmation blast: bound intent, durable run, two-axis outcome, verifier.
    //
    // The old shape issued an intent over `{limit, days}` only and then let the
    // service re-run its own "everyone eligible right now" query, so a
    // reservation created after the approval could be mailed a claim code
    // nobody had reviewed. The adapter refuses an execute that carries no
    // approved cohort — deliberately, because accepting one "for compatibility"
    // would leave the unbound path reachable by omitting a field.
    const outcome = await executeOperation({
      operationId: "platform.fulfillment.reopen_blast",
      actor: actorFromPrivilegedRequest(req),
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      params: { limit: req.body?.limit, days: req.body?.days },
      reason: req.body?.reason ?? null,
      typedAck: req.body?.typedAck ?? null,
      intentToken: req.body?.intentToken || req.get("x-execution-intent") || null,
      intent: {
        action: "execute_username_reopen_blast",
        targetType: "platform",
        targetId: "username_reservations",
        scope: req.body?.intentScope ?? {},
        // THE BINDING. Hashed on issuance, re-hashed here on consumption; a
        // mismatch is refused by `consumeIntent`, not by this route.
        previewPayload: req.body?.previewPayload,
      },
      // The same object again — the adapter dispatches from its cohort ids.
      previewPayload: req.body?.previewPayload,
      ipAddress: req.ip,
    });
    return res.status(outcome.ok ? 200 : 409).json({
      ...outcome.result,
      _controlPlane: {
        operationId: outcome.operationId,
        correlationId: outcome.evidence.correlationId,
        runId: outcome.run?.id ?? null,
        state: outcome.state,
        verification: outcome.verification,
      },
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code, detail: err.detail || null });
  }
});

// ═══════════════════════════════════════════════════════════════════
// Fulfillment — Backer codes
// ═══════════════════════════════════════════════════════════════════

router.post("/fulfillment/backer-codes/generate", backerCodeGenerateLimiter, async (req, res) => {
  try {
    assertCan(req.privilegedActor, "generate_backer_code_batch");
    const { count, tier, source, dryRun } = req.body || {};
    const isDryRun = dryRun === true;
    const action = "generate_backer_code_batch";
    const approval = isDryRun ? null : requireStrongApproval(req, res, {
      typedAck: "GENERATE BACKER CODES",
      reasonRequired: true,
    });
    if (!isDryRun && !approval) return;
    const scope = {
      count: Number.parseInt(count, 10),
      tier: tier || "kickstarter_gradient",
      source: source || "kickstarter_code_v1",
      ...(approval ? { approval } : {}),
    };

    let intentId = null;
    let runId = null;
    if (!isDryRun) {
      const gate = await requireExecutionIntentOrStepUp(req, res, {
        action,
        targetType: "platform",
        targetId: "backer_claim_codes",
        scope,
      });
      if (!gate) return;
      intentId = gate.intentId;
      const run = await opsRunLedger.startRun({
        commandKey: action,
        actor: req.privilegedActor,
        session: req.privilegedSession,
        scope,
        dryRun: false,
        intentId,
        ipAddress: req.ip,
      });
      runId = run.id;
    }

    try {
      const result = await adminOpsService.generateBackerCodeBatch({
        count: scope.count,
        tier: scope.tier,
        source: scope.source,
        dryRun: isDryRun,
      });

      if (!result.dryRun) {
        auditService.recordAuditEvent({
          actorAccountId: req.privilegedActor.id,
          actorTier: req.privilegedActor.tier,
          actionType: PRIV_AUDIT_ACTIONS.BACKER_CODE_BATCH_GENERATED,
          targetType: PRIV_AUDIT_TARGETS.PLATFORM,
          targetId: "backer_claim_codes",
          payload: { inserted: result.inserted, tier: result.tier, source: result.source, reason: approval?.reason || null, runId, intentId },
          ipAddress: req.ip,
          sessionId: req.privilegedSession.id,
        }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));
        if (runId) await opsRunLedger.completeRun(runId, { inserted: result.inserted, tier: result.tier, source: result.source });
      }

      return res.json({ ...result, runId });
    } catch (err) {
      if (runId) await opsRunLedger.failRun(runId, err);
      throw err;
    }
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.get("/fulfillment/backer-codes/stats", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "view_backer_fulfillment");
    const counts = await adminOpsService.getBackerCodeStats();
    return res.json(counts);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/fulfillment/backer-codes/inspect", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "view_backer_fulfillment");
    const { rawCode, codeId } = req.body || {};
    const detail = await adminOpsService.inspectBackerCode({
      rawCode: rawCode || null,
      codeId: codeId || null,
    });
    return res.json({ code: detail });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/fulfillment/backer-codes/:id/revoke", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "revoke_backer_code");
    const { reason } = req.body || {};
    const result = await adminOpsService.revokeBackerCode({
      codeId: req.params.id,
      reason: reason || null,
    });

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.BACKER_CODE_REVOKED,
      targetType: PRIV_AUDIT_TARGETS.PLATFORM,
      targetId: `backer_code:${result.id}`,
      payload: { prefix: result.code_prefix, last4: result.code_last4, reason: reason || null },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));

    return res.json({ code: result });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/fulfillment/backer-codes/cleanup-reservations", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "cleanup_backer_code_reservations");
    const result = await adminOpsService.cleanupExpiredBackerReservations();

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.BACKER_CODE_RESERVATIONS_CLEANED,
      targetType: PRIV_AUDIT_TARGETS.PLATFORM,
      targetId: "backer_claim_codes",
      payload: { cleaned: result.cleaned },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));

    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/fulfillment/backer-badge/grant", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "grant_backer_badge_manual");
    const { identifier, dryRun } = req.body || {};
    const result = await adminOpsService.grantBackerBadgeManually({
      identifier,
      dryRun: dryRun === true,
    });

    if (!result.dryRun) {
      auditService.recordAuditEvent({
        actorAccountId: req.privilegedActor.id,
        actorTier: req.privilegedActor.tier,
        actionType: PRIV_AUDIT_ACTIONS.BACKER_BADGE_GRANTED_MANUAL,
        targetType: PRIV_AUDIT_TARGETS.USER,
        targetId: String(result.userId),
        payload: {
          identifier,
          username: result.username,
          backerBadgeTier: result.backerBadgeTier,
        },
        ipAddress: req.ip,
        sessionId: req.privilegedSession.id,
      }).catch((err) => logger.error({ err, context: "privilegeRouter" }, "Audit event write failed"));
    }

    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════
// Curated ops commands (admin) — mounted as a subrouter.
// First proof-of-pattern for the composition-root decomposition described
// in docs/reports/admin-portal-control-layer-expansion-2026-04-20.md §4.
// ═══════════════════════════════════════════════════════════════════

router.use("/ops", opsRouter);
// PHASE 10B-A3 Task 5 / Phase 1 repair — canonical portal path.
router.use("/support-services", supportServicesRouter);
// PHASE 2 — control-plane registry, operation dispatch and run history.
router.use("/control-plane", controlPlaneRouter);

// ═══════════════════════════════════════════════════════════════════
// Platform readiness snapshot (admin)
// ═══════════════════════════════════════════════════════════════════

// PHASE 2 §23 — the representative READ-ONLY migration.
//
// The response BODY is unchanged: the Phase 1 snapshot is still spread at the
// top level, so `ReadinessScreen` and every existing reader keep working. What
// is added is a `_controlPlane` block carrying the correlation id and the
// operation identity, which is additive and ignorable.
//
// What the engine contributes that the hand-written route did not: the
// capability/scope decision, the availability answer, and a correlated audit
// event. A read-only operation needs no intent and no durable run, and the
// risk policy is what decides that — not this route.
// ─── Platform audience ──────────────────────────────────────────────
//
// Aggregate signup, activity, retention and age figures for the panel's
// Audience view. Read-only and admin-and-above.
//
// The range parameters go through the same closed-vocabulary parsing every
// other list endpoint uses, and the response carries its own AVAILABILITY: a
// day nobody recorded is a day nobody recorded, and the screen is told which
// figures the platform can currently answer at all rather than being left to
// infer it from an empty chart.
router.get("/platform/audience", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "view_platform_audience");

    const from = parseInstant(req.query.from);
    const to = parseInstant(req.query.to);
    const rawWindow = Number.parseInt(req.query.inactiveAfterDays, 10);
    const inactiveAfterDays = Number.isInteger(rawWindow) && rawWindow >= 7 && rawWindow <= 30
      ? rawWindow
      : DEFAULT_INACTIVE_AFTER_DAYS;

    const range = await audienceMetricsService.getAudienceRange({
      from: from ? from.slice(0, 10) : null,
      to: to ? to.slice(0, 10) : null,
      inactiveAfterDays,
    });

    // The protected release deliberately supplies no live recomputation.
    let live = null;
    if (range.availability.recordTableExists) {
      live = await audienceMetricsService.getLiveToday({ inactiveAfterDays })
        .catch((err) => {
          logger.warn({ err, context: "privilegeRouter" }, "Live audience snapshot failed");
          return null;
        });
    }

    return res.json({ ...range, live });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code || null });
  }
});

// Growth — the counts an operator asking "is the platform growing?" wants:
// accounts in total and by day, how many are in use, who signed up most
// recently. Everything is computed on read from records that already exist, so
// there is no scheduled job whose silence turns into an empty chart. The
// `growth` stream topic tells an open screen when to ask again.
router.get("/platform/growth", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "view_platform_growth");

    const from = parseInstant(req.query.from);
    const to = parseInstant(req.query.to);
    const payload = await platformGrowthService.getPlatformGrowth({
      from: from ? from.slice(0, 10) : null,
      to: to ? to.slice(0, 10) : null,
    });
    return res.json(payload);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code || null });
  }
});

// The identifiable part of Growth — the newest accounts by handle — is a
// separate read with a separate check: an operator who may see the counts
// but may not browse accounts gets the counts and nothing else.
router.get("/platform/growth/recent", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "view_platform_growth");
    assertCan(req.privilegedActor, "view_user_history");
    const limit = Number.parseInt(req.query.limit, 10);
    return res.json(await platformGrowthService.getRecentSignups({ limit: Number.isInteger(limit) ? limit : undefined }));
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code || null });
  }
});

// 2.2.19z: Uptime. What the checker on the data VPS recorded (migration 68): the state per target, uptime % for
// 24 h / 7 d / 30 d, response times and incidents. Read-only, admin and above (platform health); nothing here writes.
router.get("/platform/uptime", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    assertCan(req.privilegedActor, "view_platform_health");
    return res.json(await uptimeService.getUptimeOverview());
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code || null });
  }
});

router.get("/platform/readiness", async (req, res) => {
  try {
    const outcome = await executeOperation({
      operationId: "platform.readiness.inspect",
      actor: actorFromPrivilegedRequest(req),
      legacyActor: req.privilegedActor,
      session: req.privilegedSession,
      ipAddress: req.ip,
    });
    return res.json({
      ...outcome.result,
      _controlPlane: {
        operationId: outcome.operationId,
        risk: outcome.risk,
        correlationId: outcome.evidence.correlationId,
      },
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// ─── R5 — GLOBAL SEARCH ─────────────────────────────────────────────
//
// The bounded server half of the command palette. Pages come from the portal's
// own destination index and never leave the browser; this answers the two
// classes that need the server: RECORDS the operator may read, and OPERATIONS
// in the registries they may discover.
//
// Four rules, all of them the brief's:
//
//   DISCOVERABILITY IS NOT EXECUTABILITY. A result the viewer may not discover
//   is absent — not greyed out, not listed with a reason. A result they may
//   INSPECT but not run is present, carrying the server's availability reason.
//
//   FILTER BEFORE RETURNING. Counts, labels and snippets are computed after
//   the authority filter, never before, so a count cannot leak the existence of
//   something the viewer cannot see.
//
//   NOTHING HERE MUTATES, AND NOTHING HERE PREVIEWS. Every result is a place to
//   go or an identifier to copy. A preview can be expensive and a palette runs
//   on every keystroke; the operation flows keep their own review, capability,
//   scope, step-up, intent and audit chain untouched.
//
//   BOUNDED. Each source is capped and only the sources the query could match
//   are consulted, so typing does not fan out across the administrative
//   dataset.
const SEARCH_SOURCE_LIMIT = 6;

router.get("/search", async (req, res) => {
  try {
    applyNoStoreHeaders(res);
    const actor = req.privilegedActor;
    const term = String(req.query.q ?? "").trim();
    if (term.length < 2) {
      return res.json({ query: term, records: [], operations: [], truncated: false });
    }

    const records = [];
    const sources = [];

    // ── Users ────────────────────────────────────────────────────────
    if (canDo(actor, "view_user_history")) {
      const parsed = parseUserQuery(term);
      sources.push("users");
      const queries = [];
      if (parsed.id !== null) {
        queries.push(supabase.from("rora").select("id, username").eq("id", parsed.id).limit(1));
      }
      if (parsed.handle) {
        queries.push(supabase.from("rora").select("id, username")
          .ilike("username", `%${escapeLikePattern(parsed.handle)}%`).limit(SEARCH_SOURCE_LIMIT));
      }
      const results = await Promise.all(queries);
      const seen = new Set();
      for (const result of results) {
        if (result.error) continue;
        for (const row of result.data || []) {
          if (seen.has(row.id)) continue;
          seen.add(row.id);
          records.push({
            kind: "user",
            id: String(row.id),
            // No email in the label: the palette is a navigation surface, and a
            // dropdown is a poor place to put an address that only one lookup
            // asked about.
            label: row.username ? `@${row.username}` : `User ${row.id}`,
            detail: `Account ${row.id}`,
            to: `/users/${row.id}`,
            copyable: String(row.id),
          });
        }
      }
    }

    // ── Verses ───────────────────────────────────────────────────────
    if (canDo(actor, "view_verse_envelope")) {
      sources.push("verses");
      const { data, error } = await supabase
        .from("verses")
        .select("id, slug, status")
        .ilike("slug", `%${escapeLikePattern(term)}%`)
        .limit(SEARCH_SOURCE_LIMIT);
      if (!error) {
        for (const row of data || []) {
          records.push({
            kind: "verse",
            id: String(row.id),
            label: row.slug,
            detail: `Verse · ${row.status || "unknown status"}`,
            to: `/verses?q=${encodeURIComponent(row.slug)}`,
            copyable: String(row.id),
          });
        }
      }
    }

    // ── Runs, by exact id or correlation ─────────────────────────────
    // Deliberately EXACT only. A substring search over the run ledger is an
    // unbounded scan of the platform's whole operational history, and a palette
    // issues one per keystroke.
    if (canDo(actor, "view_control_plane")) {
      sources.push("runs");
      const runId = /^(?:run:)?(\d+)$/i.exec(term)?.[1];
      if (runId) {
        const run = await opsRunLedger.getRunById(runId);
        if (run) {
          records.push({
            kind: "run",
            id: String(run.id),
            label: `Run ${run.id}`,
            detail: `${run.operation_id || run.command_key} · ${run.lifecycle_state} · ${run.effect_state}`,
            to: `/operations/runs?runId=${run.id}`,
            copyable: String(run.id),
          });
        }
      }
      const correlationId = parseIdentifier(term);
      if (correlationId && correlationId.length >= 6) {
        const chain = await opsRunLedger.runsByCorrelation(correlationId, { limit: 1 });
        if (chain.length) {
          records.push({
            kind: "correlation",
            id: correlationId,
            label: `Correlation ${correlationId}`,
            detail: "Every run produced by one authorised act",
            to: `/operations/runs?correlationId=${encodeURIComponent(correlationId)}`,
            copyable: correlationId,
          });
        }
      }
    }

    // ── Operations and systems, from the permitted registries ────────
    const operations = [];
    if (canDo(actor, "view_control_plane")) {
      sources.push("registry");
      const controlActor = actorFromPrivilegedRequest(req);
      for (const operation of discoverOperations(controlActor)) {
        // Unauthorized means the viewer may not DISCOVER it: absent, not
        // listed with a reason, because listing it would answer a question
        // their tier is not entitled to ask.
        if (operation.availability?.state === "unauthorized") continue;
        if (!matchesRegistryTerm(term, {
          id: operation.operationId,
          label: operation.displayName,
          aliases: [operation.system, operation.action].filter(Boolean),
        })) continue;

        operations.push({
          kind: "operation",
          id: operation.operationId,
          label: operation.displayName,
          detail: operation.operationId,
          risk: operation.risk,
          // Shown only for operations they may inspect — which, by the filter
          // above, is all of these.
          availability: operation.availability,
          // ALWAYS a navigation target. A palette result never executes.
          to: `/operations/registry?operation=${encodeURIComponent(operation.operationId)}`,
          copyable: operation.operationId,
        });
        if (operations.length >= SEARCH_SOURCE_LIMIT * 2) break;
      }

      for (const system of listSystems()) {
        if (!matchesRegistryTerm(term, {
          id: system.systemId,
          label: system.displayName,
          aliases: [system.domain].filter(Boolean),
        })) continue;
        records.push({
          kind: "system",
          id: system.systemId,
          label: system.displayName,
          detail: system.systemId,
          to: `/control-plane/systems/${encodeURIComponent(system.systemId)}`,
          copyable: system.systemId,
        });
        if (records.length >= SEARCH_SOURCE_LIMIT * 4) break;
      }
    }

    return res.json({
      query: term,
      records: records.slice(0, 20),
      operations: operations.slice(0, 12),
      truncated: records.length > 20 || operations.length > 12,
      // Which sources were actually consulted, so an empty result can say
      // "nothing in the four places we looked" rather than an unqualified
      // "no results" that might mean "we did not look".
      sourcesConsulted: sources,
    });
  } catch (err) {
    logger.error({ err, context: "privilegeRouter", route: "/search" }, "Global search failed");
    return res.status(err.status || 500).json({ error: err.message });
  }
});

export default router;
