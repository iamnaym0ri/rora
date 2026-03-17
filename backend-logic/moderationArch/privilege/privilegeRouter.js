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
import * as authService from "./privilegeAuthService.js";
import * as managementService from "./privilegeManagementService.js";
import * as auditService from "./privilegeAuditService.js";
import * as emergencyService from "./emergencyService.js";
import { assertCan, requiresStepUp, getAvailableActions, canDo } from "./privilegePolicyGate.js";
import * as repository from "../moderation/repository.js";
import * as policyService from "../moderation/policyService.js";
import { recordPrivilegedEvent } from "../shared/audit.js";
import { getSubjectAuditTrail } from "../shared/audit.js";
import { fetchAndNormalize } from "../moderation/subjectNormalizer.js";
import { invalidateEmergencyCache } from "../emergencyMiddleware.js";
import {
  PRIV_AUDIT_ACTIONS,
  PRIV_AUDIT_TARGETS,
  VISIBILITY_STATES,
  DECISION_STATES,
  MOD_EVENT_TYPES,
  REPORT_STATUSES,
} from "../shared/contracts.js";

const router = Router();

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
    return res.status(403).json({ error: "CSRF token missing" });
  }

  const cookieBuf = Buffer.from(cookieVal);
  const headerBuf = Buffer.from(headerVal);

  if (cookieBuf.length !== headerBuf.length || !crypto.timingSafeEqual(cookieBuf, headerBuf)) {
    return res.status(403).json({ error: "CSRF token invalid" });
  }

  next();
}

// ─── Auth Routes (no session required) ──────────────────────────────

router.post("/auth/login", csrfCheck, async (req, res) => {
  try {
    const { username, password, totpCode } = req.body;
    if (!username || !password || !totpCode) {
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
    }).catch(() => {});

    res.clearCookie(getCookieName(), cookieOptions());
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: "Logout failed" });
  }
});

// ─── Step-Up Authentication ─────────────────────────────────────────

router.post("/auth/step-up", async (req, res) => {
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

    // Issue a short-lived step-up token (5 minutes)
    const stepUpToken = crypto.randomBytes(32).toString("base64url");
    const expiry = Date.now() + 5 * 60 * 1000;

    // Store in-memory (keyed to session)
    _stepUpTokens.set(req.privilegedSession.id, { token: stepUpToken, expiry });

    return res.json({ stepUpToken, expiresIn: 300 });
  } catch (err) {
    return res.status(500).json({ error: "Step-up verification failed" });
  }
});

// Step-up token store (in-memory, per-session)
const _stepUpTokens = new Map();

// Helper: verify step-up token for the current request
function verifyStepUpToken(req) {
  const token = req.body?.stepUpToken || req.get("x-step-up-token") || "";
  if (!token) return false;

  const entry = _stepUpTokens.get(req.privilegedSession.id);
  if (!entry) return false;
  if (Date.now() > entry.expiry) {
    _stepUpTokens.delete(req.privilegedSession.id);
    return false;
  }

  const valid = crypto.timingSafeEqual(Buffer.from(token), Buffer.from(entry.token));
  if (valid) {
    _stepUpTokens.delete(req.privilegedSession.id); // one-time use
  }
  return valid;
}

function reqContext(req) {
  return {
    ipAddress: req.ip,
    sessionId: req.privilegedSession.id,
    stepUpVerified: verifyStepUpToken(req),
  };
}

// ─── Review Queue ───────────────────────────────────────────────────

router.get("/queue/pending", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "review_queue");
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    const subjectType = req.query.subjectType || null;

    const items = await repository.listByDecisionState(DECISION_STATES.PENDING_REVIEW, {
      limit, offset, subjectType,
    });

    return res.json({ items, count: items.length });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/queue/flagged", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "review_queue");
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;

    const items = await repository.listByDecisionState(DECISION_STATES.FLAGGED, { limit, offset });
    return res.json({ items, count: items.length });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/queue/item/:subjectType/:subjectId", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "review_queue");
    const { subjectType, subjectId } = req.params;

    const [modState, rawContent, auditTrail, reports] = await Promise.all([
      repository.getSubjectState(subjectType, subjectId),
      fetchAndNormalize(subjectType, subjectId),
      getSubjectAuditTrail(subjectType, subjectId),
      repository.listReportsForSubject(subjectType, subjectId),
    ]);

    if (!modState) return res.status(404).json({ error: "Subject not found" });

    return res.json({ modState, rawContent, auditTrail, reports });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ─── Moderation Actions ─────────────────────────────────────────────

router.post("/actions/clear", async (req, res) => {
  try {
    const { subjectType, subjectId } = req.body;
    assertCan(req.privilegedActor, "clear_content");

    const prev = await repository.getSubjectState(subjectType, subjectId);
    if (!prev) return res.status(404).json({ error: "Subject not found" });

    const updated = await repository.updateSubjectState(subjectType, subjectId, {
      visibility_state: VISIBILITY_STATES.VISIBLE,
      decision_state: DECISION_STATES.CLEAN,
    });

    recordPrivilegedEvent({
      subjectType, subjectId,
      eventType: MOD_EVENT_TYPES.CLEARED,
      actor: req.privilegedActor,
      previousState: { visibility: prev.visibility_state, decision: prev.decision_state },
      newState: { visibility: VISIBILITY_STATES.VISIBLE, decision: DECISION_STATES.CLEAN },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch(() => {});

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.CONTENT_CLEARED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: `${subjectType}:${subjectId}`,
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch(() => {});

    return res.json({ updated });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/actions/soft-hide", async (req, res) => {
  try {
    const { subjectType, subjectId, reasonCodes = [] } = req.body;
    assertCan(req.privilegedActor, "soft_hide_content");

    const prev = await repository.getSubjectState(subjectType, subjectId);
    if (!prev) return res.status(404).json({ error: "Subject not found" });

    const updated = await repository.updateSubjectState(subjectType, subjectId, {
      visibility_state: VISIBILITY_STATES.SOFT_HIDDEN,
      decision_state: DECISION_STATES.ACTIONED,
      reason_codes: reasonCodes.length ? reasonCodes : prev.reason_codes,
      actioned_by: req.privilegedActor.id,
    });

    recordPrivilegedEvent({
      subjectType, subjectId,
      eventType: MOD_EVENT_TYPES.SOFT_HIDDEN,
      actor: req.privilegedActor,
      previousState: { visibility: prev.visibility_state, decision: prev.decision_state },
      newState: { visibility: VISIBILITY_STATES.SOFT_HIDDEN, decision: DECISION_STATES.ACTIONED },
      reasonCodes,
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch(() => {});

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.CONTENT_SOFT_HIDDEN,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: `${subjectType}:${subjectId}`,
      payload: { reasonCodes },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch(() => {});

    return res.json({ updated });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/actions/quarantine", async (req, res) => {
  try {
    const { subjectType, subjectId, reasonCodes = [] } = req.body;
    assertCan(req.privilegedActor, "quarantine_content");

    const prev = await repository.getSubjectState(subjectType, subjectId);
    if (!prev) return res.status(404).json({ error: "Subject not found" });

    const updated = await repository.updateSubjectState(subjectType, subjectId, {
      visibility_state: VISIBILITY_STATES.QUARANTINED,
      decision_state: DECISION_STATES.PENDING_REVIEW,
      reason_codes: reasonCodes.length ? reasonCodes : prev.reason_codes,
      actioned_by: req.privilegedActor.id,
    });

    recordPrivilegedEvent({
      subjectType, subjectId,
      eventType: MOD_EVENT_TYPES.QUARANTINED,
      actor: req.privilegedActor,
      previousState: { visibility: prev.visibility_state, decision: prev.decision_state },
      newState: { visibility: VISIBILITY_STATES.QUARANTINED, decision: DECISION_STATES.PENDING_REVIEW },
      reasonCodes,
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch(() => {});

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.CONTENT_QUARANTINED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: `${subjectType}:${subjectId}`,
      payload: { reasonCodes },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch(() => {});

    return res.json({ updated });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/actions/remove", async (req, res) => {
  try {
    const { subjectType, subjectId, reasonCodes = [] } = req.body;
    assertCan(req.privilegedActor, "remove_content");

    const prev = await repository.getSubjectState(subjectType, subjectId);
    if (!prev) return res.status(404).json({ error: "Subject not found" });

    const updated = await repository.updateSubjectState(subjectType, subjectId, {
      visibility_state: VISIBILITY_STATES.REMOVED,
      decision_state: DECISION_STATES.ACTIONED,
      reason_codes: reasonCodes.length ? reasonCodes : prev.reason_codes,
      actioned_by: req.privilegedActor.id,
    });

    recordPrivilegedEvent({
      subjectType, subjectId,
      eventType: MOD_EVENT_TYPES.REMOVED,
      actor: req.privilegedActor,
      previousState: { visibility: prev.visibility_state, decision: prev.decision_state },
      newState: { visibility: VISIBILITY_STATES.REMOVED, decision: DECISION_STATES.ACTIONED },
      reasonCodes,
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch(() => {});

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.CONTENT_REMOVED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: `${subjectType}:${subjectId}`,
      payload: { reasonCodes },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch(() => {});

    return res.json({ updated });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/actions/restore", async (req, res) => {
  try {
    const { subjectType, subjectId } = req.body;
    assertCan(req.privilegedActor, "restore_content");

    const prev = await repository.getSubjectState(subjectType, subjectId);
    if (!prev) return res.status(404).json({ error: "Subject not found" });

    const updated = await repository.updateSubjectState(subjectType, subjectId, {
      visibility_state: VISIBILITY_STATES.VISIBLE,
      decision_state: DECISION_STATES.CLEAN,
      actioned_by: req.privilegedActor.id,
    });

    recordPrivilegedEvent({
      subjectType, subjectId,
      eventType: MOD_EVENT_TYPES.RESTORED,
      actor: req.privilegedActor,
      previousState: { visibility: prev.visibility_state, decision: prev.decision_state },
      newState: { visibility: VISIBILITY_STATES.VISIBLE, decision: DECISION_STATES.CLEAN },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch(() => {});

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.CONTENT_RESTORED,
      targetType: PRIV_AUDIT_TARGETS.CONTENT,
      targetId: `${subjectType}:${subjectId}`,
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch(() => {});

    return res.json({ updated });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ─── Reports ────────────────────────────────────────────────────────

router.get("/reports", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "handle_reports");
    const status = req.query.status || null;
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;

    const reports = await repository.listReports({ status, limit, offset });
    return res.json({ reports });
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
    }).catch(() => {});

    return res.json({ report });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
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
    }).catch(() => {});

    return res.json({ report });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ─── User Management ────────────────────────────────────────────────

router.post("/users/:userId/restrict", async (req, res) => {
  try {
    const { duration, restrictions } = req.body;
    const durationHours = parseInt(duration) || 24;
    const action = durationHours > 24 ? "temp_restrict_user_long" : "temp_restrict_user_short";
    assertCan(req.privilegedActor, action);

    // Store restriction in a user-facing table or moderation_subject_state
    const userId = req.params.userId;
    await repository.upsertSubjectState({
      subjectType: "user_profile",
      subjectId: String(userId),
      originArchitecture: "main",
      ownerUserId: Number(userId),
      visibilityState: VISIBILITY_STATES.VISIBLE,
      decisionState: DECISION_STATES.ACTIONED,
      reasonCodes: restrictions?.reasons || ["other"],
    });

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.USER_RESTRICTED,
      targetType: PRIV_AUDIT_TARGETS.USER,
      targetId: userId,
      payload: { durationHours, restrictions },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch(() => {});

    return res.json({ restricted: true, durationHours });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/users/:userId/ban", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "ban_user");
    const userId = req.params.userId;
    const { reason } = req.body;

    await repository.upsertSubjectState({
      subjectType: "user_profile",
      subjectId: String(userId),
      originArchitecture: "main",
      ownerUserId: Number(userId),
      visibilityState: VISIBILITY_STATES.REMOVED,
      decisionState: DECISION_STATES.ACTIONED,
      reasonCodes: [reason || "other"],
      actionedBy: req.privilegedActor.id,
    });

    recordPrivilegedEvent({
      subjectType: "user_profile",
      subjectId: String(userId),
      eventType: MOD_EVENT_TYPES.ACCOUNT_BANNED,
      actor: req.privilegedActor,
      newState: { visibility: VISIBILITY_STATES.REMOVED, decision: DECISION_STATES.ACTIONED },
      reasonCodes: [reason || "other"],
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch(() => {});

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.USER_BANNED,
      targetType: PRIV_AUDIT_TARGETS.USER,
      targetId: userId,
      payload: { reason },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch(() => {});

    return res.json({ banned: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/users/:userId/lift-ban", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "lift_ban");
    const userId = req.params.userId;

    await repository.updateSubjectState("user_profile", String(userId), {
      visibility_state: VISIBILITY_STATES.VISIBLE,
      decision_state: DECISION_STATES.CLEAN,
      actioned_by: req.privilegedActor.id,
    });

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.USER_BAN_LIFTED,
      targetType: PRIV_AUDIT_TARGETS.USER,
      targetId: userId,
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
    }).catch(() => {});

    return res.json({ banLifted: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ─── Account Management ─────────────────────────────────────────────

router.get("/accounts", async (req, res) => {
  try {
    const tier = req.query.tier || null;
    const accounts = await managementService.listAccounts(req.privilegedActor, { tier });
    return res.json({ accounts });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/accounts/create", async (req, res) => {
  try {
    const ctx = reqContext(req);
    const { account, totpSecretPlain } = await managementService.createAccount(
      req.privilegedActor,
      req.body,
      ctx
    );

    return res.status(201).json({
      account: { id: account.id, username: account.username, tier: account.tier },
      totpSecret: totpSecretPlain, // shown once for initial TOTP setup
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/accounts/:accountId/suspend", async (req, res) => {
  try {
    const result = await managementService.suspendAccount(
      req.privilegedActor,
      req.params.accountId,
      reqContext(req)
    );
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/accounts/:accountId/revoke", async (req, res) => {
  try {
    const result = await managementService.revokeAccount(
      req.privilegedActor,
      req.params.accountId,
      reqContext(req)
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
      reqContext(req)
    );
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/accounts/:accountId/reset-credentials", async (req, res) => {
  try {
    const { newPassword, resetTotp } = req.body;
    const result = await managementService.resetCredentials(
      req.privilegedActor,
      req.params.accountId,
      { newPassword, resetTotp },
      reqContext(req)
    );
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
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
    return res.json({ policy });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/policy/create", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "create_policy_version");
    const ctx = reqContext(req);
    if (!ctx.stepUpVerified && requiresStepUp("create_policy_version")) {
      return res.status(403).json({ error: "Step-up required", code: "step_up_required" });
    }

    const { version, policyConfig } = req.body;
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
      payload: { version },
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
      stepUpVerified: ctx.stepUpVerified,
    }).catch(() => {});

    return res.status(201).json({ policyVersion });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/policy/:policyId/activate", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "activate_policy");
    const ctx = reqContext(req);
    if (!ctx.stepUpVerified) {
      return res.status(403).json({ error: "Step-up required", code: "step_up_required" });
    }

    const activated = await repository.activatePolicyVersion(req.params.policyId);
    policyService.invalidatePolicyCache();

    auditService.recordAuditEvent({
      actorAccountId: req.privilegedActor.id,
      actorTier: req.privilegedActor.tier,
      actionType: PRIV_AUDIT_ACTIONS.POLICY_ACTIVATED,
      targetType: PRIV_AUDIT_TARGETS.POLICY,
      targetId: req.params.policyId,
      ipAddress: req.ip,
      sessionId: req.privilegedSession.id,
      stepUpVerified: true,
    }).catch(() => {});

    return res.json({ activated });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ─── Emergency Controls ─────────────────────────────────────────────

router.get("/emergency/state", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "platform_kill_switch");
    const state = await emergencyService.getEmergencyState();
    return res.json({ state });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/emergency/writes-disabled", async (req, res) => {
  try {
    const ctx = reqContext(req);
    const result = await emergencyService.activateWritesDisabled(
      req.privilegedActor,
      { message: req.body.message },
      ctx
    );
    invalidateEmergencyCache();
    return res.json({ state: result });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/emergency/full-lockdown", async (req, res) => {
  try {
    const ctx = reqContext(req);
    const result = await emergencyService.activateFullLockdown(
      req.privilegedActor,
      { message: req.body.message },
      ctx
    );
    invalidateEmergencyCache();
    return res.json({ state: result });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/emergency/deactivate", async (req, res) => {
  try {
    const ctx = reqContext(req);
    const result = await emergencyService.deactivateKillSwitch(req.privilegedActor, ctx);
    invalidateEmergencyCache();
    return res.json({ state: result });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.post("/emergency/mass-revoke-sessions", async (req, res) => {
  try {
    const ctx = reqContext(req);
    const result = await emergencyService.massSessionRevoke(req.privilegedActor, ctx);
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// ─── Audit Log ──────────────────────────────────────────────────────

router.get("/audit", async (req, res) => {
  try {
    const actor = req.privilegedActor;
    const limit = parseInt(req.query.limit) || 100;
    const offset = parseInt(req.query.offset) || 0;
    const since = req.query.since || null;

    if (canDo(actor, "view_full_audit")) {
      const events = await auditService.getAuditEvents({ limit, offset, since });
      return res.json({ events });
    }

    if (canDo(actor, "view_mod_audit")) {
      const events = await auditService.getModerationAuditEvents({ limit, offset });
      return res.json({ events });
    }

    if (canDo(actor, "view_own_audit")) {
      const events = await auditService.getAuditByActor(actor.id, { limit, offset });
      return res.json({ events });
    }

    return res.status(403).json({ error: "Forbidden" });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// ─── Dashboard Stats ────────────────────────────────────────────────

router.get("/stats", async (req, res) => {
  try {
    assertCan(req.privilegedActor, "view_moderation_stats");

    const [pendingCount, flaggedCount, openReportsCount] = await Promise.all([
      repository.countByDecisionState(DECISION_STATES.PENDING_REVIEW),
      repository.countByDecisionState(DECISION_STATES.FLAGGED),
      repository.listReports({ status: REPORT_STATUSES.OPEN, limit: 0 })
        .then(() => repository.countOpenReportsForSubject("post", "0").catch(() => 0)),
    ]);

    return res.json({
      pendingReview: pendingCount,
      flagged: flaggedCount,
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

export default router;
