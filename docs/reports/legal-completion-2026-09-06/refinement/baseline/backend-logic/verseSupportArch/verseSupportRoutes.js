// RORA — Phase 4. THE OWNER'S SIDE OF THE DRAWBRIDGE.
//
//   GET    /verses/:id/support            what is pending, what is granted, what was read
//   POST   /verses/:id/support/grants     approve — the drawbridge comes down
//   POST   /verses/:id/support/deny       decline a request
//   DELETE /verses/:id/support/grants/:g  revoke, immediately
//
// Mounted on the normal product router, behind normal product `requireAuth`.
// That placement is the design, not a convenience: the person who grants
// support is a Rora USER, not an operator, and they must reach this with the
// same session they use to read their own Verse. There is no privileged
// surface here and no operator can call these routes.
//
// ─── §68 — NARROW ROUTES, NOT EXPOSED TABLES ────────────────────────────────
//
// "If owner-facing support grant/history data must be readable through normal
// product APIs: prefer narrow backend routes/domain services. Do not expose raw
// privileged-control tables merely because RLS could theoretically constrain
// them."
//
// The five support relations are service-only with RLS on and zero policies —
// `anon` and `authenticated` hold nothing. Everything an owner sees comes
// through `ownerSupportHistory`, which re-reads canonical ownership first and
// projects a scoped view. A browser cannot reach the rows even with a valid
// session and a crafted PostgREST request.
//
// ─── AND THE ASYMMETRY THAT MATTERS ─────────────────────────────────────────
//
// An operator can REQUEST. Only an owner can GRANT. There is deliberately no
// route anywhere — privileged or product — through which an operator creates a
// grant for themselves, whatever their tier. §52: "Do not automatically grant
// because Root requested it."

import express from "express";

import requireAuth from "../middlewares/requireAuth.js";
import { rateLimitKeyed } from "../shared/rateLimit.js";
import { logger } from "../shared/logger.js";
import {
  GRANT_DURATION,
  SUPPORT_CAPABILITY_TEXT,
  SupportContractError,
} from "./supportContract.js";
import {
  createGrant,
  denyRequest,
  ownerSupportHistory,
  revokeGrantAsOwner,
} from "./supportService.js";

const router = express.Router();

function actingUserId(req) {
  return req.user?.id ?? req.session?.userId ?? req.userId ?? null;
}

function respond(res, error) {
  if (error instanceof SupportContractError || error?.status) {
    return res.status(error.status || 400).json({ message: error.message, code: error.code || null });
  }
  logger.error({ err: error, context: "verseSupportRoutes" }, "Verse support route failed");
  return res.status(500).json({ message: "Support access could not be read right now.", code: "support_unavailable" });
}

/**
 * A granting action is rate limited per user.
 *
 * Not because grants are expensive, but because the drawbridge should not be
 * something a compromised session can raise and lower repeatedly to hide a read
 * in the noise of an owner's own history.
 */
async function limitGrantActions(req, res, next) {
  try {
    const userId = actingUserId(req);
    if (!userId) return res.status(401).json({ message: "Sign in to manage support access." });
    const decision = await rateLimitKeyed({ key: `verse:support:owner:${userId}`, windowSec: 60, limit: 10 });
    if (decision.allowed) return next();
    res.setHeader("Retry-After", String(Math.max(1, Math.ceil((decision.resetAt - Date.now()) / 1000))));
    return res.status(429).json({ message: "Too many support changes. Try again shortly.", code: "rate_limited" });
  } catch (error) {
    logger.error({ err: error, context: "verseSupportRoutes" }, "Support rate limit failed");
    // Fail CLOSED: a grant is an authorization, and an unmetered path to
    // creating one is worse than a temporarily unavailable one.
    return res.status(503).json({ message: "Support access is temporarily unavailable.", code: "rate_limit_unavailable" });
  }
}

// ─── Read ───────────────────────────────────────────────────────────

router.get("/:id/support", requireAuth, async (req, res) => {
  try {
    const history = await ownerSupportHistory({
      verseId: req.params.id,
      actingUserId: actingUserId(req),
      limit: 100,
    });
    return res.json({
      ...history,
      // The vocabulary the UI renders, served with the data so the two cannot
      // describe a capability differently.
      capabilityCatalog: Object.entries(SUPPORT_CAPABILITY_TEXT).map(([capabilityId, text]) => ({ capabilityId, ...text })),
      durationPresets: GRANT_DURATION.PRESETS,
      posture: {
        readOnly: true,
        note: "Rora support access is read-only. Nobody at Rora can change your Verse through a support grant.",
      },
    });
  } catch (error) {
    return respond(res, error);
  }
});

// ─── Grant ──────────────────────────────────────────────────────────

router.post("/:id/support/grants", requireAuth, limitGrantActions, async (req, res) => {
  try {
    const grant = await createGrant({
      verseId: req.params.id,
      actingUserId: actingUserId(req),
      delegateAccountId: req.body?.delegateAccountId,
      capabilities: req.body?.capabilities,
      purpose: req.body?.purpose,
      durationSeconds: req.body?.durationSeconds,
      requestId: req.body?.requestId ?? null,
    });
    return res.status(201).json({
      grantId: String(grant.id),
      verseId: String(grant.verse_id),
      capabilities: grant.capabilities.map((id) => ({ capabilityId: id, ...SUPPORT_CAPABILITY_TEXT[id] })),
      expiresAt: grant.expires_at,
      posture: grant.posture,
      note: "You can revoke this at any time. It expires on its own.",
    });
  } catch (error) {
    return respond(res, error);
  }
});

router.post("/:id/support/deny", requireAuth, limitGrantActions, async (req, res) => {
  try {
    const request = await denyRequest({
      requestId: req.body?.requestId,
      actingUserId: actingUserId(req),
      reason: req.body?.reason,
    });
    return res.json({ requestId: String(request.id), status: request.status });
  } catch (error) {
    return respond(res, error);
  }
});

// ─── Revoke ─────────────────────────────────────────────────────────

router.delete("/:id/support/grants/:grantId", requireAuth, limitGrantActions, async (req, res) => {
  try {
    const result = await revokeGrantAsOwner({
      grantId: req.params.grantId,
      actingUserId: actingUserId(req),
      reason: req.body?.reason || req.query?.reason,
    });
    return res.json({
      grantId: String(result.grant.id),
      status: result.grant.status,
      revokedAt: result.grant.revoked_at,
      // §27: do not overstate the guarantee. This is the exact truth.
      effect: result.revocationEffect,
    });
  } catch (error) {
    return respond(res, error);
  }
});

export default router;
